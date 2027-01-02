/* 조교 공지사항 발송 화면 시험: 진짜 index.html(jsdom) + 진짜 권한 SQL(로컬 PostgreSQL, 001~ 전부 적용한 빈 DB) + 진짜 발송 서버(가짜 솔라피).
   사람·번호는 모두 가짜고 실제로 보내지 않아요. 운영 DB에 돌리지 마세요.
   NODE_MODULES=/pg와 jsdom이 있는/node_modules PGTEST=postgres://postgres@127.0.0.1:5499/<빈DB> node tools/test-class-send.mjs */
import { createRequire } from 'node:module'; import { createServer } from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const req = createRequire(path.join(process.env.NODE_MODULES || '.', 'x.js')), { JSDOM, VirtualConsole } = req('jsdom'), pg = req('pg');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PG = process.env.PGTEST;
if (!/127\.0\.0\.1|localhost/.test(PG || '')) throw new Error('PGTEST 는 로컬 DB만');
const db = new pg.Pool({ connectionString: PG, max: 6 }), id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const U = { admin: id(1), ta: id(2), none: id(3) }, S = { a: id(11), b: id(12), n: id(13), f: id(14) }, TEL = { a: '01000000101', as: '01000000102', b: '01000000103', f: '01000000104' };
await db.query(`delete from public.message_log; delete from public.students where id::text like '00000000-0000-4000-8000%'; delete from public.classes where id in ('tc1','tc2'); delete from auth.users where id::text like '00000000-0000-4000-8000%'`);
for (const [k, u] of Object.entries(U)) await db.query(`insert into auth.users (id, email, encrypted_password) values ($1, $2, 'x')`, [u, k + '@example.test']);
await db.query(`insert into public.profiles (id, name, role, active) select id, '시험 ' || split_part(email, '@', 1), 'ta', true from auth.users where id::text like '00000000-0000-4000-8000%' on conflict (id) do update set role = 'ta', active = true, name = excluded.name`);
await db.query(`update public.profiles set role = 'admin' where id = $1`, [U.admin]);
await db.query(`insert into public.branches (id, name) values ('tbr', '러셀 시험') on conflict do nothing`); await db.query(`insert into public.classes (id, branch_id, name, subject) values ('tc1', 'tbr', '담당반', '통합과학'), ('tc2', 'tbr', '남의반', '통합과학')`);
await db.query(`insert into public.class_staff (user_id, class_id) values ($1, 'tc1')`, [U.ta]);
for (const [s, name, c, p, pp] of [[S.a, '가학생', 'tc1', TEL.as, TEL.a], [S.b, '나학생', 'tc1', null, TEL.b], [S.n, '다학생', 'tc1', null, null], [S.f, '남학생', 'tc2', null, TEL.f]]) {
  await db.query('insert into public.students (id, name) values ($1, $2)', [s, name]); await db.query('insert into public.enrollments (student_id, class_id) values ($1, $2)', [s, c]);
  if (p || pp) await db.query('insert into public.student_contacts (student_id, phone, parent_phone) values ($1, $2, $3)', [s, p, pp]); }
const test1 = (await db.query(`insert into public.tests (title, subject, answers) values ('시험 1회', '통합과학', '["1","2"]') returning id`)).rows[0].id;
const round = (await db.query(`insert into public.rounds (class_id, test_id, round_no, held_on) values ('tc1', $1, 1, current_date) returning id`, [test1])).rows[0].id;
await db.query(`insert into public.results (round_id, student_id, answers, correct, score) values ($1, $2, '["1","2"]', 2, 100)`, [round, S.a]);

/* 가짜 솔라피 + 로그인 */
let sent = []; const NOTICE = { templateId: 'KA_N', name: '공지사항', content: '[#{지점}] [#{수업명}] 공지사항\n#{학생명} 학생\n■ 제목: #{제목}\n■ 공지 내용\n#{공지내용}', variables: ['지점', '수업명', '학생명', '제목', '공지내용'].map(n => ({ name: `#{${n}}` })) };
const fake = createServer(async (q, res) => { let b = ''; for await (const c of q) b += c; const out = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, uid = U[(q.headers.authorization || '').slice(7)];
  if (q.url === '/auth/v1/user') return uid ? out(200, { id: uid }) : out(401, {});
  if (q.url.startsWith('/rest/v1/profiles')) return out(200, (await db.query('select role, active, name from public.profiles where id = $1', [uid])).rows);
  if (q.url === '/rest/v1/rpc/must_change_initial_password') return out(200, !!(await db.query('select public.ops_needs_new_password(u) v from auth.users u where id = $1', [uid])).rows[0]?.v);
  if (q.url === '/messages/v4/send-many/detail') { const l = JSON.parse(b).messages; sent.push(...l); return out(200, { groupInfo: { _id: 'G4VUITEST' + sent.length }, messageList: l.map((m, i) => ({ messageId: `U${sent.length}_${i}`, statusCode: '2000', statusMessage: '정상 접수', customFields: m.customFields })) }); }
  if (q.url.startsWith('/messages/v4/list')) return out(200, { messageList: (await db.query('select provider_id, student_id, target, phone from public.message_log')).rows.map(r => ({ messageId: r.provider_id, to: r.phone, statusCode: '4000', customFields: { ref: `${r.student_id}|${r.target === '학부모' ? 'parent' : 'student'}` } })) });
  if (q.url === '/senderid/v1/numbers/active') return out(200, [{ phoneNumber: '021234567' }]); if (q.url.startsWith('/kakao/v2/templates/sendable')) return out(200, [NOTICE]); out(404, {}); });
await new Promise(r => fake.listen(0, r)); const f = `http://127.0.0.1:${fake.address().port}`;
Object.assign(process.env, { SOLAPI_API_KEY: 'K', SOLAPI_API_SECRET: 'S', SOLAPI_PFID: 'PF', SOLAPI_SENDER: '021234567', SUPABASE_URL: f, SUPABASE_ANON_KEY: 'a', SOLAPI_BASE: f, DATABASE_URL: PG });
const { server } = await import(pathToFileURL(path.join(ROOT, 'sms-server/server.mjs'))); await new Promise(r => server.listen(0, r)); const SMS = `http://127.0.0.1:${server.address().port}`;

/* supabase-js 흉내: 로그인한 사람 권한(RLS)으로 진짜 SQL 실행 */
const REL = { enrollments: { students: ['students', 'student_id', 'id', 0] }, rounds: { tests: ['tests', 'test_id', 'id', 0] }, students: { enrollments: ['enrollments', 'id', 'student_id', 1] } };
async function asUser(uid, fn) { const c = await db.connect(); try { await c.query('begin'); await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid })]); await c.query('set local role authenticated'); const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); return { data: null, error: { message: e.message, code: e.code } }; } finally { c.release(); } }
const seen = []; // 화면이 받은 모든 데이터
async function run(uid, c) { return asUser(uid, async q => {
  if (c.rpc) { const ks = Object.keys(c.args || {}); return { data: (await q.query(`select to_json(public.${c.rpc}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')})) x`, Object.values(c.args || {}))).rows.map(r => r.x)[0], error: null }; }
  const P = [], v = x => (P.push(x && typeof x === 'object' && !Array.isArray(x) ? JSON.stringify(x) : x), '$' + P.length), get = k => c.ops.filter(o => o[0] === k), T = `public.${c.name}`;
  const where = () => { const w = c.ops.map(([k, a, b]) => k === 'eq' ? `${a}::text = ${v(String(b))}::text` : k === 'in' ? `${a}::text = any(${v(b.map(String))}::text[])` : k === 'gte' ? `${a} >= ${v(b)}` : k === 'lte' ? `${a} <= ${v(b)}` : k === 'lt' ? `${a} < ${v(b)}` : k === 'ilike' ? `${a} ilike ${v(b)}` : '').filter(Boolean); return w.length ? ' where ' + w.join(' and ') : ''; };
  const w = get('insert')[0] || get('upsert')[0], up = get('update')[0]; let rows;
  if (w) { const l = [].concat(w[1]), ks = Object.keys(l[0]), o = w[2] || {}, conf = w[0] === 'upsert' ? ` on conflict (${o.onConflict || 'id'}) do ${o.ignoreDuplicates ? 'nothing' : 'update set ' + ks.map(k => `${k} = excluded.${k}`).join(', ')}` : '';
    rows = (await q.query(`insert into ${T} (${ks.join(', ')}) values ${l.map(r => `(${ks.map(k => v(r[k])).join(', ')})`).join(', ')}${conf}${get('select').length ? ' returning *' : ''}`, P)).rows; }
  else if (up) { const set = Object.entries(up[1]).map(([k, x]) => `${k} = ${v(x)}`).join(', '); rows = (await q.query(`update ${T} set ${set}${where()}`, P)).rows; }
  else { rows = (await q.query(`select to_jsonb(t) j from ${T} t${where()} limit 1000`, P)).rows.map(r => r.j);
    for (const [rel, [t, a, b, many]] of Object.entries(REL[c.name] || {})) if (String(get('select')[0]?.[1]).includes(rel + '(')) for (const r of rows) { const x = (await q.query(`select to_jsonb(t) j from public.${t} t where ${b} = $1`, [r[a]])).rows.map(z => z.j); r[rel] = many ? x : x[0] || null; } }
  if (get('single').length || get('maybeSingle').length) return { data: rows[0] || null, error: null }; return { data: rows, error: null, count: rows.length }; }); }

let n = 0, bad = 0; const errs = [], ok = (t, b) => { n++; if (!b) bad++; console.log((b ? 'PASS ' : 'FAIL ') + t); }, sleep = ms => new Promise(r => setTimeout(r, ms));
async function open(who, hash) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script src="https:[^>]*><\/script>/g, '').replace(/<link rel="(stylesheet|preconnect)" href="https:[^>]*>/g, ''), calls = [];
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push(e.detail?.stack || e.message); });
  const w = new JSDOM(html, { url: 'https://example.test/' + hash, runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
    Object.defineProperty(w.navigator, 'userAgent', { value: 'iPhone Mobile' }); w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.AbortSignal.timeout = () => undefined;
    w.fetch = async (u, o = {}) => { if (!/sms-production/.test(u)) return { ok: false, status: 404, json: async () => ({}) }; const p = new URL(u).pathname + new URL(u).search; calls.push([o.method || 'GET', p, o.body]); const r = await fetch(SMS + p, { method: o.method, headers: { ...o.headers }, body: o.body }), t = await r.text(); if (who !== 'admin') seen.push(t); return { ok: r.ok, status: r.status, json: async () => JSON.parse(t) }; };
    w.addEventListener('unhandledrejection', e => errs.push(String(e.reason?.stack || e.reason)));
    const q = rpc => (name, args) => { const c = rpc ? { rpc: name, args, ops: [] } : { name, ops: [] }; const p = new Proxy(function () {}, { get(_, k) { if (k === 'then') return (a, b) => run(U[who], c).then(r => { calls.push(['db', name, c.ops.map(o => o[0]).join(','), r.error?.message]); if (who !== 'admin') seen.push(JSON.stringify(r.data ?? '')); return r; }).then(a, b); if (typeof k === 'symbol') return; return (...a) => { c.ops.push([k, ...a]); return p; }; } }); return p; };
    const s = { user: { id: U[who] }, access_token: who };
    w.supabase = { createClient: () => ({ from: q(false), rpc: q(true), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, auth: { getSession: async () => ({ data: { session: s } }), refreshSession: async () => ({ data: { session: s } }), onAuthStateChange: f => { setTimeout(() => f('SIGNED_IN', s), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}), startAutoRefresh() {}, stopAutoRefresh() {} } }) };
  } }).window;
  await sleep(2200); const d = w.document, $ = x => d.querySelector(x), $$ = x => [...d.querySelectorAll(x)], tx = x => $(x)?.textContent || '';
  $$('.tour, .modal-veil').forEach(x => x.remove());
  return { w, d, $, $$, tx, calls, click: async (x, ms = 500) => { (typeof x === 'string' ? $(x) : x).click(); await sleep(ms); }, type: async (x, val) => { $(x).value = val; $(x).dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(80); }, yes: async () => { $('.modal-veil form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(1200); } };
}
const pickAll = async (s, cls) => { await s.click('#pkbtn'); s.$('#pk-cls').value = cls; s.$('#pk-cls').dispatchEvent(new s.w.Event('change')); await sleep(400); await s.click('#pk-ok', 1500); };

/* ---- 조교 ---- */
let s = await open('ta', '#sms');
ok('조교: 메뉴에 공지사항 발송', s.$$('.rail a[href="#sms"]').length === 1); ok('조교: 화면이 열림', !!s.$('#nsend'));
ok('조교: 학원 정보·복사·코멘트 칸 없음', !s.$('#cf') && !s.$('#ncopy') && !s.$('.nt-one'));
ok('조교: 상담일지·기록 내보내기는 보이고 관리자 메뉴는 없음 (114)', !!s.$('.rail a[href="#consults"]') && !!s.$('.rail a[href="#export"]') && !s.$('.rail a[href="#admin"]'));
await s.click('#pkbtn'); const opts = s.$$('#pk-cls option').map(o => o.value).filter(Boolean); ok('조교: 고를 수 있는 반은 담당 반뿐', opts.join() === 'tc1');
await s.type('#pk-q', '학생'); await sleep(600); ok('조교: 이름 찾기에도 담당 반 학생만', s.$$('.pk-hit').length === 3 && !/남학생/.test(s.tx('#pk-found'))); await s.click('.modal [data-x]');
await s.click('[data-t=notice]', 800); await pickAll(s, 'tc1');
ok('조교: 학생 3명, 번호 없음 1명', s.$$('.nrow').length === 3 && /번호 없음 1건/.test(s.tx('#nsum')));
ok('조교: 줄에 번호 대신 있음/없음', /번호 있음/.test(s.tx('.nrow')) && s.$$('.nrow').every(r => !/\d{3}-?\d{4}/.test(r.textContent)) && !s.$('.nrow a[href^="sms:"]') && !s.$('.nrow [data-a=copy]'));
await s.type('[data-k=subject]', '준비물'); await s.type('[data-k=text]', '{이름}은 계산기 챙기기'); ok('조교: 보낼 수 있음(2건, 알림톡)', /2건 한 번에 보내기/.test(s.tx('#nsend')) && !s.$('#nsend').disabled && s.$('#nchan [value=ata]').checked);
await s.click('#npv', 700); ok('조교: 미리보기에 번호 없음', /번호 있음/.test(s.tx('#pp-top')) && !/\d{3}-\d{4}/.test(s.tx('.pp'))); await s.click('.pp [data-x]');
await s.click('#nsend'); ok('조교: 보내기 전에 한 번 물어봄', /2건을 알림톡으로 보낼까요/.test(s.tx('.modal h3')) && sent.length === 0); await s.yes();
ok('조교: 두 학부모에게만 감', sent.map(m => m.to).sort().join() === [TEL.a, TEL.b].join()); const post = s.calls.filter(c => c[1] === '/class/send'); ok('조교: 앱이 보낸 요청에 번호 없음', post.length === 1 && !/010\d{8}/.test(post[0][2]) && !s.calls.some(c => c[1] === '/send'));
let log = (await db.query('select * from public.message_log')).rows; ok('조교: 발송 기록에 보낸 사람·본문', log.length === 2 && log.every(l => l.sent_by === U.ta && l.template === '공지사항') && log.some(l => /가학생은 계산기 챙기기/.test(l.body)) && log.every(l => /시험 러셀\] \[담당반\] 공지사항/.test(l.body)));
ok('조교: 줄에 접수됨', s.$$('.nrow .sent').filter(x => /접수됨/.test(x.textContent)).length === 2); await s.click('#nchk', 900); ok('조교: 결과 확인하면 도착', s.$$('.nrow .sent').filter(x => /도착/.test(x.textContent)).length === 2 && (await db.query(`select count(*)::int n from public.message_log where status = 'delivered'`)).rows[0].n === 2);
sent = []; await s.click('#nchan [value=sms]'); s.$('#ntgt [value=student]').checked = true; s.$('#ntgt [value=student]').dispatchEvent(new s.w.Event('change', { bubbles: true })); await sleep(200); s.$('#nchan [value=sms]').dispatchEvent(new s.w.Event('change', { bubbles: true })); await sleep(200);
await s.click('#nsend'); await s.yes(); ok('조교: 문자만·학생에게', sent.length === 1 && sent[0].to === TEL.as && /공지 내용/.test(sent[0].text) && !!sent[0].subject);
sent = []; await s.click('[data-t=combo]', 1800); s.$('#ntgt [value=parent]').checked = true; s.$('#ntgt [value=parent]').dispatchEvent(new s.w.Event('change', { bubbles: true })); await sleep(300); await s.click('#nsend'); await s.yes(); await sleep(500);
const wk = (await db.query(`select count(*)::int n, count(sent_at)::int m from public.weekly_reports where class_id = 'tc1'`)).rows[0]; ok('조교: 수업 종합 리포트(문자) 링크까지, 보낸 시각 저장', sent.length === 2 && sent.every(m => /\?w=[0-9a-f-]{36}/.test(m.text)) && wk.n === 3 && wk.m === 2);
{ const m = s.$('input[name=nlink][value=month]'); m.checked = true; m.dispatchEvent(new s.w.Event('change', { bubbles: true })); await sleep(400); } ok('조교: 월간 링크를 골라도 선생님 한마디 단추는 없음', s.$$('.nrow').length === 3 && !s.$('[data-a=cmt]') && !s.$('#tpls [data-t=monthly]'));
s.w.location.hash = '#sms/' + round; await sleep(2200); ok('조교: 시험 결과 보내기로 바로 열림', s.$('[data-t=combo]').classList.contains('on') && s.$('[data-k=cround]').value === round && s.$$('.nrow').length === 3);
s.w.location.hash = '#grades/r/' + round; await sleep(1500); ok('조교: 회차 화면에 시험 결과 보내기, 회차 삭제는 없음', !!s.$(`a[href="#sms/${round}"]`) && !s.$('#rdel'));
ok('조교: 화면이 받은 데이터 어디에도 번호 없음', seen.length > 40 && !seen.some(t => /0100000010\d/.test(t))); ok('조교: DB에 발송 기록·연락처를 직접 묻지 않음', !s.calls.some(c => c[0] === 'db' && /message_log|student_contacts/.test(c[1])));
s.w.close();
s = await open('none', '#sms'); ok('담당 반 없는 조교: 안내만', /담당 반이 없어요/.test(s.tx('#main')) && !s.$('#nsend')); s.w.close();

/* ---- 관리자: 전과 같음 ---- */
sent = []; await db.query('delete from public.message_log'); s = await open('admin', '#sms');
ok('관리자: 학원 정보·복사 그대로', !!s.$('#cf') && !!s.$('#ncopy')); await s.click('#pkbtn'); ok('관리자: 모든 반', ['tc1', 'tc2'].every(c => s.$$('#pk-cls option').some(o => o.value === c))); await s.click('.modal [data-x]');
await s.click('[data-t=notice]', 800); await pickAll(s, 'tc2'); ok('관리자: 번호가 보임', /010-0000-0104/.test(s.tx('.nrow')) && !!s.$('.nrow [data-a=copy]') && !!s.$('.nrow a[href^="sms:"]'));
await s.type('[data-k=subject]', '일정'); await s.type('[data-k=text]', '휴강'); await s.click('#nsend'); await s.yes(); log = (await db.query('select * from public.message_log')).rows;
ok('관리자: 예전 길(/send)로 보내고 앱이 기록', sent.length === 1 && sent[0].to === TEL.f && s.calls.some(c => c[1] === '/send') && !s.calls.some(c => /^\/class/.test(c[1])) && log.length === 1 && log[0].sent_by === U.admin && log[0].status === 'accepted' && /휴강/.test(log[0].body));
await s.click('#nchk', 900); ok('관리자: 결과 확인', (await db.query('select status from public.message_log')).rows[0].status === 'delivered'); s.w.close();
ok('화면 오류 없음', !errs.length); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
console.log(`${n - bad}/${n} 통과`); process.exit(bad ? 1 : 0);
