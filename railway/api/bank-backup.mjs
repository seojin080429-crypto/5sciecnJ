// 문제은행 매일 백업 (정서진 2026-12-26 "문제은행 백업해"). 학생 기록 엑셀(backup.mjs) 바로 뒤에 따로 돌아요. 한쪽이 실패해도 다른 쪽은 저장돼요.
//
// - 넣는 것: public 의 bank_* 표 전부(문제·한글 파일 주소·일련번호·시험지·검수 규칙·학습 가이드)와 ops.drive_files 중 문제은행 파일 목록.
// - 빼는 것: 오답노트(bank_note*). 학생 기록이라 이 파일에는 학생 정보가 없어요(오답노트 목록은 학생 기록 엑셀에 있어요).
//   그림·한글 파일 자체도 안 들어가요. 이미 Drive 'DB 파일'에 있고, 여기에는 그 주소만 있어요.
// - 모양: gzip 한 JSONL. 첫 줄 머리(표마다 줄 수), 그다음 한 줄 = DB 한 줄 {"t":"표","r":{…}}, 마지막 줄 {"end":true}.
// - 올린 뒤 Drive에서 다시 받아 SHA-256 과 표마다 줄 수를 DB와 맞춰 봐요. 다르면 실패로 남겨요.
// - 되돌리기: restore-bank.mjs (방법은 railway/README.md '문제은행 백업')
import { createHash } from 'node:crypto';
import { createGzip, gunzipSync } from 'node:zlib';

export const FORMAT = '5cience-bank-backup';
export const GZ_MIME = 'application/gzip';
const sha = b => createHash('sha256').update(b).digest('hex');
const ident = s => '"' + String(s).replace(/"/g, '""') + '"';

/** 백업할 표 목록. 앞으로 bank_* 표가 늘어도 저절로 들어가요. */
export async function bankTables(c) {
  const { rows } = await c.query(`select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'bank\\_%' and c.relname not like 'bank\\_note%' order by 1`);
  const list = rows.map(r => ({ name: `public.${r.name}`, sql: `public.${ident(r.name)}`, where: '' }));
  const { rows: [d] } = await c.query(`select to_regclass('ops.drive_files') is not null as ok`);
  if (d.ok) list.push({ name: 'ops.drive_files', sql: 'ops.drive_files', where: `where x.kind = 'bank'` });
  return list;
}

/** 한 시점의 문제은행 전체 → { buf(gzip), counts } */
export async function dumpBank(db, { now = new Date(), batch = 500 } = {}) {
  const c = await db.connect();
  try {
    await c.query('begin isolation level repeatable read read only'); // 백업하는 동안 문제가 바뀌어도 한 시점의 값만
    await c.query(`set local time zone 'UTC'`);
    const tables = await bankTables(c), counts = {};
    for (const t of tables) counts[t.name] = (await c.query(`select count(*)::int as n from ${t.sql} x ${t.where}`)).rows[0].n;
    if (!counts['public.bank_questions']) throw new Error('문제은행에 문제가 하나도 없어서 저장하지 않았어요');
    const gz = createGzip(), out = [];
    const done = new Promise((ok, no) => { gz.on('data', d => out.push(d)); gz.on('end', ok); gz.on('error', no); });
    const write = s => (gz.write(s + '\n') ? null : new Promise(r => gz.once('drain', r)));
    await write(JSON.stringify({ format: FORMAT, version: 1, created_at: new Date(now).toISOString(), counts, restore: 'railway/api/restore-bank.mjs' }));
    for (const t of tables) {
      await c.query(`declare cur no scroll cursor for select to_jsonb(x)::text as j from ${t.sql} x ${t.where}`);
      for (;;) {
        const { rows } = await c.query(`fetch ${Number(batch)} from cur`);
        if (!rows.length) break;
        // DB가 만든 글자를 그대로 넣어요(숫자·시각이 바뀌지 않게 다시 만들지 않아요)
        await write(rows.map(r => `{"t":${JSON.stringify(t.name)},"r":${r.j}}`).join('\n'));
      }
      await c.query('close cur');
    }
    await write(JSON.stringify({ end: true }));
    gz.end(); await done;
    return { buf: Buffer.concat(out), counts };
  } finally { await c.query('rollback').catch(() => {}); c.release(); }
}

/** 백업 파일을 읽어 머리·표마다 줄을 돌려줘요. 끝이 잘렸거나 줄 수가 머리와 다르면 멈춰요. */
export function readBank(buf) {
  const lines = gunzipSync(buf).toString('utf8').split('\n').filter(Boolean);
  const head = JSON.parse(lines[0] || '{}');
  if (head.format !== FORMAT || head.version !== 1) throw new Error('문제은행 백업 파일이 아니에요');
  if (JSON.parse(lines[lines.length - 1]).end !== true) throw new Error('백업 파일이 중간에 끊겼어요');
  const rows = Object.fromEntries(Object.keys(head.counts).map(k => [k, []]));
  for (const l of lines.slice(1, -1)) {
    const o = JSON.parse(l);
    if (!rows[o.t]) throw new Error(`머리에 없는 표예요: ${o.t}`);
    rows[o.t].push(l.slice(`{"t":${JSON.stringify(o.t)},"r":`.length, -1)); // DB 글자 그대로
  }
  for (const [k, n] of Object.entries(head.counts)) if (rows[k].length !== n) throw new Error(`${k} 줄 수가 달라요 (파일 ${rows[k].length}, DB ${n})`);
  return { head, rows };
}

/** 올리고, 다시 받아 확인까지 */
export async function uploadBank({ google, tok, parent, name, buf }) {
  const up = await google.upload(tok, parent, name, buf, GZ_MIME);
  const back = await google.download(tok, up.id);
  if (back.length !== buf.length || sha(back) !== sha(buf)) throw new Error(`Drive에 올린 파일이 원본과 달라요: ${name}`);
  readBank(back);
  return up;
}
