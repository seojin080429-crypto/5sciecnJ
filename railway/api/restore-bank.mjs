// 문제은행 백업 파일 되돌리기 (사람이 직접 돌려요. 서버가 저절로 돌리는 일은 없어요)
//
//   DATABASE_URL=… node restore-bank.mjs <문제은행_전체_날짜.jsonl.gz>              보기만: 무엇이 없고 무엇이 달라졌는지 세기만 해요
//   DATABASE_URL=… node restore-bank.mjs <파일> --apply                            지금 DB에 없는 줄만 다시 넣어요(실수로 지웠을 때)
//   DATABASE_URL=… node restore-bank.mjs <파일> --apply --overwrite                달라진 줄도 백업한 값으로 되돌려요
//
// - 백업 뒤에 새로 넣은 문제는 어느 경우에도 지우지 않아요.
// - 문제 id·코드를 그대로 되살려서 시험지·오답노트가 가리키던 문제가 다시 이어져요.
// - 전부 한 트랜잭션이라 중간에 실패하면 하나도 바뀌지 않아요.
import { readFile } from 'node:fs/promises';
import { readBank } from './bank-backup.mjs';

const ident = s => '"' + String(s).replace(/"/g, '""') + '"';
const tbl = name => name.split('.').map(ident).join('.');

export async function restoreBank(client, buf, { apply = false, overwrite = false, log = console.log } = {}) {
  const { head, rows } = readBank(buf);
  log(`백업 시각 ${head.created_at} · 문제 ${head.counts['public.bank_questions']}개`);
  const result = {};
  await client.query(apply ? 'begin' : 'begin read only');
  try {
    // 트리거가 코드·시각을 새로 매기지 않게(superuser 필요)
    if (apply) await client.query(`set local session_replication_role = replica`);
    for (const [name, list] of Object.entries(rows)) {
      const t = tbl(name);
      const { rows: [{ ok }] } = await client.query(`select to_regclass($1) is not null as ok`, [t]);
      if (!ok) throw new Error(`${name} 표가 DB에 없어요. 마이그레이션을 먼저 적용해 주세요`);
      const pk = (await client.query(`select a.attname as c from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = $1::regclass and i.indisprimary`, [t])).rows.map(r => r.c);
      const cols = (await client.query(`select attname as c from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = ''`, [t])).rows.map(r => r.c);
      const r = result[name] = { backup: list.length, missing: 0, changed: 0, inserted: 0, updated: 0 };
      const on = pk.map(c => `d.${ident(c)} = b.${ident(c)}`).join(' and ');
      for (let i = 0; i < list.length; i += 500) {
        const part = `[${list.slice(i, i + 500).join(',')}]`;
        const has = new Set(Object.keys(JSON.parse(list[i]))), use = cols.filter(c => has.has(c)); // 백업 뒤 새로 생긴 칸은 기본값
        const row = a => `jsonb_build_array(${use.map(c => `to_jsonb(${a}.${ident(c)})`).join(', ')})`;
        // 칸이 많아도 괜찮게 줄 전체를 jsonb 로 비교해요
        const c = (await client.query(`select count(*) filter (where d.${ident(pk[0])} is null)::int as missing,
            count(*) filter (where d.${ident(pk[0])} is not null and ${row('d')} is distinct from ${row('b')})::int as changed
          from jsonb_populate_recordset(null::${t}, $1::jsonb) b left join ${t} d on ${on}`, [part])).rows[0];
        r.missing += c.missing; r.changed += c.changed;
        if (!apply) continue;
        const list2 = use.map(ident).join(', ');
        r.inserted += (await client.query(`insert into ${t} (${list2}) select ${use.map(x => 'b.' + ident(x)).join(', ')} from jsonb_populate_recordset(null::${t}, $1::jsonb) b
          where not exists (select 1 from ${t} d where ${on})`, [part])).rowCount;
        const seq = name === 'public.bank_code_seq'; // 일련번호는 뒤로 가면 코드가 겹쳐서, 더 큰 쪽만 남겨요
        const set = use.filter(x => !pk.includes(x));
        if ((overwrite || seq) && set.length) r.updated += (await client.query(`update ${t} d set ${set.map(x => `${ident(x)} = b.${ident(x)}`).join(', ')}
          from jsonb_populate_recordset(null::${t}, $1::jsonb) b where ${on} and ${seq ? 'b.n > d.n' : `${row('d')} is distinct from ${row('b')}`}`, [part])).rowCount;
      }
      log(`${name}: 백업 ${r.backup} · 지금 없는 것 ${r.missing} · 달라진 것 ${r.changed}${apply ? ` → 넣음 ${r.inserted}, 되돌림 ${r.updated}` : ''}`);
    }
    if (apply) {
      // 가리키던 시험지·자료·직원이 이제 없으면 그 칸만 비워요(원래 'on delete set null' 규칙대로)
      const fks = (await client.query(`select c.conrelid::regclass::text as t, a.attname as col, c.confrelid::regclass::text as rt, ra.attname as rcol
        from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
        where c.contype = 'f' and c.confdeltype = 'n' and cardinality(c.conkey) = 1 and c.conrelid = any($1::regclass[])`, [Object.keys(rows).map(tbl)])).rows;
      for (const f of fks) await client.query(`update ${f.t} x set ${ident(f.col)} = null where x.${ident(f.col)} is not null and not exists (select 1 from ${f.rt} y where y.${ident(f.rcol)} = x.${ident(f.col)})`);
    }
    // 092 전 백업에는 난이도 1~9(level) 칸이 없어요. 되살린 문제는 옛 난이도(1~5)로 채워요
    if (apply && rows['public.bank_questions'] && (await client.query(`select 1 from pg_attribute where attrelid = 'public.bank_questions'::regclass and attname = 'level' and not attisdropped`)).rowCount)
      await client.query(`update public.bank_questions set level = (array[1, 2, 5, 8, 9])[difficulty] where level is null and difficulty is not null`);
    await client.query(apply ? 'commit' : 'rollback');
  } catch (e) { await client.query('rollback').catch(() => {}); throw e; }
  return result;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const file = process.argv.slice(2).find(a => !a.startsWith('--')), flag = f => process.argv.includes(f);
  if (!file || !process.env.DATABASE_URL || (flag('--overwrite') && !flag('--apply'))) {
    console.error('쓰는 법: DATABASE_URL=… node restore-bank.mjs <백업 파일> [--apply [--overwrite]]'); process.exit(2);
  }
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await restoreBank(client, await readFile(file), { apply: flag('--apply'), overwrite: flag('--overwrite') });
    console.log(flag('--apply') ? '되돌리기 끝' : '보기만 했어요. 실제로 넣으려면 --apply 를 붙여 주세요');
  } catch (e) { console.error('되돌리지 못했어요(바뀐 것 없음):', e.message); process.exitCode = 1; }
  finally { await client.end(); }
}
