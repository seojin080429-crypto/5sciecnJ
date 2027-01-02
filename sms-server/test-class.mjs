// 조교 공지사항 발송 시험: 진짜 권한 SQL(빈 로컬 PostgreSQL) + 가짜 솔라피·가짜 로그인. 사람·번호는 모두 가짜고 실제로 보내지 않아요.
//   PGTEST=postgres://postgres@127.0.0.1:5499 node test-class.mjs      (운영 DB에 돌리지 마세요)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';

const PG = process.env.PGTEST; if (!PG || !/127\.0\.0\.1|localhost/.test(PG)) throw new Error('PGTEST 에 빈 로컬 DB 주소를 넣어 주세요');
const DB = 'classsend', id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const U = { admin: id(1), ta: id(2), other: id(3), off: id(4), fresh: id(5), fired: id(6) };
const S = { a: id(11), b: id(12), noPhone: id(13), foreign: id(14), left: id(15), both: id(16) };
const TEL = { aP: '01000000101', aS: '01000000102', bP: '01000000103', fP: '01000000104', cP: '01000000105', cS: '01000000106' };
const mig = n => readFileSync(new URL(`../supabase/migrations/${readdirSync(new URL('../supabase/migrations', import.meta.url)).find(f => f.startsWith(n + '_'))}`, import.meta.url), 'utf8');
const TPL = { templateId: 'KA_NOTICE', name: '공지사항', content: '#{학생명} 학생 공지\n#{공지내용}', variables: [{ name: '#{학생명}' }, { name: '#{공지내용}' }] };
let db, base, srv, boom = '', sent = [];
const fake = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const out = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const uid = U[(req.headers.authorization || '').slice(7)];
  if (req.url === '/auth/v1/user') return uid ? out(200, { id: uid }) : out(401, {});
  if (req.url.startsWith('/rest/v1/profiles')) return out(200, (await db.query('select role, active, name from public.profiles where id = $1', [uid])).rows);
  if (req.url === '/rest/v1/rpc/must_change_initial_password') return out(200, !!(await db.query('select public.ops_needs_new_password(u) v from auth.users u where id = $1', [uid])).rows[0]?.v);
  if (req.url === '/messages/v4/send-many/detail') {
    if (boom) return out(400, { errorCode: 'X', errorMessage: boom });
    const list = JSON.parse(body).messages; sent.push(...list);
    return out(200, { groupInfo: { _id: 'G4VCLASSTEST' }, failedMessageList: [], messageList: list.map((m, i) => ({ messageId: `M${sent.length}_${i}`, to: m.to, statusCode: '2000', statusMessage: `정상 접수 ${m.to}`, customFields: m.customFields })) });
  }
  if (req.url.startsWith('/messages/v4/list')) return out(200, { messageList: (await db.query('select provider_id, phone from public.message_log where group_id is not null')).rows.map((r, i) => ({ messageId: r.provider_id, to: r.phone, type: 'ATA', statusCode: i ? '3059' : '4000', statusMessage: i ? `실패 ${r.phone}` : '', customFields: { ref: 'r' + i } })).concat({ messageId: 'SOMEONE_ELSE', to: TEL.fP, statusCode: '4000', customFields: { ref: 'x' } }) });
  if (req.url === '/senderid/v1/numbers/active') return out(200, [{ phoneNumber: '021234567' }]);
  if (req.url.startsWith('/kakao/v2/templates/sendable')) return out(200, [TPL]);
  out(404, {});
});
before(async () => {
  const root = new pg.Client({ connectionString: PG + '/postgres' }); await root.connect();
  await root.query(`drop database if exists ${DB} with (force)`); await root.query(`create database ${DB}`); await root.end();
  db = new pg.Pool({ connectionString: `${PG}/${DB}` });
  await db.query(`do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role','supabase_auth_admin'] loop if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if; end loop; end $$;
    create schema auth; create schema extensions; create extension pgcrypto with schema extensions; grant usage on schema auth, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, phone text, encrypted_password text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}', updated_at timestamptz, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;`);
  for (const n of ['001', '005', '007', '018', '037']) await db.query(mig(n));
  for (const [k, u] of Object.entries(U)) await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, extensions.crypt($3, extensions.gen_salt('bf', 4)))`, [u, `${k}@example.test`, k === 'fresh' ? '1234' : 'long-password']);
  await db.query(`insert into public.profiles (id, name, role, active) select id, split_part(email, '@', 1), 'ta', true from auth.users on conflict (id) do update set role = 'ta', active = true`);
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [U.admin]); await db.query(`update public.profiles set active = false where id = $1`, [U.off]);
  await db.query(`insert into public.branches (id, name) values ('br', '시험지점') on conflict do nothing; insert into public.classes (id, branch_id, name) values ('c1', 'br', '1반'), ('c2', 'br', '2반')`);
  for (const [u, c] of [[U.ta, 'c1'], [U.off, 'c1'], [U.fresh, 'c1'], [U.other, 'c2']]) await db.query('insert into public.class_staff (user_id, class_id) values ($1, $2)', [u, c]);
  for (const [k, s] of Object.entries(S)) await db.query('insert into public.students (id, name, active) values ($1, $2, $3)', [s, k, k !== 'left']);
  for (const [s, c] of [[S.a, 'c1'], [S.b, 'c1'], [S.noPhone, 'c1'], [S.left, 'c1'], [S.both, 'c1'], [S.both, 'c2'], [S.foreign, 'c2']]) await db.query('insert into public.enrollments (student_id, class_id) values ($1, $2)', [s, c]);
  for (const [s, p, pp] of [[S.a, TEL.aS, TEL.aP], [S.b, null, TEL.bP], [S.left, '01000000109', '01000000109'], [S.both, TEL.cS, TEL.cP], [S.foreign, null, TEL.fP]]) await db.query('insert into public.student_contacts (student_id, phone, parent_phone) values ($1, $2, $3)', [s, p, pp]);
  await new Promise(r => fake.listen(0, r)); const f = `http://127.0.0.1:${fake.address().port}`;
  Object.assign(process.env, { SOLAPI_API_KEY: 'K', SOLAPI_API_SECRET: 'S', SOLAPI_PFID: 'PF', SOLAPI_SENDER: '021234567', SUPABASE_URL: f, SUPABASE_ANON_KEY: 'anon', SOLAPI_BASE: f, DATABASE_URL: `${PG}/${DB}` });
  ({ server: srv } = await import('./server.mjs')); await new Promise(r => srv.listen(0, r)); base = `http://127.0.0.1:${srv.address().port}`;
});
after(() => { srv.close(); fake.close(); setTimeout(() => process.exit(), 200); });
const all = []; // 조교가 받은 모든 응답: 번호가 하나라도 있으면 안 돼요
const call = async (path, token = 'ta', body) => { const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }); const t = await r.text(); if (token !== 'admin') all.push(t); return { s: r.status, j: JSON.parse(t) }; };
const sms = (class_id, who, extra = {}) => ({ class_id, template: '공지사항', channel: 'sms', items: who.map(([student_id, target]) => ({ student_id, target, text: `안내 ${target}`, ...extra })) });
const logs = async () => (await db.query('select * from public.message_log order by phone')).rows;
const reset = async () => { sent = []; await db.query('delete from public.message_log'); };
const refused = async (code, path, token, body, re) => { await reset(); const r = await call(path, token, body); assert.equal(r.s, code, JSON.stringify(r.j)); if (re) assert.match(r.j.error, re); assert.equal(sent.length, 0); assert.equal((await logs()).length, 0); };

test('담당 반: 번호는 서버가 찾아 보내고, 보낸 사람까지 기록', async () => {
  await reset();
  const r = await call('/class/send', 'ta', sms('c1', [[S.a, 'parent'], [S.a, 'student'], [S.b, 'student'], [S.both, 'parent']]));
  assert.equal(r.s, 200); assert.deepEqual(sent.map(m => m.to).sort(), [TEL.aP, TEL.aS, TEL.cP].sort());
  assert.deepEqual(r.j.count, { total: 4, registered: 3, failed: 1 }); assert.match(r.j.results.find(x => x.ref === `${S.b}|student`).statusMessage, /번호가 없어요/);
  const l = await logs(); assert.equal(l.length, 3); assert.ok(l.every(x => x.sent_by === U.ta && x.class_id === 'c1' && x.template === '공지사항' && x.status === 'accepted' && x.channel === '문자' && x.group_id === 'G4VCLASSTEST' && x.provider_id));
  assert.equal(l[0].target, '학부모'); assert.equal(l[0].body, '안내 parent'); assert.equal(r.j.logged, true);
});
test('알림톡: 기록에는 앱이 보낸 글이 아니라 승인 본문', async () => {
  await reset();
  const r = await call('/class/send', 'ta', { class_id: 'c1', template: '공지사항', channel: 'ata', items: [{ student_id: S.a, target: 'parent', templateId: 'KA_NOTICE', text: '거짓 기록', variables: { 학생명: '가', 공지내용: '계산기' } }] });
  assert.equal(r.j.count.registered, 1); assert.equal(sent[0].kakaoOptions.variables['#{공지내용}'], '계산기'); assert.equal((await logs())[0].body, '가 학생 공지\n계산기'); assert.equal((await logs())[0].channel, '알림톡');
});
test('다른 반은 거절', () => refused(403, '/class/send', 'ta', sms('c2', [[S.foreign, 'parent']]), /담당 반/));
test('두 반에 다니는 학생도 담당 아닌 반으로는 거절', () => refused(403, '/class/send', 'ta', sms('c2', [[S.both, 'parent']])));
test('없는 반은 거절', () => refused(403, '/class/send', 'ta', sms('nope', [[S.a, 'parent']])));
test('담당 반에 다른 반 학생을 섞으면 아무에게도 안 보냄', () => refused(403, '/class/send', 'ta', sms('c1', [[S.a, 'parent'], [S.foreign, 'parent']]), /아무에게도/));
test('그만둔 학생은 거절', () => refused(403, '/class/send', 'ta', sms('c1', [[S.left, 'parent']])));
test('직접 만든 요청: 번호를 넣으면 거절', async () => { await refused(400, '/class/send', 'ta', sms('c1', [[S.a, 'parent']], { to: '01099990000' }), /번호/); await refused(400, '/class/send', 'ta', sms('c1', [[S.a, 'parent']], { phone: '01099990000' })); });
test('직접 만든 요청: 관리자 발송·결과·검수 주소는 조교에게 그대로 막힘', async () => {
  await refused(403, '/send', 'ta', { channel: 'sms', messages: [{ to: '01099990000', text: 'x' }] });
  assert.equal((await call('/status?groupId=G4VCLASSTEST')).s, 403); assert.equal((await call('/templates/review')).s, 403); assert.equal((await call('/templates/review', 'ta', {})).s, 403);
});
test('이상한 요청은 거절', async () => {
  const one = sms('c1', [[S.a, 'parent']]);
  await refused(400, '/class/send', 'ta', sms('c1', [[S.a, 'parent'], [S.a, 'parent']]), /두 번/); await refused(400, '/class/send', 'ta', sms('c1', [[S.a.toUpperCase(), 'constructor']])); await refused(400, '/class/send', 'ta', sms('c1', [["' or 1=1", 'parent']]));
  await refused(400, '/class/send', 'ta', { ...one, items: [] }); await refused(400, '/class/send', 'ta', { ...one, items: Array(501).fill(one.items[0]) }); await refused(400, '/class/send', 'ta', { ...one, channel: 'x' }); await refused(400, '/class/send', 'ta', { ...one, class_id: { a: 1 } });
  await refused(400, '/class/send', 'ta', { ...one, items: [{ ...one.items[0], text: ' ' }] });
});
test('꺼진 계정·첫 비밀번호 계정·담당 반 없는 계정·로그인 안 함', async () => {
  const b = sms('c1', [[S.a, 'parent']]);
  await refused(403, '/class/send', 'off', b); await refused(403, '/class/send', 'fresh', b, /새 비밀번호/); await refused(403, '/class/send', 'fired', b); await refused(401, '/class/send', 'nobody', b);
  assert.equal((await call('/templates', 'off')).s, 403); assert.equal((await call('/class/contacts?class_id=c1', 'off')).s, 403);
});
test('담당에서 빠지거나 계정이 꺼지면 바로 막힘', async () => {
  await db.query(`delete from public.class_staff where user_id = $1`, [U.ta]); await refused(403, '/class/send', 'ta', sms('c1', [[S.a, 'parent']]));
  await db.query(`insert into public.class_staff (user_id, class_id) values ($1, 'c1')`, [U.ta]); await db.query(`update public.profiles set active = false where id = $1`, [U.ta]); await refused(403, '/class/send', 'ta', sms('c1', [[S.a, 'parent']]));
  await db.query(`update public.profiles set active = true where id = $1`, [U.ta]);
});
test('번호가 있는지만 알려 줌', async () => {
  const r = await call('/class/contacts?class_id=c1'), by = Object.fromEntries(r.j.contacts.map(x => [x.student_id, x]));
  assert.equal(r.j.contacts.length, 4); assert.deepEqual(by[S.b], { student_id: S.b, student: false, parent: true }); assert.deepEqual(by[S.noPhone], { student_id: S.noPhone, student: false, parent: false });
  assert.equal((await call('/class/contacts?class_id=c2')).s, 403);
});
test('결과: 내가 보낸 것만, 번호 없이. 기록의 상태도 바뀜', async () => {
  await reset(); await call('/class/send', 'ta', sms('c1', [[S.a, 'parent'], [S.a, 'student']], { subject: '결과 시험' }));
  const r = await call('/class/status?groupId=G4VCLASSTEST'); assert.equal(r.s, 200); assert.equal(r.j.messages.length, 2); assert.ok(r.j.messages.every(m => !('to' in m)));
  assert.deepEqual((await logs()).map(x => x.status).sort(), ['delivered', 'failed']); assert.equal((await call('/class/status?groupId=G4VCLASSTEST', 'other')).s, 404); assert.equal((await call('/class/status?groupId=%27')).s, 404);
});
test('솔라피 오류 문구에 번호가 있어도 가림', async () => { await reset(); boom = `수신번호 ${TEL.aP} / 010-0000-0101 오류`; const r = await call('/class/send', 'ta', sms('c1', [[S.a, 'parent']], { subject: '오류 시험' })); boom = ''; assert.equal(r.s, 502); assert.match(r.j.error, /\(번호\)/); assert.ok(!/0000/.test(r.j.error)); assert.equal((await logs()).length, 0); });
test('같은 내용을 잇달아 누르면 한 번만 가고 기록도 한 줄', async () => {
  await reset(); const b = sms('c1', [[S.a, 'parent'], [S.b, 'parent']], { subject: '두 번 누름' });
  await call('/class/send', 'ta', b); const r = await call('/class/send', 'ta', b);
  assert.equal(r.s, 200); assert.ok(r.j.results.every(x => x.ok && x.dup && x.groupId === 'G4VCLASSTEST')); assert.equal(sent.length, 2); assert.equal((await logs()).length, 2);
});
test('관리자 발송은 전과 같음', async () => {
  await reset(); const r = await call('/send', 'admin', { channel: 'sms', messages: [{ ref: 'q', to: '010-9999-0000', text: '안녕' }] });
  assert.equal(r.s, 200); assert.equal(sent[0].to, '01099990000'); assert.equal((await logs()).length, 0); assert.equal((await call('/status?groupId=G4VCLASSTEST', 'admin')).s, 200); assert.equal((await call('/templates', 'admin')).j.templates.length, 1);
});
test('조교가 DB에서 직접: 번호표·발송 기록은 여전히 안 보임', async () => {
  await reset(); await call('/class/send', 'ta', sms('c1', [[S.a, 'parent']])); const c = await db.connect();
  try { await c.query('begin'); await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: U.ta })]); await c.query('set local role authenticated');
    assert.equal((await c.query('select * from public.student_contacts')).rowCount, 0); assert.equal((await c.query('select * from public.message_log')).rowCount, 0); assert.equal((await c.query('select * from public.students')).rowCount, 5); } finally { await c.query('rollback'); c.release(); }
});
test('조교가 받은 응답 어디에도 번호가 없음', () => { assert.ok(all.length > 30); for (const t of all) assert.ok(!/01\d{8,9}|01\d-\d{3,4}-\d{4}/.test(t), t); });
