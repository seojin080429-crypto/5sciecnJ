// 강의별 수업 PPT 8차(DB 110) 시험. 빈 시험 DB(SQLF 바로 앞 번호까지)에서만: SQLF=<마이그레이션 파일 이름, 안 적으면 110> DATABASE_URL=... BR=<압축본 폴더> MAN=<man.json> node tools/test-lesson-v8.mjs
import { createRequire } from 'node:module'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import { createServer } from 'node:http';
import { makeFiles, filesRoute } from '../railway/api/files.mjs';
const require = createRequire((process.env.JSDOM_DIR || new URL('../railway/api/node_modules', import.meta.url).pathname) + '/x.js'), pg = require('pg');
{ const u = new URL(process.env.DATABASE_URL || 'x://x'); if (!['127.0.0.1', 'localhost'].includes(u.hostname) || u.pathname !== '/stafftest' || u.search) throw new Error('시험 DB(stafftest)에서만 돌려요'); }
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL }), one = async (q, a) => (await db.query(q, a)).rows[0];
let n = 0, bad = 0; const ok = (t, v) => { n++; if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', t); };
const sha = b => createHash('sha256').update(b).digest('hex'), man = JSON.parse(fs.readFileSync(process.env.MAN)), SQL = fs.readFileSync(new URL('../supabase/migrations/' + (process.env.SQLF || '110_lesson_html_v8.sql'), import.meta.url), 'utf8');
const BK = SQL.match(/ops\.lesson_backup_\d{8}/)[0], NB = 276 + (/where code = '통합본'/.test(SQL) ? 1 : 0); // 112 부터는 통합본 줄도 같이 남겨요
const src = new Map(man.map(m => [m.id, `${process.env.BR}/${m.n}.html.br`])), disk = new Map(); let ups = 0;
const google = { accessToken: async () => 't', folderPath: async (_, p) => p.join('/'), upload: async (_, dir, name, buf) => { const id = 'newfile_' + String(++ups).padStart(6, '0'); disk.set(id, { dir, name, buf }); return { id }; },
  download: async (_, id) => { if (src.has(id)) return fs.readFileSync(src.get(id)); if (!disk.has(id)) throw Object.assign(new Error('없음'), { status: 404 }); return disk.get(id).buf; } };
await db.query(`insert into ops.backup_drive (id, refresh_token, client_id, email) values (1, 'x', 'x', 'x') on conflict do nothing`);
// 지금 운영처럼: 71개 모두 옛 판이 자료실에 있는 상태
await db.query(`with m as (insert into public.materials (title, category, url, subject, unit, units, unit_order, file_name, file_size, mime_type) select title, '수업 자료', 'https://api.example.com/files/old_' || md5(code), subject, '단원 없음', '{}', 999, title, 1, 'text/html' from ops.lesson_import where short is null returning id, title)
  update ops.lesson_import l set material_id = m.id, drive_id = 'old_' || md5(l.code), done_at = now() from m where m.title = l.title and l.short is null`);
await db.query(`insert into ops.drive_files (drive_id, kind, name, mime, bytes, sha256, verified_at, src_table, src_id, src_col, src_path) select drive_id, 'lesson', title, 'text/html', html_bytes, html_sha256, now(), 'lesson_import', code, 'html', '' from ops.lesson_import where short is null`);
const before = (await db.query(`select code, material_id, drive_id from ops.lesson_import where short is null`)).rows; ok('시작: 강의 71개', before.length === 71 && before.every(r => r.material_id));
const mats = (await one(`select count(*)::int c from public.materials`)).c;
await db.query(`update ops.drive_files set verified_at = null where src_id in ('물질과 에너지 1-00', '화학 반응의 세계 1-00')`);
const run = async () => { const c = await db.connect(); try { await c.query('begin'); await c.query(SQL); await c.query('commit'); } finally { c.release(); } };
await run(); ok('바꿀 것 69개', (await one(`select count(*)::int c from ops.lesson_import where done_at is null and short is null`)).c === 69);
ok('바꾸기 전 줄을 남김', (await one(`select count(*)::int c from ${BK}`)).c === NB);
const back = async when => {
// 되돌리기: 남겨 둔 줄만으로
await db.query(`update ops.lesson_import l set br_id = b.row->>'br_id', br_bytes = (b.row->>'br_bytes')::bigint, br_sha256 = b.row->>'br_sha256', html_bytes = (b.row->>'html_bytes')::bigint, html_sha256 = b.row->>'html_sha256', drive_id = b.row->>'drive_id', done_at = (b.row->>'done_at')::timestamptz, error = b.row->>'error' from ${BK} b where b.tbl = 'lesson_import' and b.row->>'code' = l.code`);
await db.query(`update public.materials m set url = b.row->>'url', file_size = (b.row->>'file_size')::bigint from ${BK} b where b.tbl = 'materials' and (b.row->>'id')::uuid = m.id`);
await db.query(`update public.lesson_units u set slides = (b.row->>'slides')::int, state = b.row->>'state', upto = (b.row->>'upto')::int, html_sha256 = b.row->>'html_sha256' from ${BK} b where b.tbl = 'lesson_units' and b.row->>'subject' = u.subject and b.row->>'code' = u.code`);
await db.query(`update ops.drive_files d set src_table = null, src_id = null, src_col = null from ${BK} b where b.tbl = 'lesson_import' and d.src_table = 'lesson_import' and d.src_id = b.row->>'code'`);
await db.query(`update ops.drive_files d set src_table = b.row->>'src_table', src_id = b.row->>'src_id', src_col = b.row->>'src_col' from ${BK} b where b.tbl = 'drive_files' and b.row->>'drive_id' = d.drive_id`);
const u0 = ups, X = makeFiles({ db, google, log: { log() {}, warn() {} } });
ok(`되돌리기(${when}): 71강 모두 옛 주소·옛 파일 이름표, 기다리는 것 0, 전부 다시 대조해도 그대로`, (await X.lessonsWaiting()) === 0 && (await one(`select count(*)::int c from ops.drive_files where src_table = 'lesson_import' and drive_id like 'old_%'`)).c === 71
  && (await db.query(`select 1 from public.lesson_units where state <> 'done'`)).rows.length === 0);
await db.query(`update ops.drive_files set verified_at = now() where drive_id like 'old_%'`);
X.startLessonImport('https://api.example.com', true); while (X.lessonJob().running) await new Promise(r => setTimeout(r, 100));
ok(`되돌리기(${when}): 다시 켜도 그대로`, X.lessonJob().total === 71 && ups === u0 && !X.lessonJob().failed.length && (await one(`select count(*)::int c from public.materials where url like '%/files/old_%'`)).c === 71);
};
const oldOpen = async F0 => { for (const b of before) { const f = await F0.get(b.drive_id).catch(() => null); if (!f) return false; } return true; };
for (const b of before) disk.set(b.drive_id, { buf: Buffer.from('옛 판 ' + b.code) });
{ const real = google.upload; google.upload = async () => { throw new Error('Drive 가 멈춤'); }; const X = makeFiles({ db, google, log: { log() {}, warn() {} } });
  X.startLessonImport('https://api.example.com'); while (X.lessonJob().running) await new Promise(r => setTimeout(r, 100));
  ok('올리기가 모두 실패해도 옛 판이 그대로 열림', X.lessonJob().failed.length === 69 && await oldOpen(makeFiles({ db, google, log: {} })) && (await one(`select count(*)::int c from public.materials where url like '%/files/old_%'`)).c === 71);
  google.upload = async (_, dir, name, buf) => { const id = 'broken_' + String(++ups).padStart(6, '0'); disk.set(id, { dir, name, buf: Buffer.from('깨짐') }); return { id }; }; const Y = makeFiles({ db, google, log: { log() {}, warn() {} } });
  Y.startLessonImport('https://api.example.com'); while (Y.lessonJob().running) await new Promise(r => setTimeout(r, 100));
  ok('깨져서 올라가도 옛 판을 그대로 가리킴', Y.lessonJob().failed.length === 69 && await oldOpen(makeFiles({ db, google, log: {} })) && (await one(`select count(*)::int c from public.materials where url like '%/files/old_%'`)).c === 71);
  let left = 20; google.upload = async (...a) => { if (left-- <= 0) throw new Error('중간에 끊김'); return real(...a); }; const Z = makeFiles({ db, google, log: { log() {}, warn() {} } });
  Z.startLessonImport('https://api.example.com'); while (Z.lessonJob().running) await new Promise(r => setTimeout(r, 100));
  ok('20개만 되고 끊김: 나머지 49개는 기다림', Z.lessonJob().replaced === 20 && (await Z.lessonsWaiting()) === 49);
  google.upload = real; await back('일부만 바뀐 뒤'); await db.query(`delete from ${BK}`); await db.query(`update ops.drive_files set verified_at = null where src_id in ('물질과 에너지 1-00', '화학 반응의 세계 1-00')`); await run(); ups = 0; }
ok('실패한 강의는 다음에 켤 때 다시 가져옴', (await makeFiles({ db, google, log: {} }).lessonsWaiting()) === 69);
const logs = [], F = makeFiles({ db, google, log: { log: x => logs.push(x), warn: (...x) => logs.push('W ' + x.join(' ')) } });
F.startLessonImport('https://api.example.com'); while (F.lessonJob().running) await new Promise(r => setTimeout(r, 200)); console.log(logs.at(-1)); ok('실패 0, 새로 올림 69, 바꿈 69', !F.lessonJob().failed.length && ups === 69 && F.lessonJob().replaced === 69 && !F.lessonJob().error);
const after = new Map((await db.query(`select l.code, l.material_id, l.drive_id, l.html_sha256, m.url, m.file_size::bigint::text sz from ops.lesson_import l join public.materials m on m.id = l.material_id where l.short is null`)).rows.map(r => [r.code, r]));
ok('자료실 줄은 그대로, 주소만 새 파일', before.every(b => after.get(b.code)?.material_id === b.material_id) && man.every(m => after.get(m.code).url === `https://api.example.com/files/${after.get(m.code).drive_id}` && after.get(m.code).sz === String(m.html_bytes)) && (await one(`select count(*)::int c from public.materials`)).c === mats);
ok('1-00 두 강은 (파일 확인 기록이 없어도) 안 바뀜', ['물질과 에너지 1-00', '화학 반응의 세계 1-00'].every(c => after.get(c).drive_id === before.find(b => b.code === c).drive_id));
ok('과목과 강의가 맞는 파일', man.every(m => { const f = disk.get(after.get(m.code).drive_id); return sha(f.buf) === m.html_sha256 && f.buf.includes(`<title>${m.code}. `) && f.name.includes(`_ ${m.c}. `) && f.dir.endsWith(m.code.slice(0, -5)); }));
const u = (await db.query(`select u.subject || ' ' || u.code code, u.slides, u.state, l.html_sha256 = u.html_sha256 same from public.lesson_units u join ops.lesson_import l on l.code = u.subject || ' ' || u.code`)).rows;
ok('진도 화면: 모두 지금 판, 장 수 맞음', u.length === 71 && u.every(x => x.state === 'done' && x.same !== false) && man.every(m => u.find(x => x.code === m.code).slides === m.slides));
ok('다 가져오면 기다리는 것 0', (await F.lessonsWaiting()) === 0);
const up0 = ups; await run(); F.startLessonImport('https://api.example.com'); while (F.lessonJob().running) await new Promise(r => setTimeout(r, 100)); ok('두 번 돌려도 다시 안 올림', ups === up0 && (await one(`select count(*)::int c from ${BK}`)).c === NB);
ok('바뀐 뒤에도 옛 주소는 옛 판으로 열림', await oldOpen(makeFiles({ db, google, log: {} })));
const srv = createServer((q, s) => filesRoute(q, s, new URL(q.url, 'http://x').pathname, { FILES: F, CORS: {}, json: (r, c, b) => { r.writeHead(c); r.end(JSON.stringify(b)); } })); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const g = await fetch(`http://127.0.0.1:${srv.address().port}/files/${after.get('물질과 에너지 1-01').drive_id}`), csp = g.headers.get('content-security-policy');
ok('열기: 원본 그대로, 떼어 놓은 화면, 내려받기 저장 됨', sha(Buffer.from(await g.arrayBuffer())) === man.find(m => m.code === '물질과 에너지 1-01').html_sha256 && /^sandbox [^;]*allow-downloads/.test(csp) && !/allow-same-origin/.test(csp));
await back('다 바꾼 뒤');
console.log(`${n - bad}/${n}`); srv.close(); await db.end(); process.exit(bad ? 1 : 0);
