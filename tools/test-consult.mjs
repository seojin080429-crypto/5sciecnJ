/* 상담일지·인적사항 화면 시험: 진짜 index.html(jsdom) + 로컬 시험 DB(권한 규칙 그대로). 운영 DB에 돌리지 마세요. 값은 모두 지어낸 것.
   JSDOM_DIR=/어딘가/node_modules DATABASE_URL=postgres://postgres@127.0.0.1:5499/stafftest node tools/test-consult.mjs [찍을 폴더] */
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { JSDOM, VirtualConsole } = createRequire(path.join(process.env.JSDOM_DIR || '.', 'x.js'))('jsdom');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SHOT = process.argv[2], pg = createRequire(new URL('../railway/api/server.mjs', import.meta.url))('pg');
{ const u = new URL(process.env.DATABASE_URL || 'x://x'); if (!['127.0.0.1', 'localhost'].includes(u.hostname) || u.pathname !== '/stafftest' || u.search) throw new Error('내 컴퓨터의 시험 DB(stafftest)에서만 돌려요'); }
pg.types.setTypeParser(1082, v => v); pg.types.setTypeParser(1184, v => new Date(v).toISOString());
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 }), q = async (s, a) => (await pool.query(s, a)).rows;
const BOSS = '00000000-0000-4000-8000-000000000001', TA = '00000000-0000-4000-8000-000000000012';
let n = 0, bad = 0; const errs = [], ok = (t, b) => { n++; if (!b) bad++; console.log((b ? 'PASS ' : 'FAIL ') + t); }, sleep = ms => new Promise(r => setTimeout(r, ms));
await q('delete from auth.users where id = any($1)', [[BOSS, TA]]);
for (const [id, name, role] of [[BOSS, '시험관리자', 'admin'], [TA, '시험조교', 'ta']]) { await q('insert into auth.users(id, raw_user_meta_data) values ($1, $2)', [id, { name }]); await q('update public.profiles set active = true, role = $2, name = $3 where id = $1', [id, role, name]); }
await q(`delete from public.students where name like '시험%'`);
const cid = (await q('select id from public.classes order by id limit 1'))[0].id;
const sid = (await q(`insert into public.students(name, school, grade) values ('시험학생', '가나고', '고2') returning id`))[0].id;
await q(`insert into public.students(name) values ('시험반없음')`);
await q('insert into public.enrollments(class_id, student_id) values ($1, $2)', [cid, sid]);
/* supabase-js 흉내: 로그인한 사람 권한(RLS)으로 SQL 을 돌려요 */
const id = s => '"' + String(s).replace(/"/g, '') + '"';
async function as(me, sql, args) { const c = await pool.connect(); try { await c.query('begin'); await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify({ sub: me, role: 'authenticated' }), me]); await c.query('set local role authenticated'); const r = await c.query(sql, args); await c.query('commit'); return { data: r.rows, error: null, count: r.rowCount }; } catch (e) { await c.query('rollback'); return { data: null, error: { message: e.message, code: e.code } }; } finally { c.release(); } }
function from(me, t) {
  const S = { op: 'select', w: [], a: [], o: [], one: 0, cols: '*' }; const arg = v => (S.a.push(v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v), '$' + S.a.length);
  const p = { select(c) { if (S.op === 'select' && c && /^[\w, ]+$/.test(c)) S.cols = c; else if (c && /\(/.test(c)) S.cols = '*'; return p; }, insert(r) { S.op = 'insert'; S.r = [r].flat(); return p; }, upsert(r, o) { S.op = 'upsert'; S.r = [r].flat(); S.k = o?.onConflict || 'student_id'; return p; }, update(r) { S.op = 'update'; S.r = [r]; return p; }, delete() { S.op = 'delete'; return p; },
    eq(k, v) { S.w.push([k, '=', v]); return p; }, neq(k, v) { S.w.push([k, '<>', v]); return p; }, gte(k, v) { S.w.push([k, '>=', v]); return p; }, lte(k, v) { S.w.push([k, '<=', v]); return p; }, gt(k, v) { S.w.push([k, '>', v]); return p; }, lt(k, v) { S.w.push([k, '<', v]); return p; }, in(k, v) { S.w.push([k, 'in', v]); return p; }, is(k, v) { S.w.push([k, 'is', v]); return p; }, not() { return p; }, or() { return p; },
    order(k, o) { S.o.push(id(k) + (o?.ascending === false ? ' desc' : '')); return p; }, limit(x) { S.l = x; return p; }, range(a, b) { S.off = a; S.l = b - a + 1; return p; }, single() { S.one = 1; return p; }, maybeSingle() { S.one = 2; return p; },
    async run() { let sql; const T = 'public.' + id(t), vals = r => Object.keys(r).map(k => arg(r[k])).join(','), set = () => Object.keys(S.r[0]).map(k => `${id(k)}=${arg(S.r[0][k])}`).join(',');
      if (S.op === 'insert' || S.op === 'upsert') { const K = Object.keys(S.r[0]); sql = `insert into ${T}(${K.map(id)}) values ${S.r.map(r => `(${vals(r)})`)}` + (S.op === 'upsert' ? ` on conflict (${S.k}) do update set ${K.map(k => `${id(k)}=excluded.${id(k)}`)}` : '') + ' returning *'; }
      else { const head = S.op === 'select' ? `select ${S.cols} from ${T}` : S.op === 'update' ? `update ${T} set ${set()}` : `delete from ${T}`; const w = S.w.map(([k, o, v]) => o === 'in' ? `${id(k)}::text = any(${arg(v.map(String))})` : o === 'is' ? `${id(k)} is not distinct from ${arg(v)}` : `${id(k)} ${o} ${arg(v)}`); sql = head + (w.length ? ' where ' + w.join(' and ') : '') + (S.op === 'select' ? (S.o.length ? ' order by ' + S.o : '') + (S.l ? ` limit ${S.l} offset ${S.off || 0}` : '') : ' returning *'); }
      const r = await as(me, sql, S.a); if (r.error && S.op !== 'select') console.log('   (DB)', t, S.op, r.error.message); if (S.one && !r.error) { if (!r.data.length && S.one === 1) return { data: null, error: { message: '줄이 없어요' } }; r.data = r.data[0] || null; } return r; },
    then(a, b) { return p.run().then(a, b); } }; return p; }
const rpc = (me, f, a = {}) => { const K = Object.keys(a), run = async () => { const r = await as(me, `select * from public.${id(f)}(${K.map((k, i) => `${id(k)} => $${i + 1}`)})`, K.map(k => a[k])); if (!r.error && r.data.length === 1 && Object.keys(r.data[0]).length === 1 && f in r.data[0]) r.data = r.data[0][f]; return r; }; const p = { then: (x, y) => run().then(x, y), single: () => p, maybeSingle: () => p, range: () => p, order: () => p, limit: () => p }; return p; };
async function open(me, hash) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script src="https:[^>]*><\/script>/g, '').replace(/<link rel="(stylesheet|preconnect)" href="https:[^>]*>/g, '');
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push(e.detail?.stack || e.message); });
  const s = { user: { id: me }, access_token: 'x' };
  const w = new JSDOM(html, { url: 'https://example.test/' + hash, runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) });
    Object.defineProperty(w.navigator, 'userAgent', { value: 'iPhone Mobile' }); w.addEventListener('unhandledrejection', e => errs.push(String(e.reason?.stack || e.reason)));
    /* jsdom 은 form.이름 을 몰라서 브라우저처럼 채워 줘요(target·method·name 도 칸이 먼저) */
    for (const k of new Set([...html.matchAll(/name="([a-z_]+)"|f\.([a-z_]+)\.(?:value|checked|addEventListener|closest|focus)/g)].map(m => m[1] || m[2]).concat('target', 'method'))) { if (['elements', 'length'].includes(k)) continue; const P = w.HTMLFormElement.prototype, old = Object.getOwnPropertyDescriptor(P, k);
      Object.defineProperty(P, k, { configurable: true, get() { const e = [...this.querySelectorAll(`[name="${k}"]`)]; if (!e.length) return old?.get?.call(this); return e[0].type === 'radio' ? { get value() { return e.find(x => x.checked)?.value || ''; } } : e[0]; }, set(v) { old?.set?.call(this, v); } }); }
    w.supabase = { createClient: () => ({ from: t => from(me, t), rpc: (f, a) => rpc(me, f, a), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange: f => { setTimeout(() => f('SIGNED_IN', s), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}), startAutoRefresh() {}, stopAutoRefresh() {} } }) };
  } }).window;
  await sleep(2500); w.document.querySelectorAll('.modal-veil').forEach(x => x.remove());
  const d = w.document, $ = x => d.querySelector(x), $$ = x => [...d.querySelectorAll(x)], tx = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  return { w, d, $, $$, tx, go: async h => { w.location.hash = h; await sleep(2000); }, click: async (e, ms = 500) => { e.click(); await sleep(ms); }, type: (e, v) => { e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); e.dispatchEvent(new w.Event('change', { bubbles: true })); }, submit: async f => { f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(700); },
    shot: name => { if (!SHOT) return; d.querySelectorAll('input,textarea').forEach(i => { if (i.type === 'radio' || i.type === 'checkbox') i.toggleAttribute('checked', i.checked); else if (i.tagName === 'TEXTAREA') i.textContent = i.value; else i.setAttribute('value', i.value); }); fs.writeFileSync(path.join(SHOT, name + '.html'), '<!doctype html>' + d.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); } };
}
const day = k => { const t = new Date(Date.now() + 9 * 3600e3 + k * 864e5); return t.toISOString().slice(0, 10); };
const last = async () => (await q('select * from public.student_consultations where student_id = $1 order by created_at desc limit 1', [sid]))[0];
let s = await open(BOSS, '#consults');
if (!s.$('#cs-add')) { console.log('화면:', s.tx(s.$('#main')).slice(0, 300)); }
ok('상담일지 화면이 열림', !!s.$('#cs-add') && !!s.$('#cs-t'));
await s.click(s.$('#cs-add')); let f = s.$('.cs-modal');
await s.submit(f); ok('학생을 안 고르면 막음', /학생을 골라/.test(s.tx(f.querySelector('[data-m]'))));
s.type(f.q, '시험반없음'); await s.click(f.querySelector('[data-sid]')); f.content.value = '내용'; await s.submit(f); ok('반 없는 학생은 안내', /수강 반이 있는 학생만/.test(s.tx(f.querySelector('[data-m]'))));
s.type(f.q, 'ㅅㅎㅎㅅ'); await s.click(f.querySelector('[data-sid]')); ok('초성으로 학생 찾기, 반이 저절로 채워짐', /시험학생/.test(s.tx(f.querySelector('[data-found]'))) && f.querySelector('[name=cls]').value === cid);
await s.click(f.querySelector('[data-topic="첫 수업 상담"]')); ok('주제 첫 수업 상담', f.topic.value === '첫 수업 상담');
f.content.value = '중학교 과학 복습이 필요. <b>굵게</b>'; s.$('.modal-veil').dispatchEvent(new s.w.MouseEvent('click', { bubbles: true })); s.d.dispatchEvent(new s.w.KeyboardEvent('keydown', { key: 'Escape' })); await sleep(100);
ok('적던 중에 창 밖·Esc 를 눌러도 안 닫힘', !!s.$('.cs-modal') && /닫지 않았어요/.test(s.tx(f.querySelector('[data-m]'))));
f.querySelector('[name=target][value=student]').checked = true; f.querySelector('[name=method][value=meet]').checked = true; f.follow_up.value = '클리닉 넣기'; s.shot('consult'); await s.submit(f);
let r = await last(); ok('저장: 대상·방법·주제·후속·상담한 사람', !s.$('.cs-modal') && r?.target === 'student' && r.method === 'meet' && r.topic === '첫 수업 상담' && r.follow_up === '클리닉 넣기' && r.follow_on === null && r.counselor === '시험관리자' && r.day === day(0));
ok('목록에 보이고 글자 그대로', /중학교 과학/.test(s.tx(s.$('#cs-list'))) && !s.$('#cs-list .cs-txt b')); ok('날짜 없는 후속도 남음으로 셈', /후속 조치 남음\s*1/.test(s.tx(s.$('#cs-k'))));
await s.click(s.$('#cs-list [data-cs=edit]')); s.d.dispatchEvent(new s.w.KeyboardEvent('keydown', { key: 'Escape' })); ok('안 고쳤으면 Esc 로 닫힘', !s.$('.cs-modal')); await s.click(s.$('#cs-list [data-cs=edit]')); f = s.$('.cs-modal'); f.topic.value = '기타'; s.d.dispatchEvent(new s.w.KeyboardEvent('keydown', { key: 'Escape' })); ok('주제만 바꿔도 Esc 로 안 닫힘', !!s.$('.cs-modal')); f.topic.value = '첫 수업 상담'; f.follow_on.value = day(-1); await s.submit(f); r = await last(); ok('고치기: 후속 날짜', r.follow_on === day(-1) && /날짜 지남 1/.test(s.tx(s.$('#cs-k'))) && !s.$('#cs-due').hidden);
s.$('#cs-due-only').click(); await sleep(100); ok('후속 남은 것만 보기', /1건/.test(s.tx(s.$('#cs-n')))); await s.click(s.$('#cs-due [data-done]')); r = await last(); ok('후속 끝냄', r.follow_done && /0건/.test(s.tx(s.$('#cs-n')))); s.$('#cs-due-only').click();
await s.click(s.$('#cs-list [data-cs=del]')); ok('삭제는 먼저 물어봄', /되돌릴 수 없어요/.test(s.tx(s.$('.modal')))); s.$$('.modal-veil').forEach(x => x.remove());
await s.go('#students'); const row = s.$(`#sb tr[data-id="${sid}"]`); ok('학생 명부에 보임', !!row); await s.click(row.querySelector('[data-a=edit]')); f = s.$('#sf');
const V = { megastudy_id: 'test123', birthday: '2010-03-02', gender: '여', track: '이과', electives: '화학', goal: '약대', other_academy: '수학(월)', siblings: '없음', referral: '친구', parent2_name: '시험부', parent2_relation: '아버지', parent2_phone: '010-1111-2222', health: '견과류', note: '메모', other_ids: 'EBSi t1' };
f.parent_name.value = '시험모'; f.parent_relation.value = '어머니'; s.type(f.phone, '01011112222'); s.type(f.parent_phone, '01033334444'); for (const [k, v] of Object.entries(V)) f.querySelector(`[name=si_${k}]`).value = v;
f.querySelector('[name=si_parent2_phone]').value = '02-123'; await s.submit(f); ok('두 번째 보호자 번호가 틀리면 막음', /확인해 주세요/.test(s.tx(s.$('#sf-msg')))); f.querySelector('[name=si_parent2_phone]').value = V.parent2_phone; await s.submit(f); await sleep(1500);
const I = (await q('select * from public.student_info where student_id = $1', [sid]))[0], C = (await q('select * from public.student_contacts where student_id = $1', [sid]))[0];
ok('인적사항 15칸 모두 저장', I && Object.entries(V).every(([k, v]) => I[k] === (k === 'parent2_phone' ? '01011112222' : v))); ok('연락처·보호자 저장', C?.phone === '01011112222' && C.parent_phone === '01033334444' && C.parent_name === '시험모' && C.parent_relation === '어머니');
ok('화면 오류 없음', !errs.length); if (errs.length) console.log(errs.slice(0, 3));
/* 권한 */
const no = async (sql, a) => { const r = await as(TA, sql, a); return !!r.error || !r.data.length; };
ok('조교는 상담·인적사항·연락처를 못 읽음', await no('select * from public.student_consultations') && await no('select * from public.student_info') && await no('select * from public.student_contacts'));
ok('조교는 못 씀', await no(`insert into public.student_consultations(class_id, student_id, day, content) values ($1, $2, current_date, 'x') returning id`, [cid, sid]) && await no(`update public.student_info set note = 'x' returning student_id`));
s = await open(TA, '#consults'); ok('조교 화면: 메뉴에 없고 주소로도 막힘', !s.$('.rail a[href="#consults"]') && !s.$('#cs-add'));
await q(`delete from public.students where name like '시험%'`); console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
