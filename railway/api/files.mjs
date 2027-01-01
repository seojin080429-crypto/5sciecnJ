// 문제은행 그림·한글 파일과 '문제 보내기' 화면 사진을 Google Drive에만 두고, DB에는 주소만 적어요.
// (정서진 규칙 2026-12-18 "문제은행도 그림같은거 다 구글드라이브에 저장만 하고, 서버에는 주소만 저장하는 방식을 고수해줘",
//  'DB 파일' 폴더는 학원 계정 Drive에 "db파일 폴더를 학원 계정에 둬")
//
// - Drive 연결은 밤 백업과 같은 하나(ops.backup_drive)를 써요. 데스크톱 앱을 학원 Google 계정으로 Drive 연결한 뒤
//   '기록 내보내기 → 밤 백업'에서 '이 앱의 Drive로 연결'을 한 번 누르면 돼요. 연결이 없으면 올리기·보기가 503으로 멈춰요.
// - POST /files            직원: 파일 하나 올리기 {kind:'bank'|'report', name, mime, data(base64), folder:[...]}
//                          → Drive 'DB 파일/…'에 올리고 ops.drive_files 에 적은 뒤 { id, url } 를 돌려줘요. DB에는 이 url 만 넣어요.
// - GET  /files/<id>       문제은행 그림·한글(kind=bank): 주소를 아는 사람은 볼 수 있어요(오답노트 링크의 그림도 이걸로 보여요).
//                          화면 사진(kind=report): 관리자만(Authorization 필요).
// - GET  /ppt/<8자>        전 과목 통합본(104): 주소를 아는 사람은 볼 수 있어요. 강의실 컴퓨터에서 설치 없이 열어요.
// - GET  /files/status     직원: 서버 Drive 연결 상태(앱 알림용)
// - POST /files/copy       관리자: DB에 남아 있는 예전 그림·한글·화면 사진을 Drive로 '복사만' 해요. DB 원본은 건드리지 않아요.
//                          올린 뒤 다시 받아 크기·SHA-256 을 원본과 대조하고, 맞은 것만 verified_at 을 적어요.
// - GET  /files/copy       관리자: 복사 진행·실패 목록, 비우면 줄어들 칸과 크기(비우기는 사용자 확인 뒤 따로 하는 마이그레이션)
import { createHash } from 'node:crypto';
import { brotliDecompressSync, createBrotliDecompress } from 'node:zlib';
import { googleApi } from './backup.mjs';

const ROOT = 'DB 파일';
// 누구나 열 수 있는 주소로 나가니 그림·한글만 받아요(html·svg 같은 건 안 받아요)
const OK_MIME = /^(image\/(png|jpeg|webp|gif)|application\/(hwp\+zip|x-hwp|haansofthwp|vnd\.hancom\.hwpx?|octet-stream))$/;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_LESSON_BYTES = 40 * 1024 * 1024; // 수업 HTML(kind=lesson)은 서버만 올려요. 그림이 많은 강의는 27MB
const LESSON_CSP = "sandbox allow-scripts allow-popups allow-modals allow-downloads; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; style-src 'unsafe-inline' data:; img-src data: blob:; font-src data:; media-src data: blob:; connect-src data: blob:; worker-src blob: data:; frame-ancestors *";
const ID_RE = /^[\w-]{10,120}$/;
const sha = buf => createHash('sha256').update(buf).digest('hex');
const clean = s => String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'application/hwp+zip': 'hwpx' };
const dataUrl = u => { const m = /^data:([^;,]+)(?:;[^,]*)?;base64,(.*)$/s.exec(String(u || '')); return m ? { mime: m[1], buf: Buffer.from(m[2], 'base64') } : null; };

/** 문제은행 폴더: 앱(bank/views1.js drivePath)과 같아요 */
export const bankFolder = (subject, kind) => ['문제 DB', clean(subject) || '과목 없음', kind === '한글' ? '한글' : '그림'];
export const reportFolder = () => ['문제 보내기 사진'];

export function makeFiles({ db, google = googleApi(), log = console, cacheBytes = 64 * 1024 * 1024 }) {
  const folders = new Map();
  let tokCache = null; // { tok, at, linkAt }
  async function link() { return (await db.query(`select * from ops.backup_drive where id = 1`)).rows[0] || null; }
  async function token() {
    const cred = await link();
    if (!cred) throw Object.assign(new Error('서버에 Google Drive가 아직 연결되지 않았어요. 운영실 앱 \'기록 내보내기 → 밤 백업\'에서 학원 계정 Drive를 연결해 주세요.'), { status: 503 });
    const linkAt = String(cred.linked_at);
    if (tokCache && tokCache.linkAt === linkAt && Date.now() - tokCache.at < 45 * 60e3) return tokCache.tok;
    const tok = await google.accessToken(cred);
    if (!tokCache || tokCache.linkAt !== linkAt) folders.clear();
    tokCache = { tok, at: Date.now(), linkAt };
    return tok;
  }

  /** 파일 하나를 Drive에 올리고 ops.drive_files 에 적어요. src 가 있으면 '예전 DB 값의 사본'이에요. */
  async function put({ kind, name, mime, buf, folder, user = null, src = null }) {
    if (!['bank', 'report', 'lesson'].includes(kind)) throw Object.assign(new Error('파일 종류가 올바르지 않아요'), { status: 400 });
    if (!buf?.length) throw Object.assign(new Error('빈 파일이에요'), { status: 400 });
    const max = kind === 'lesson' ? MAX_LESSON_BYTES : MAX_BYTES;
    if (buf.length > max) throw Object.assign(new Error(`파일이 너무 커요(${max / 1024 / 1024}MB까지)`), { status: 413 });
    mime = /^[\w.+-]+\/[\w.+-]+$/.test(String(mime || '')) ? mime : 'application/octet-stream';
    const tok = await token();
    const parent = await google.folderPath(tok, [ROOT, ...folder.map(clean).filter(Boolean)].slice(0, 6), folders);
    const fname = clean(name) || `파일.${EXT[mime] || 'bin'}`;
    const up = await google.upload(tok, parent, fname, buf, mime);
    const hash = sha(buf);
    await db.query(`insert into ops.drive_files(drive_id, kind, name, mime, bytes, sha256, created_by, src_table, src_id, src_col, src_path)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,coalesce($11,''))
      on conflict (drive_id) do nothing`,
    [up.id, kind, fname, mime, buf.length, hash, user, src?.table || null, src?.id || null, src?.col || null, src?.path || null]);
    return { id: up.id, bytes: buf.length, sha256: hash, mime };
  }

  /* 같은 그림을 여러 번 받지 않게 서버 메모리에 잠깐 담아 둬요(최근 것부터, 합쳐 64MB까지) */
  const cache = new Map(); let cached = 0;
  const remember = (id, v) => {
    if (v.buf.length > cacheBytes / 2) return; // 수업 HTML(한 강 8~27MB)도 담기게
    cache.set(id, v); cached += v.buf.length;
    for (const [k, x] of cache) { if (cached <= cacheBytes) break; cache.delete(k); cached -= x.buf.length; }
  };
  async function get(id) {
    if (!ID_RE.test(id)) return null;
    if (cache.has(id)) { const v = cache.get(id); cache.delete(id); cache.set(id, v); return v; }
    const row = (await db.query(`select drive_id, kind, mime, bytes, sha256 from ops.drive_files where drive_id = $1`, [id])).rows[0];
    if (!row) return null;
    const buf = await google.download(await token(), id);
    const v = { ...row, buf };
    remember(id, v);
    return v;
  }

  /** 조교 계약서(staff-private.mjs): 이미 암호로 바꾼 덩어리만 받아요. ops.drive_files 에 안 적어서 /files/<id> 로는 열리지 않아요 */
  const sealed = {
    async put(name, buf) { const tok = await token(); return (await google.upload(tok, await google.folderPath(tok, [ROOT, '조교 계약서(암호)'], folders), name, buf, 'application/octet-stream')).id; },
    async get(id) { return google.download(await token(), id); },
    async trash(id) { return google.trash(await token(), id); },
  };

  async function status() {
    const cred = await link();
    if (!cred) return { linked: false };
    try { await token(); return { linked: true, email: cred.email, linked_at: cred.linked_at }; }
    catch (e) { return { linked: false, email: cred.email, error: e.message, expired: !!e.expired }; }
  }

  /* ---------- 예전 DB 값을 Drive로 복사만 (원본은 그대로) ---------- */
  let job = null; // { started_at, finished_at, done, copied, verified, skipped, failed: [], running }
  const SOURCES = ['bank_questions.img', 'bank_questions.sol_img', 'bank_questions.typed.figs', 'bank_files.hwpx', 'problem_reports.screenshot'];

  /** 한 값: 이미 같은 내용(sha)으로 확인된 사본이 있으면 건너뛰고, 아니면 올리고 다시 받아 대조해요 */
  async function copyOne(src, buf, mime, kind, name, folder) {
    const hash = sha(buf);
    const had = (await db.query(`select drive_id, sha256, verified_at from ops.drive_files where src_table = $1 and src_id = $2 and src_col = $3 and src_path = $4`,
      [src.table, src.id, src.col, src.path || ''])).rows[0];
    if (had && had.sha256 === hash && had.verified_at) { job.skipped++; return; }
    if (had) await db.query(`delete from ops.drive_files where drive_id = $1`, [had.drive_id]); // 원본이 바뀌었거나 대조 실패: 새로 올려요(예전 Drive 사본은 남아요)
    const up = await put({ kind, name, mime, buf, folder, src });
    job.copied++;
    const back = await google.download(await token(), up.id);
    if (back.length !== buf.length || sha(back) !== hash) throw new Error(`대조 실패: 올린 ${buf.length}B / 받은 ${back.length}B`);
    await db.query(`update ops.drive_files set verified_at = now() where drive_id = $1`, [up.id]);
    job.verified++;
  }
  const fail = (src, e) => { job.failed.push({ ...src, error: String(e.message || e).slice(0, 300) }); log.warn?.('Drive 복사 실패', src, e.message); };

  async function copyAll() {
    await token(); // 연결이 없으면 바로 멈춰요
    const ids = (await db.query(`select id from public.bank_questions order by created_at, id`)).rows.map(r => r.id);
    for (const id of ids) {
      const q = (await db.query(`select id, code, subject, img, sol_img, typed from public.bank_questions where id = $1`, [id])).rows[0]; if (!q) continue;
      const base = clean(q.code) || q.id, folder = bankFolder(q.subject, '그림');
      for (const [col, label] of [['img', '문제'], ['sol_img', '해설']]) {
        const p = dataUrl(q[col]); if (!p) continue;
        const src = { table: 'bank_questions', id: q.id, col, path: '' };
        try { await copyOne(src, p.buf, p.mime, 'bank', `${base}_${label}.${EXT[p.mime] || 'bin'}`, folder); } catch (e) { fail(src, e); }
      }
      const figs = Array.isArray(q.typed?.figs) ? q.typed.figs : [];
      for (let i = 0; i < figs.length; i++) for (const key of ['orig', 'gen']) {
        const p = dataUrl(figs[i]?.[key]); if (!p) continue;
        const src = { table: 'bank_questions', id: q.id, col: 'typed', path: `figs/${i}/${key}` };
        try { await copyOne(src, p.buf, p.mime, 'bank', `${base}_그림${i + 1}_${key === 'gen' ? '다시그림' : '원본'}.${EXT[p.mime] || 'bin'}`, folder); } catch (e) { fail(src, e); }
      }
      job.done++;
      if (job.done % 100 === 0) log.log?.(`Drive 복사 진행: 문제 ${job.done}/${ids.length} · 올림 ${job.copied} · 대조 맞음 ${job.verified} · 이미 있음 ${job.skipped} · 실패 ${job.failed.length}`);
    }
    const files = (await db.query(`select f.question_id, q.code, q.subject from public.bank_files f join public.bank_questions q on q.id = f.question_id where f.hwpx is not null order by f.question_id`)).rows;
    for (const f of files) {
      const r = (await db.query(`select hwpx from public.bank_files where question_id = $1`, [f.question_id])).rows[0]; if (!r?.hwpx) continue;
      const src = { table: 'bank_files', id: f.question_id, col: 'hwpx', path: '' };
      try { await copyOne(src, Buffer.from(r.hwpx, 'base64'), 'application/hwp+zip', 'bank', `${clean(f.code) || f.question_id}.hwpx`, bankFolder(f.subject, '한글')); } catch (e) { fail(src, e); }
      job.done++;
    }
    const reps = (await db.query(`select id from public.problem_reports where screenshot like 'data:%' order by created_at`)).rows;
    for (const { id } of reps) {
      const r = (await db.query(`select screenshot, created_at from public.problem_reports where id = $1`, [id])).rows[0]; const p = dataUrl(r?.screenshot); if (!p) continue;
      const src = { table: 'problem_reports', id, col: 'screenshot', path: '' };
      try { await copyOne(src, p.buf, p.mime, 'report', `${new Date(r.created_at).toISOString().slice(0, 10)}_${id}.${EXT[p.mime] || 'bin'}`, reportFolder()); } catch (e) { fail(src, e); }
      job.done++;
    }
  }

  function startCopy(user) {
    if (job?.running) return job;
    job = { started_at: new Date().toISOString(), finished_at: null, by: user?.name || null, running: true, done: 0, copied: 0, verified: 0, skipped: 0, failed: [], error: null };
    log.log?.('Drive 복사 시작 (DB 원본은 그대로)');
    copyAll().catch(e => { job.error = e.message; log.warn?.('Drive 복사 멈춤:', e.message); })
      .finally(async () => { job.running = false; job.finished_at = new Date().toISOString(); log.log?.(`Drive 복사 끝: 올림 ${job.copied}, 대조 맞음 ${job.verified}, 이미 있음 ${job.skipped}, 실패 ${job.failed.length}${job.error ? `, 멈춘 까닭 ${job.error}` : ''}`);
        job.failed.slice(0, 20).forEach(f => log.warn?.('Drive 복사 실패 항목', JSON.stringify(f)));
        // 비우기 전에 확인할 숫자: 칸마다 DB에 남은 값 n개(b바이트) 중 Drive 사본이 확인된 것 ok개(okb바이트)
        try { const s = await scope(); log.log?.('Drive 사본 확인: ' + JSON.stringify({ rows: s.rows, db_bytes: s.db_bytes, file_bytes_in_db: s.file_bytes_in_db })); } catch (e) { log.warn?.('Drive 사본 확인 숫자를 못 셌어요:', e.message); } });
    return job;
  }

  /** 비우기 범위: 칸마다 '지금 DB에 남은 파일 값'과 그중 Drive 사본이 확인된 것의 개수·크기 */
  async function scope() {
    const one = async (sql) => (await db.query(sql)).rows[0];
    const ver = (table, col, path = '') => `exists (select 1 from ops.drive_files d where d.src_table = '${table}' and d.src_col = '${col}' and d.src_path = ${path} and d.verified_at is not null`;
    const rows = [];
    for (const col of ['img', 'sol_img']) {
      const r = await one(`select count(*)::int n, coalesce(sum(octet_length(${col})),0)::bigint b,
        count(*) filter (where ${ver('bank_questions', col, "''")} and d.src_id = q.id::text and d.sha256 = encode(sha256(decode(substring(q.${col} from position(',' in q.${col}) + 1), 'base64')), 'hex')))::int ok,
        coalesce(sum(octet_length(${col})) filter (where ${ver('bank_questions', col, "''")} and d.src_id = q.id::text and d.sha256 = encode(sha256(decode(substring(q.${col} from position(',' in q.${col}) + 1), 'base64')), 'hex'))),0)::bigint okb
        from public.bank_questions q where q.${col} like 'data:%'`);
      rows.push({ where: `bank_questions.${col}`, ...r });
    }
    rows.push({ where: 'bank_questions.typed (figs 그림)', ...await one(`select count(*)::int n, coalesce(sum(octet_length(v)),0)::bigint b,
        count(*) filter (where ${ver('bank_questions', 'typed', "('figs/' || i || '/' || k)")} and d.src_id = x.id::text and d.sha256 = encode(sha256(decode(substring(v from position(',' in v) + 1), 'base64')), 'hex')))::int ok,
        coalesce(sum(octet_length(v)) filter (where ${ver('bank_questions', 'typed', "('figs/' || i || '/' || k)")} and d.src_id = x.id::text and d.sha256 = encode(sha256(decode(substring(v from position(',' in v) + 1), 'base64')), 'hex'))),0)::bigint okb
        from (select q.id, (f.o - 1) i, k.k, f.e ->> k.k v from public.bank_questions q, jsonb_array_elements(case when jsonb_typeof(q.typed -> 'figs') = 'array' then q.typed -> 'figs' else '[]'::jsonb end) with ordinality f(e, o), (values ('orig'), ('gen')) k(k)) x
        where v like 'data:%'`) });
    rows.push({ where: 'bank_files.hwpx', ...await one(`select count(*)::int n, coalesce(sum(octet_length(hwpx)),0)::bigint b,
        count(*) filter (where ${ver('bank_files', 'hwpx', "''")} and d.src_id = f.question_id::text and d.sha256 = encode(sha256(decode(f.hwpx, 'base64')), 'hex')))::int ok,
        coalesce(sum(octet_length(hwpx)) filter (where ${ver('bank_files', 'hwpx', "''")} and d.src_id = f.question_id::text and d.sha256 = encode(sha256(decode(f.hwpx, 'base64')), 'hex'))),0)::bigint okb
        from public.bank_files f where f.hwpx is not null`) });
    rows.push({ where: 'problem_reports.screenshot', ...await one(`select count(*)::int n, coalesce(sum(octet_length(screenshot)),0)::bigint b,
        count(*) filter (where ${ver('problem_reports', 'screenshot', "''")} and d.src_id = r.id::text and d.sha256 = encode(sha256(decode(substring(r.screenshot from position(',' in r.screenshot) + 1), 'base64')), 'hex')))::int ok,
        coalesce(sum(octet_length(screenshot)) filter (where ${ver('problem_reports', 'screenshot', "''")} and d.src_id = r.id::text and d.sha256 = encode(sha256(decode(substring(r.screenshot from position(',' in r.screenshot) + 1), 'base64')), 'hex'))),0)::bigint okb
        from public.problem_reports r where r.screenshot like 'data:%'`) });
    const size = await one(`select pg_database_size(current_database())::bigint db, pg_total_relation_size('public.bank_questions')::bigint bq, pg_total_relation_size('public.bank_files')::bigint bf, pg_total_relation_size('public.problem_reports')::bigint pr`);
    const left = rows.reduce((a, r) => a + Number(r.b), 0);
    // 비우고 VACUUM FULL 하면 줄어드는 크기 ≈ 값의 크기(압축돼 저장된 만큼이라 실제로는 이보다 조금 작을 수 있어요)
    return { rows: rows.map(r => ({ ...r, b: Number(r.b), okb: Number(r.okb) })), db_bytes: Number(size.db), tables: { bank_questions: Number(size.bq), bank_files: Number(size.bf), problem_reports: Number(size.pr) }, file_bytes_in_db: left };
  }

  /* ---------- DB 비우기: Drive 사본이 확인된 예전 값만 주소로 바꾸고, 그다음 VACUUM FULL ----------
     (정서진 2026-12-18 "정리해"; 문제은행 0.2.43 출시 뒤 FILES_CLEAR_ON_START=1 로 한 번 돌려요)
     - 먼저 복사를 한 번 더 돌려 그사이 예전 앱이 넣은 data: 값도 Drive에 올리고 대조해요(이미 확인된 건 건너뜀).
     - 바꾸는 건 sha256 이 Drive 사본과 같은 값만이에요. 다르거나 확인 안 된 값은 그대로 둬요.
     - 20줄씩 따로 커밋 + CHECKPOINT (한 번에 하다 WAL 로 저장공간이 찼어요): 문제 줄의 사용자 트리거(updated_at·updated_by 바꾸는 것)는 이 동안만 꺼요(선생님 PC가 모든 문제를 다시 올리지 않게).
     - 046 칸 제한(data:image만)이 남아 있으면 아무것도 안 바꾸고 멈춰요(079 필요). */
  let clearJob = null;
  async function clearAll(base) {
    if (!/^https:\/\/[\w.-]+$/.test(base || '')) throw new Error('서버 공개 주소(PUBLIC_URL)를 몰라서 멈췄어요');
    const blocked = (await db.query(`select conname from pg_constraint where conrelid = 'public.bank_questions'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%data:image%' and pg_get_constraintdef(oid) not like '%https%'`)).rows;
    if (blocked.length) throw new Error('문제 그림 칸이 아직 data: 만 받아요(079 먼저): ' + blocked.map(r => r.conname).join(', '));
    const before = await scope();
    clearJob.before = { db_bytes: before.db_bytes, file_bytes_in_db: before.file_bytes_in_db, rows: before.rows.map(r => [r.where, r.n, r.ok]) };
    log.log?.('DB 비우기 전: ' + JSON.stringify(clearJob.before));
    const url = id => `${base}/files/${id}`;
    const ver = (await db.query(`select drive_id, sha256, src_table, src_id, src_col, src_path from ops.drive_files where src_table is not null and verified_at is not null`)).rows;
    const V = new Map(ver.map(r => [`${r.src_table}|${r.src_id}|${r.src_col}|${r.src_path}`, r]));
    const n = { img: 0, sol_img: 0, figs: 0, hwpx: 0, screenshot: 0, kept: 0 };
    // 2026-12-18: 한 트랜잭션으로 돌렸다가 WAL 이 저장공간(500MB)을 채워 DB가 멈췄어요.
    // 이제 BATCH 줄씩 따로 커밋하고, 커밋마다 CHECKPOINT 로 WAL 을 돌려쓰게 해요. WAL 이 WAL_STOP 을 넘으면 멈춰요(바꾼 건 그대로 둠).
    const BATCH = 20, WAL_STOP = 250 * 1024 * 1024;
    const walBytes = async () => { try { return Number((await db.query(`select coalesce(sum(size),0) b from pg_ls_waldir()`)).rows[0].b); } catch { return null; } };
    async function batch(label, items, fn) {
      for (let i = 0; i < items.length; i += BATCH) {
        const c = await db.connect();
        try {
          await c.query('begin');
          await c.query('alter table public.bank_questions disable trigger user');
          await c.query('alter table public.problem_reports disable trigger user');
          for (const it of items.slice(i, i + BATCH)) await fn(c, it);
          await c.query('alter table public.bank_questions enable trigger user');
          await c.query('alter table public.problem_reports enable trigger user');
          await c.query('commit');
        } catch (e) { await c.query('rollback').catch(() => {}); throw e; }
        finally { c.release(); }
        await db.query('checkpoint').catch(e => log.warn?.('checkpoint 못 함: ' + e.message));
        const w = await walBytes();
        log.log?.(`DB 비우기 진행: ${label} ${Math.min(i + BATCH, items.length)}/${items.length} · WAL ${w == null ? '?' : Math.round(w / 1048576) + 'MB'} · ${JSON.stringify(n)}`);
        if (w != null && w > WAL_STOP) throw new Error(`WAL 이 ${Math.round(w / 1048576)}MB 라 멈췄어요(바꾼 줄은 그대로, 다시 켜면 남은 것부터)`);
      }
    }
    const ids = (await db.query(`select id from public.bank_questions where img like 'data:%' or sol_img like 'data:%' or typed::text like '%"data:%' order by id`)).rows.map(r => r.id);
    await batch('문제', ids, async (c, id) => {
      const q = (await c.query(`select id, img, sol_img, typed from public.bank_questions where id = $1`, [id])).rows[0]; if (!q) return;
      const set = {};
      for (const col of ['img', 'sol_img']) {
        const p = dataUrl(q[col]); if (!p) continue;
        const v = V.get(`bank_questions|${q.id}|${col}|`);
        if (v && v.sha256 === sha(p.buf)) { set[col] = url(v.drive_id); n[col]++; } else n.kept++;
      }
      let typed = null;
      if (Array.isArray(q.typed?.figs)) {
        const figs = q.typed.figs.map((f, i) => {
          const g = f && typeof f === 'object' ? { ...f } : f;
          for (const k of ['orig', 'gen']) {
            const p = dataUrl(g?.[k]); if (!p) continue;
            const v = V.get(`bank_questions|${q.id}|typed|figs/${i}/${k}`);
            if (v && v.sha256 === sha(p.buf)) { g[k] = url(v.drive_id); n.figs++; typed = true; } else n.kept++;
          }
          return g;
        });
        if (typed) typed = { ...q.typed, figs };
      }
      if (!Object.keys(set).length && !typed) return;
      await c.query(`update public.bank_questions set img = coalesce($2, img), sol_img = coalesce($3, sol_img), typed = coalesce($4::jsonb, typed) where id = $1`,
        [q.id, set.img ?? null, set.sol_img ?? null, typed ? JSON.stringify(typed) : null]);
    });
    const fids = (await db.query(`select question_id from public.bank_files where hwpx is not null order by question_id`)).rows.map(r => r.question_id);
    await batch('한글', fids, async (c, qid) => {
      const r = (await c.query(`select hwpx, hwpx_url from public.bank_files where question_id = $1`, [qid])).rows[0]; if (!r?.hwpx) return;
      const v = V.get(`bank_files|${qid}|hwpx|`);
      if (v && v.sha256 === sha(Buffer.from(r.hwpx, 'base64'))) {
        await c.query(`update public.bank_files set hwpx = null, hwpx_url = coalesce(hwpx_url, $2) where question_id = $1`, [qid, url(v.drive_id)]); n.hwpx++;
      } else n.kept++;
    });
    const rids = (await db.query(`select id from public.problem_reports where screenshot like 'data:%'`)).rows.map(r => r.id);
    await batch('화면 사진', rids, async (c, rid) => {
      const r = (await c.query(`select screenshot from public.problem_reports where id = $1`, [rid])).rows[0]; const p = dataUrl(r?.screenshot); if (!p) return;
      const v = V.get(`problem_reports|${rid}|screenshot|`);
      if (v && v.sha256 === sha(p.buf)) { await c.query(`update public.problem_reports set screenshot = $2 where id = $1`, [rid, url(v.drive_id)]); n.screenshot++; } else n.kept++;
    });
    clearJob.changed = n;
    log.log?.('DB 비우기: 주소로 바꿈 ' + JSON.stringify(n));
    // VACUUM FULL 은 트랜잭션 밖에서 표마다 (잠깐 그 표를 잠가요)
    for (const t of ['public.bank_questions', 'public.bank_files', 'public.problem_reports', 'ops.drive_files']) { await db.query(`vacuum full analyze ${t}`); log.log?.(`VACUUM FULL 끝: ${t}`); }
    const after = await scope();
    clearJob.after = { db_bytes: after.db_bytes, file_bytes_in_db: after.file_bytes_in_db, tables: after.tables, rows: after.rows.map(r => [r.where, r.n, r.ok]) };
    log.log?.('DB 비운 뒤: ' + JSON.stringify(clearJob.after));
    // 시험 저장: 주소로 바꾼 문제 하나를 같은 주소로 다시 저장해 보고 되돌려요(칸 제한·트리거가 주소를 받는지)
    const one = (await db.query(`select id, img from public.bank_questions where img like 'https://%' limit 1`)).rows[0];
    if (one) {
      const t = await db.connect();
      try { await t.query('begin'); await t.query(`update public.bank_questions set img = $2, sol_img = $2 where id = $1`, [one.id, one.img]); clearJob.test_save = 'ok'; }
      catch (e) { clearJob.test_save = 'fail: ' + e.message; }
      finally { await t.query('rollback').catch(() => {}); t.release(); }
      log.log?.('시험 저장(되돌림): ' + clearJob.test_save + ' ' + one.img);
    }
  }
  function startClear(base) {
    if (clearJob?.running || job?.running) return clearJob;
    clearJob = { started_at: new Date().toISOString(), running: true, error: null };
    log.log?.('DB 비우기 시작: 먼저 Drive 복사 한 번 더');
    startCopy({ name: 'DB 비우기 전 복사' });
    (async () => { while (job?.running) await new Promise(r => setTimeout(r, 5e3));
      if (job?.error || job?.failed?.length) log.warn?.(`복사 실패 ${job.failed.length}개${job.error ? ', ' + job.error : ''}: 그 값들은 DB에 그대로 둬요`);
      await clearAll(base); })()
      .catch(e => { clearJob.error = e.message; log.warn?.('DB 비우기 멈춤:', e.message); })
      .finally(() => { clearJob.running = false; clearJob.finished_at = new Date().toISOString(); log.log?.('DB 비우기 끝' + (clearJob.error ? ': ' + clearJob.error : '')); });
    return clearJob;
  }

  /* 수업 HTML 가져오기: ops.lesson_import(080)에 적힌 압축본(.br)을 Drive에서 받아 풀고, 원본 SHA-256 과 같을 때만
     'DB 파일/수업 자료/<과목>'에 .html 로 올려요. 다시 받아 대조가 맞으면 자료실에 서버 주소(base/files/<id>)로 한 줄 넣어요. */
  let lessonJob = null;
  async function importLessons(base, all) {
    const rows = (await db.query(`select * from ops.lesson_import where short is null and ($1 or done_at is null) order by code`, [all])).rows; // 기다리는 강의만. all 이면 전부 다시 대조
    lessonJob.total = rows.length;
    const admin = (await db.query(`select p.id from public.profiles p where p.name = '정서진' and p.role = 'admin' and p.active limit 1`)).rows[0]?.id || null;
    for (const r of rows) {
      try {
        let id = r.drive_id;
        if (id) {
          const d = (await db.query(`select sha256, verified_at from ops.drive_files where drive_id = $1`, [id])).rows[0];
          if (!d || d.sha256 !== r.html_sha256 || !d.verified_at) id = null;
        }
        if (!id) {
          // br_id 는 Drive 파일 하나, 또는 Drive 한도 때문에 나눠 올린 조각들(쉼표로 이음, 순서대로 이어 붙여요)
          const parts = [];
          for (const pid of String(r.br_id).split(',').map(x => x.trim()).filter(Boolean)) parts.push(await google.download(await token(), pid));
          const br = Buffer.concat(parts);
          if (br.length !== Number(r.br_bytes) || sha(br) !== r.br_sha256) throw new Error('압축본이 목록과 달라요');
          const html = brotliDecompressSync(br);
          if (html.length !== Number(r.html_bytes) || sha(html) !== r.html_sha256) throw new Error('푼 HTML이 원본과 달라요');
          // 옛 판 줄은 지우지 않고 이름표만 떼요: 올리다 실패해도, 예전 주소를 열어 둔 사람도 옛 판이 계속 열려요
          await db.query(`update ops.drive_files set src_table = null, src_id = null, src_col = null where src_table = 'lesson_import' and src_id = $1 and src_col = 'html' and src_path = ''`, [r.code]);
          const up = await put({ kind: 'lesson', name: `${r.title}.html`, mime: 'text/html', buf: html, folder: ['수업 자료', r.subject], src: { table: 'lesson_import', id: r.code, col: 'html', path: '' } });
          const back = await google.download(await token(), up.id);
          if (back.length !== html.length || sha(back) !== r.html_sha256) throw new Error('올린 뒤 다시 받은 파일이 달라요');
          await db.query(`update ops.drive_files set verified_at = now() where drive_id = $1`, [up.id]);
          await db.query(`update ops.lesson_import set drive_id = $2, error = null where code = $1`, [r.code, up.id]);
          id = up.id; lessonJob.uploaded++;
        }
        const url = `${base}/files/${id}`;
        let m = (await db.query(`select id from public.materials where url = $1 limit 1`, [url])).rows[0];
        if (!m && r.material_id) {
          // 이미 자료실에 있던 강의를 새 판으로 바꾼 경우: 같은 자료실 줄이 새 파일을 가리키게 해요(줄은 그대로)
          m = (await db.query(`update public.materials set url = $2, file_size = $3 where id = $1 returning id`,
            [r.material_id, url, Number(r.html_bytes)])).rows[0];
          if (m) lessonJob.replaced = (lessonJob.replaced || 0) + 1;
        }
        if (!m) {
          m = (await db.query(`insert into public.materials (title, category, class_id, url, note, subject, unit, units, unit_order, week, file_name, file_size, mime_type, bundle_id, created_by)
            values ($1, '수업 자료', null, $2, '수업 HTML 슬라이드(Drive)', $3, '단원 없음', '{}'::text[], 999, null, $4, $5, 'text/html', null, $6) returning id`,
          [r.title, url, r.subject, `${r.title}.html`, Number(r.html_bytes), admin])).rows[0];
          lessonJob.linked++;
        }
        await db.query(`update ops.lesson_import set material_id = $2, done_at = coalesce(done_at, now()), error = null where code = $1`, [r.code, m.id]);
        lessonJob.done++;
      } catch (e) {
        lessonJob.failed.push({ code: r.code, error: e.message });
        await db.query(`update ops.lesson_import set error = $2 where code = $1`, [r.code, String(e.message).slice(0, 300)]).catch(() => {});
      }
    }
  }
  /** 아직 못 가져온 강의 수(새 판을 적은 마이그레이션 뒤, 또는 지난번에 실패한 것) */
  const lessonsWaiting = async () => (await db.query(`select count(*)::int n from ops.lesson_import where short is null and done_at is null`)).rows[0].n;
  function startLessonImport(base, all = false) {
    if (lessonJob?.running) return lessonJob;
    if (!/^https:\/\/[\w.-]+$/.test(String(base || ''))) throw new Error('서버 주소(https://...)를 몰라서 수업 자료를 가져오지 않았어요');
    lessonJob = { started_at: new Date().toISOString(), running: true, total: 0, done: 0, uploaded: 0, linked: 0, failed: [], error: null };
    log.log?.('수업 HTML 가져오기 시작');
    importLessons(base, all).catch(e => { lessonJob.error = e.message; })
      .finally(() => { lessonJob.running = false; lessonJob.finished_at = new Date().toISOString();
        log.log?.(`수업 HTML 가져오기 끝: ${lessonJob.done}/${lessonJob.total} · 새로 올림 ${lessonJob.uploaded} · 자료실 새 줄 ${lessonJob.linked} · 새 판으로 바꿈 ${lessonJob.replaced || 0} · 실패 ${lessonJob.failed.length}${lessonJob.error ? `, 멈춘 까닭 ${lessonJob.error}` : ''}`);
        lessonJob.failed.forEach(f => log.warn?.('수업 HTML 실패', JSON.stringify(f))); });
    return lessonJob;
  }

  /* 통합본(104): 압축본(.br) 그대로 Drive에 두고 짧은 고정 주소 /ppt/<short> 로 보여 줘요. 80MB라 /files 처럼 .html 로 다시 올리지 않아요.
     새 판은 마이그레이션으로 br_id·크기·SHA-256 만 바꾸면 되고 주소는 그대로예요. 메모리에는 최근 판 하나만 담아 둬요. */
  let deck = null; // { sha, br: Promise<Buffer> }
  async function pptInfo(short) {
    if (!/^[a-z0-9]{8}$/.test(short)) return null;
    return (await db.query(`select title, br_id, br_bytes, br_sha256, html_bytes, html_sha256 from ops.lesson_import where short = $1`, [short])).rows[0] || null;
  }
  async function pptBr(r) {
    if (deck?.sha === r.br_sha256) return deck.br;
    const d = { sha: r.br_sha256 };
    d.br = (async () => {
      const parts = [];
      for (const id of r.br_id.split(',')) parts.push(await google.download(await token(), id.trim()));
      const br = Buffer.concat(parts);
      if (br.length !== Number(r.br_bytes) || sha(br) !== r.br_sha256) throw new Error('통합본 압축 파일이 목록과 달라요');
      return br;
    })();
    deck = d;
    d.br.catch(() => { if (deck === d) deck = null; });
    return d.br;
  }
  /** 자료실 줄 만들기·고치기와 연결을 한 묶음으로. 서버가 둘 겹쳐 켜져도(배포 때) 줄을 잠가서 한 줄만 생겨요 */
  async function linkRow(code, hash, url) {
    const c = await db.connect();
    try {
      await c.query('begin');
      const r = (await c.query(`select * from ops.lesson_import where code = $1 for update`, [code])).rows[0];
      if (r.html_sha256 === hash) {
        let id = r.material_id; const name = `${r.title}.html`, size = Number(r.html_bytes);
        if (id) await c.query(`update public.materials set url = $2, file_size = $3, title = $4, file_name = $5 where id = $1 and url is distinct from $2`, [id, url, size, r.title, name]); // 자료실에서 지운 줄은 되살리지 않아요
        else {
          const admin = (await c.query(`select id from public.profiles where name = '정서진' and role = 'admin' and active limit 1`)).rows[0]?.id || null;
          id = (await c.query(`insert into public.materials (title, category, class_id, url, note, subject, unit, units, unit_order, week, file_name, file_size, mime_type, bundle_id, created_by)
            values ($1, '수업 자료', null, $2, '전 과목 수업 PPT 한 파일. 설치 없이 크롬·엣지에서 열려요', $3, '단원 없음', '{}'::text[], 0, null, $4, $5, 'text/html', null, $6) returning id`,
          [r.title, url, r.subject, name, size, admin])).rows[0].id;
        }
        await c.query(`update ops.lesson_import set material_id = $2, done_at = coalesce(done_at, now()), error = null where code = $1`, [code, id]);
      }
      await c.query('commit');
    } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
  }
  /** 서버가 켜질 때: 통합본을 자료실에 한 줄로 이어 둬요. ?v= 가 판마다 달라서 새 판이면 '쌤 확인' 표시도 다시 떠요 */
  async function linkPpt(base) {
    if (!/^https:\/\/[\w.-]+$/.test(String(base || ''))) throw new Error('서버 주소(https://...)를 몰라요');
    for (const r of (await db.query(`select * from ops.lesson_import where short is not null order by code`)).rows) {
      const url = `${base}/ppt/${r.short}?v=${r.html_sha256.slice(0, 8)}`;
      try {
        // 풀면 82MB라 한 번에 풀지 않고 흘려보내며 크기와 SHA-256 만 대조해요
        const h = createHash('sha256'), un = createBrotliDecompress(); let n = 0; un.end(await pptBr(r));
        for await (const c of un) { n += c.length; h.update(c); }
        if (n !== Number(r.html_bytes) || h.digest('hex') !== r.html_sha256) throw new Error('푼 HTML이 원본과 달라요');
        await linkRow(r.code, r.html_sha256, url);
        log.log?.(`통합본 준비 끝: ${r.title} · 판 ${r.html_sha256.slice(0, 8)} · 주소는 자료실에서 봐요(끝 ${r.short.slice(-2)})`);
      } catch (e) {
        log.warn?.('통합본 준비 실패:', e.message);
        await db.query(`update ops.lesson_import set error = $2 where code = $1`, [r.code, String(e.message).slice(0, 300)]).catch(() => {});
      }
    }
  }

  return { put, get, pptInfo, pptBr, linkPpt, sealed, status, startCopy, scope, startClear, clearJob: () => clearJob, lessonsWaiting, startLessonImport, lessonJob: () => lessonJob, job: () => job, SOURCES, token };
}

/** server.mjs 에서 쓰는 길 */
export async function filesRoute(req, res, p, { FILES, staffOf, readBody, json, CORS, publicBase }) {
  if (!FILES) return json(res, 503, { error: '이 서버에서 파일 올리기가 꺼져 있어요(DATABASE_URL 없음)' });
  if (p === '/files/status') {
    const me = await staffOf(req); if (!me) return json(res, 401, { error: '운영실에 다시 로그인해 주세요' });
    return json(res, 200, await FILES.status());
  }
  if (p === '/files/copy') {
    const me = await staffOf(req); if (!me) return json(res, 401, { error: '운영실에 다시 로그인해 주세요' });
    if (me.role !== 'admin') return json(res, 403, { error: '관리자만 할 수 있어요' });
    if (req.method === 'POST') { try { await FILES.token(); } catch (e) { return json(res, e.status ?? 503, { error: e.message }); } return json(res, 202, FILES.startCopy(me)); }
    return json(res, 200, { job: FILES.job(), clear: FILES.clearJob(), lessons: FILES.lessonJob(), scope: await FILES.scope() });
  }
  if (p === '/files') {
    if (req.method !== 'POST') return json(res, 405, { error: 'POST만 돼요' });
    const me = await staffOf(req); if (!me) return json(res, 401, { error: '운영실에 다시 로그인해 주세요' });
    let b; try { b = await readBody(req, 30e6); } catch (e) { return json(res, e.status ?? 400, { error: e.message }); }
    if (!OK_MIME.test(String(b.mime || ''))) return json(res, 415, { error: '그림(png·jpg·webp·gif)이나 한글(hwp·hwpx) 파일만 올릴 수 있어요' });
    const buf = Buffer.from(String(b.data || ''), 'base64');
    const kind = b.kind === 'report' ? 'report' : 'bank';
    const folder = kind === 'report' ? reportFolder() : bankFolder(b.subject, b.type === '한글' ? '한글' : '그림');
    try {
      const up = await FILES.put({ kind, name: b.name, mime: b.mime, buf, folder, user: me.id });
      console.log(`Drive 올림(/files): ${kind} ${b.type === '한글' ? '한글' : '그림'} ${buf.length}B`);
      return json(res, 200, { ...up, url: `${publicBase(req)}/files/${up.id}` });
    } catch (e) { return json(res, e.status ?? 502, { error: e.message }); }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'GET만 돼요' });
  if (p.startsWith('/ppt/')) {
    try {
      const r = await FILES.pptInfo(p.slice('/ppt/'.length));
      if (!r) return json(res, 404, { error: '없는 주소예요' });
      // 주소가 고정이라 열 때마다 새 판인지 물어보고, 같은 판이면 받아 둔 것을 그대로 써요(304)
      const h = { ...CORS, 'Content-Type': 'text/html; charset=utf-8', ETag: `"${r.html_sha256}"`, 'Cache-Control': 'private, no-cache', Vary: 'Accept-Encoding',
        'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': LESSON_CSP };
      if (String(req.headers['if-none-match'] || '').includes(r.html_sha256)) { res.writeHead(304, h); return res.end(); }
      if (req.method === 'HEAD') { res.writeHead(200, h); return res.end(); }
      const br = await FILES.pptBr(r);
      if (/\bbr\b(?!\s*;\s*q=0(\.0*)?\s*(,|$))/i.test(String(req.headers['accept-encoding'] || ''))) { res.writeHead(200, { ...h, 'Content-Encoding': 'br', 'Content-Length': br.length }); return res.end(br); }
      // 압축을 못 푸는 곳에는 조금씩 풀면서 보내요(여럿이 열어도 82MB씩 메모리에 쌓이지 않게)
      const un = createBrotliDecompress(); res.writeHead(200, { ...h, 'Content-Length': Number(r.html_bytes) });
      un.on('error', () => res.destroy()); res.on('close', () => un.destroy()); un.pipe(res); un.end(br); return;
    } catch (e) { return json(res, e.status === 503 ? 503 : 502, { error: `통합본을 불러오지 못했어요. USB에 넣어 둔 파일로 열어 주세요. (${e.message})` }); }
  }
  const id = p.slice('/files/'.length);
  let f;
  try { f = await FILES.get(id); } catch (e) { return json(res, e.status === 404 ? 404 : (e.status ?? 502), { error: e.status === 404 ? 'Drive에서 파일을 찾지 못했어요' : e.message }); }
  if (!f) return json(res, 404, { error: '없는 파일이에요' });
  if (f.kind === 'report') { const me = await staffOf(req); if (!me || me.role !== 'admin') return json(res, 403, { error: '관리자만 볼 수 있어요' }); }
  // 수업 자료 HTML(kind=lesson): 슬라이드로 보이게 HTML 그대로 주되, sandbox 로 이 서버와 다른 곳처럼 떼어 놔요(로그인·저장소에 못 닿게)
  if (f.kind === 'lesson') {
    res.writeHead(200, { ...CORS, 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': f.buf.length, ETag: `"${f.sha256}"`,
      'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': LESSON_CSP });
    return res.end(req.method === 'HEAD' ? undefined : f.buf);
  }
  res.writeHead(200, { ...CORS, 'Content-Type': f.mime, 'Content-Length': f.buf.length, ETag: `"${f.sha256}"`,
    'Cache-Control': f.kind === 'report' ? 'private, no-store' : 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'" });
  return res.end(req.method === 'HEAD' ? undefined : f.buf);
}
