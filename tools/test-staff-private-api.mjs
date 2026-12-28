/* 조교 정보 서버 시험: 진짜 server.mjs + 진짜 DB(빈 로컬). tools/sql-test/run-staff-private.sh 가 불러요. 값은 모두 지어낸 것. */
import { createRequire } from 'node:module'; import { randomBytes } from 'node:crypto'; import { execFileSync } from 'node:child_process';
const API = new URL('../railway/api/', import.meta.url);
const pg = createRequire(new URL('server.mjs', API))('pg');
const KEY = randomBytes(32).toString('hex'), KEY2 = randomBytes(32).toString('hex');
process.env.JWT_SECRET = randomBytes(32).toString('hex'); process.env.AUTH_URL = process.env.REST_URL = 'http://127.0.0.1:9';
const { server, signJwt, anonKey, serviceKey, setStaffPrivate } = await import(new URL('server.mjs', API));
const { makeStaffPrivate, cleanRrn, cleanAccount, cleanWage, makeBox } = await import(new URL('staff-private.mjs', API));
const { buildSheets } = await import(new URL('backup.mjs', API));
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 }), q = async (s, a) => (await pool.query(s, a)).rows;
let bad = 0, n = 0; const ok = (t, b) => { n++; if (!b) bad++; console.log((b ? 'PASS ' : 'FAIL ') + t); };
const logs = []; const spy = Object.fromEntries(['log', 'warn', 'error'].map(k => [k, (...a) => logs.push(a.join(' '))]));
const ID = i => `00000000-0000-4000-8000-00000000000${i}`, [BOSS, TA, TA2, OFF, FRESH] = [1, 2, 3, 4, 5].map(ID);
for (const [id, name, role, active] of [[BOSS, '관리자(시험)', 'admin', true], [TA, '조교(시험)', 'ta', true], [TA2, '다른조교(시험)', 'ta', true], [OFF, '꺼진관리자(시험)', 'admin', false], [FRESH, '새관리자(시험)', 'admin', true]]) {
  await q(`insert into auth.users(id, raw_user_meta_data, encrypted_password) values ($1, $2, 'x')`, [id, { name }]);
  await q('update public.profiles set name = $2, role = $3, active = $4 where id = $1', [id, name, role, active]);
}
await q(`update auth.users set raw_app_meta_data = '{"ops_initial_password":true}' where id = $1`, [FRESH]);
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
const tok = (sub, o = {}) => signJwt({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600, ...o });
const texts = [];
const call = async (who, act, body = {}, o = {}) => { const r = await fetch(`${base}/staff-private/${act}`, { method: o.method || 'POST', headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: 'Bearer ' + (o.raw ? who : tok(who)) } : {}) }, body: o.method === 'GET' ? undefined : JSON.stringify(body) }); const t = await r.text(); if (act !== 'reveal') texts.push(t); return { s: r.status, j: JSON.parse(t), h: r.headers }; };
const RRN = '990101-1234567', ACC = '110-123-456789', S = { wage: 12000, bank: '신한은행', account: ACC, rrn: RRN };

setStaffPrivate(makeStaffPrivate({ db: pool, key: '', log: spy }));
ok('열쇠가 없으면 계좌·주민번호는 저장 안 함(503), 시급은 됨', (await call(BOSS, 'save', { user_id: TA, rrn: RRN })).s === 503 && (await call(BOSS, 'save', { user_id: TA, wage: 11000 })).s === 200 && (await q('select count(*)::int n from ops.staff_private_key'))[0].n === 0);
const SP = makeStaffPrivate({ db: pool, key: KEY, log: spy }); setStaffPrivate(SP);
let r = await call(BOSS, 'save', { user_id: TA, ...S }); ok('관리자: 네 칸 저장', r.s === 200 && r.j.ok);
const [row] = await q('select * from ops.staff_private where user_id = $1', [TA]);
ok('DB 에는 암호로 바뀐 글자만', row.account_enc.startsWith('v1.') && row.rrn_enc.startsWith('v1.') && !JSON.stringify(row).includes('456789') && !JSON.stringify(row).includes('1234567') && !JSON.stringify(row).includes('990101'));
r = await call(BOSS, 'list'); let me = r.j.people.find(p => p.id === TA);
ok('목록: 시급·은행·뒤 4자리만, 전체 번호 없음', me.wage === 12000 && me.bank === '신한은행' && me.account_last4 === '6789' && me.rrn === true && !JSON.stringify(r.j).includes('123-456789') && !JSON.stringify(r.j).includes('1234567') && !/v1\./.test(JSON.stringify(r.j)));
ok('응답은 저장하지 말라고 표시(no-store)', r.h.get('cache-control') === 'no-store');
ok('보기: 전체 값', (await call(BOSS, 'reveal', { user_id: TA, field: 'rrn' })).j.value === RRN && (await call(BOSS, 'reveal', { user_id: TA, field: 'account' })).j.value === ACC);
r = await call(BOSS, 'log', { user_id: TA });
ok('기록: 누가 무엇을 봤는지, 값은 없음', r.j.log.filter(x => x.action === 'view').length === 2 && r.j.log[0].actor_name === '관리자(시험)' && !JSON.stringify(await q('select * from ops.staff_private_log')).match(/6789|990101|12000/));

const acts = [['list', {}], ['save', { user_id: TA, wage: 1 }], ['reveal', { user_id: TA, field: 'rrn' }], ['reveal', { user_id: TA, field: 'account' }], ['erase', { user_id: TA }], ['log', { user_id: TA }]];
const all = async (who, want, o) => { for (const [a, b] of acts) { const x = await call(who, a, b, o); if (x.s !== want || Object.keys(x.j).join() !== 'error') return false; } return true; };
ok('조교 본인 계정으로 직접 불러도 모두 403(본인 것도)', await all(TA, 403)); ok('다른 조교 403', await all(TA2, 403)); ok('꺼진 관리자 403', await all(OFF, 403)); ok('임시 비밀번호인 관리자 403', await all(FRESH, 403));
ok('로그인 없음·공개 키·서버 키 401', await all(null, 401) && await all(anonKey(), 401, { raw: true }) && await all(serviceKey(), 401, { raw: true }));
ok('가짜 서명·기한 지난 로그인 401', await all(tok(BOSS).slice(0, -3) + 'abc', 401, { raw: true }) && await all(tok(BOSS, { exp: 1 }), 401, { raw: true }));
ok('GET 405, 없는 동작 404', (await call(BOSS, 'list', {}, { method: 'GET' })).s === 405 && (await call(BOSS, 'constructor')).s === 404 && (await call(BOSS, '__proto__')).s === 404);
ok('거절당한 뒤에도 값 그대로', (await call(BOSS, 'list')).j.people.find(p => p.id === TA).wage === 12000);
/* 자동 API(PostgREST)가 쓰는 역할로 DB 를 직접 읽기 */
for (const role of ['anon', 'authenticated', 'service_role']) for (const t of ['staff_private', 'staff_private_log', 'staff_private_key']) {
  const c = await pool.connect(); let code; try { await c.query('begin'); await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [BOSS]); await c.query(`set local role ${role}`); await c.query(`select * from ops.${t}`); } catch (e) { code = e.code; } finally { await c.query('rollback'); c.release(); }
  if (code !== '42501') ok(`${role} 이 ops.${t} 를 읽음`, false);
}
ok('조교·관리자·서버 키 역할 모두 표를 직접 못 읽음(9가지)', true);
ok('public 에 이 표·칸이 없음', !(await q(`select 1 from information_schema.columns where table_schema = 'public' and (table_name like 'staff_private%' or column_name in ('hourly_wage','rrn_enc','account_enc'))`)).length);
ok('암호가 아닌 값은 DB 가 거절', await q(`update ops.staff_private set rrn_enc = 'plain'`).then(() => false, e => e.code === '23514'));

const no = async (b, re) => { const x = await call(BOSS, 'save', { user_id: TA, ...b }); return x.s === 400 && re.test(x.j.error) && !Object.values(b).some(v => v && x.j.error.includes(String(v))); };
ok('형식: 주민번호', await no({ rrn: '123' }, /13자리/) && await no({ rrn: '991301-1234567' }, /생년월일/) && await no({ rrn: '990230-1234567' }, /생년월일/) && await no({ rrn: '990101-3234567' }, /생년월일/));
ok('형식: 계좌·시급·은행', await no({ account: '12ab5678' }, /숫자/) && await no({ account: '1234567' }, /자릿수/) && await no({ wage: 0 }, /시급/) && await no({ wage: 1.5 }, /시급/) && await no({ bank: '신한 110123' }, /이름만/));
ok('계좌가 있는데 은행만 비우기는 막고 되돌림', await no({ bank: null }, /은행/) && (await call(BOSS, 'list')).j.people.find(p => p.id === TA).bank === '신한은행');
ok('외국인등록번호·붙여 쓴 번호도 받음', cleanRrn('0001015234567'.replace('5', '7')) === '000101-7234567' && cleanAccount(' 3333 01 1234567 ') === '3333011234567' && cleanWage('12,000원') === 12000);
await call(BOSS, 'save', { user_id: TA, wage: 13000 }); ok('한 칸만 고치면 나머지는 그대로', (await call(BOSS, 'reveal', { user_id: TA, field: 'rrn' })).j.value === RRN);
await call(BOSS, 'save', { user_id: TA, rrn: null }); me = (await call(BOSS, 'list')).j.people.find(p => p.id === TA); ok('한 칸만 지우기', !me.rrn && me.account && (await call(BOSS, 'reveal', { user_id: TA, field: 'rrn' })).s === 404);
await call(BOSS, 'save', { user_id: TA, rrn: RRN });
await call(BOSS, 'save', { user_id: TA2, bank: '토스뱅크', account: '1000-1234-5678' });
await q('update ops.staff_private a set account_enc = b.account_enc from ops.staff_private b where a.user_id = $1 and b.user_id = $2', [TA2, TA]);
ok('다른 사람 줄로 옮긴 암호는 안 풀림', (await call(BOSS, 'reveal', { user_id: TA2, field: 'account' })).s === 500);
const before = (await q('select count(*)::int n from ops.staff_private_log'))[0].n;
await q('alter table ops.staff_private_log rename to x'); ok('기록을 못 남기면 값도 안 줌', (await call(BOSS, 'reveal', { user_id: TA, field: 'rrn' })).j.value === undefined); await q('alter table ops.x rename to staff_private_log');

/* 다른 길로 새는지 */
const { sheets } = await buildSheets(pool), blob = JSON.stringify(sheets), enc = (await q('select account_enc a, rrn_enc r from ops.staff_private where user_id = $1', [TA]))[0];
ok('새벽 백업 엑셀에 없음(값·암호·시급)', !['456789', '1234567', '13000', enc.a, enc.r, '신한은행'].some(x => blob.includes(x)));
const dump = execFileSync('pg_dump', [process.env.DATABASE_URL, '--data-only'], { encoding: 'utf8', maxBuffer: 1e9 });
ok('DB 전체 덤프에 원래 값도 열쇠도 없음', dump.includes(enc.r) && ![RRN, RRN.replace('-', ''), ACC, KEY].some(x => dump.includes(x)));
const src = ['notion-records.mjs', 'notion-todos.mjs', 'bank-backup.mjs', 'backup.mjs', 'admin-users.mjs', 'files.mjs']; const { readFileSync } = await import('node:fs');
ok('노션·백업·계정 관리 코드가 이 표를 안 읽음', src.every(f => !/staff_private/.test(readFileSync(new URL(f, API), 'utf8'))));

/* 열쇠가 바뀜·잃어버림 */
const SP2 = makeStaffPrivate({ db: pool, key: KEY2, log: spy }); setStaffPrivate(SP2);
ok('열쇠가 바뀌면 알아채고 보기·저장을 멈춤', await SP2.check() === 'changed' && (await call(BOSS, 'list')).j.key === 'changed' && (await call(BOSS, 'reveal', { user_id: TA, field: 'rrn' })).s === 503 && (await call(BOSS, 'save', { user_id: TA, rrn: RRN })).s === 503);
setStaffPrivate(SP); ok('예전 열쇠로 되돌리면 다시 보임', (await call(BOSS, 'reveal', { user_id: TA, field: 'rrn' })).j.value === RRN);
await call(BOSS, 'erase', { user_id: TA }); await call(BOSS, 'erase', { user_id: TA2 });
ok('모두 지우기: 줄이 사라지고 기록은 남음', !(await q('select 1 from ops.staff_private')).length && (await q('select count(*)::int n from ops.staff_private_log'))[0].n > before);
setStaffPrivate(SP2); ok('다 지운 뒤에는 새 열쇠로 다시 시작', (await call(BOSS, 'save', { user_id: TA, bank: '우체국', account: '012345-01-234567' })).s === 200 && await SP2.check() === 'ok');
await q('delete from auth.users where id = $1', [TA]); ok('계정을 지우면 같이 지워짐', !(await q('select 1 from ops.staff_private')).length);
ok('서버 로그·오류 응답에 값과 열쇠가 없음', ![...logs, ...texts].some(t => [RRN, '1234567', ACC, KEY, KEY2].some(x => t.includes(x))));
ok('모양이 틀린 열쇠는 안 씀', makeBox('abc') === null && makeBox('${{secret(64)}}') === null);
console.log(`${n - bad}/${n}`); server.close(); await pool.end(); process.exit(bad ? 1 : 0);
