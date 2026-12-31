/* 조교 정보 화면 시험: 진짜 index.html(jsdom) + 진짜 server.mjs + 로컬 DB(run-staff-private.sh 가 만든 stafftest). 운영 DB에 돌리지 마세요. 값은 모두 지어낸 것.
   JSDOM_DIR=/어딘가/node_modules DATABASE_URL=postgres://postgres@127.0.0.1:5499/stafftest node tools/test-staff-info.mjs [찍을 폴더] */
import { createRequire } from 'node:module'; import { randomBytes } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { JSDOM, VirtualConsole } = createRequire(path.join(process.env.JSDOM_DIR || '.', 'x.js'))('jsdom');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SHOT = process.argv[2], API = new URL('../railway/api/', import.meta.url);
process.env.JWT_SECRET = randomBytes(32).toString('hex');
const pg = createRequire(new URL('server.mjs', API))('pg'), { server, signJwt, setStaffPrivate } = await import(new URL('server.mjs', API)), { makeStaffPrivate } = await import(new URL('staff-private.mjs', API));
{ const u = new URL(process.env.DATABASE_URL || 'x://x'); if (!['127.0.0.1', 'localhost'].includes(u.hostname) || u.pathname !== '/stafftest' || u.search) throw new Error('내 컴퓨터의 시험 DB(stafftest)에서만 돌려요'); }
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 }), q = async (s, a) => (await pool.query(s, a)).rows;
const BOSS = '00000000-0000-4000-8000-000000000001', TA = '00000000-0000-4000-8000-000000000012', TA2 = '00000000-0000-4000-8000-000000000013';
await q('truncate ops.staff_private, ops.staff_private_log, ops.staff_private_key, ops.staff_contracts'); await q('delete from auth.users where id = any($1)', [[TA, TA2]]);
for (const [id, name, active] of [[TA, '<b>가</b>조교', true], [TA2, '나조교', false]]) { await q('insert into auth.users(id, raw_user_meta_data) values ($1, $2)', [id, { name }]); await q('update public.profiles set active = $2 where id = $1', [id, active]); }
const disk = new Map(), files = { put: async (n, b) => { disk.set(n, b); return n; }, get: async id => disk.get(id), trash: async id => { disk.delete(id); } };
const SP = key => setStaffPrivate(makeStaffPrivate({ db: pool, key, files, log: { log() {}, warn() {} } })), KEY = randomBytes(32).toString('hex'); SP(KEY);
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
const errs = [], calls = []; let n = 0, bad = 0; const ok = (t, b) => { n++; if (!b) bad++; console.log((b ? 'PASS ' : 'FAIL ') + t); }, sleep = ms => new Promise(r => setTimeout(r, ms));
async function open(me, role, hash) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script src="https:[^>]*><\/script>/g, '').replace(/<link rel="(stylesheet|preconnect)" href="https:[^>]*>/g, '');
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push(e.detail?.stack || e.message); });
  const s = { user: { id: me }, access_token: signJwt({ sub: me, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600 }) };
  const w = new JSDOM(html, { url: 'https://example.test/' + hash, runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
    Object.defineProperty(w.navigator, 'userAgent', { value: 'iPhone Mobile' }); w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
    w.fetch = async (u, o) => { const i = String(u).indexOf('/staff-private/'); if (i < 0) return { ok: false, json: async () => ({}) }; calls.push(String(u).slice(i)); return fetch(base + String(u).slice(i), { ...o, cache: undefined }); };
    w.addEventListener('unhandledrejection', e => errs.push(String(e.reason?.stack || e.reason)));
    const mk = name => { const c = []; const p = new Proxy(function () {}, { get(_, k) { if (k === 'then') return (a, b) => { const d = name === 'profiles' && c.includes('single') ? { data: { id: me, name: '관리자', role, active: true } } : /must_change|materials_teacher/.test(name) ? { data: false } : { data: [] }; return Promise.resolve({ error: null, count: 0, ...d }).then(a, b); }; if (typeof k === 'symbol') return; return () => { c.push(k); return p; }; } }); return p; };
    w.supabase = { createClient: () => ({ from: mk, rpc: mk, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange: f => { setTimeout(() => f('SIGNED_IN', s), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}), startAutoRefresh() {}, stopAutoRefresh() {} } }) };
  } }).window;
  await sleep(1200); w.document.querySelectorAll('.modal-veil').forEach(x => x.remove());
  const d = w.document, $ = x => d.querySelector(x), tr = id => $(`#main tr[data-id="${id}"]`), tx = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const click = async (e, ms = 300) => { e.click(); await sleep(ms); };
  const save = async o => { const f = $('tr.edit form'); for (const [k, v] of Object.entries(o)) { f.elements[k].value = v; f.elements[k].oninput?.(); f.elements[k].onchange?.(); } f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(400); return tx($('tr.edit .msg')); };
  const shot = name => { if (SHOT) fs.writeFileSync(path.join(SHOT, name + '.html'), '<!doctype html>' + d.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); };
  return { w, d, $, tr, tx, click, save, shot };
}
let s = await open(TA, 'ta', '#staff');
ok('조교: 메뉴에 없고 주소로 들어가도 막힘, 서버도 안 부름', !s.$('.rail a[href="#staff"]') && /관리자만/.test(s.tx(s.$('#main'))) && !calls.length);
s = await open(BOSS, 'admin', '#staff');
ok('관리자: 메뉴와 목록', !!s.$('.rail a[href="#staff"]') && /조교 정보/.test(s.tx(s.$('#main'))) && !!s.tr(TA) && !s.$('#main .who b b') && /꺼짐/.test(s.tx(s.tr(TA2))) && !!s.$('#main details'));
await s.click(s.tr(TA).querySelector('[data-edit]')); ok('적기 칸 네 개', ['wage', 'bank', 'account', 'rrn'].every(k => s.$('tr.edit form').elements[k]));
ok('아무것도 안 바꾸면 저장 안 함', /바꾼 칸이 없어요/.test(await s.save({})));
ok('은행 없이 계좌만은 막음', /은행도/.test(await s.save({ account: '110-123-456789' })));
ok('주민번호 자릿수 막음', /13자리/.test(await s.save({ bank: '신한은행', rrn: '12345' })));
ok('주민번호 자동 -', (() => { const e = s.$('tr.edit form').elements.rrn; e.value = '9901011234567'; e.oninput(); return e.value === '990101-1234567'; })());
ok('틀린 생년월일은 서버 안내가 보임', /생년월일/.test(await s.save({ rrn: '9913011234567' })));
s.shot('edit'); await s.save({ wage: '12000', rrn: '9901011234567' });
let t = s.tx(s.tr(TA)); ok('저장 뒤: 시급, 뒤 4자리, 가림', /12,000원/.test(t) && /신한은행 ····6789/.test(t) && /●●●●●●-●●●●●●●/.test(t) && !/1234567|123-456/.test(s.$('#main').innerHTML) && !s.$('tr.edit'));
s.shot('list'); const see = f => s.tr(TA).querySelector(`[data-see="${f}"]`), val = f => s.tr(TA).querySelector(`[data-val="${f}"]`);
await s.click(see('rrn')); ok('보기: 한 칸만 보이고 사진에서 빠지는 표시', val('rrn').textContent === '990101-1234567' && val('rrn').hasAttribute('data-secret') && /····/.test(val('account').textContent) && see('rrn').textContent === '가리기');
await s.click(see('rrn')); ok('가리기', /●/.test(val('rrn').textContent) && !/1234567/.test(s.$('#main').innerHTML));
await s.click(s.tr(TA).querySelector('[data-edit]')); ok('고치기 칸에 저장된 번호를 채우지 않음', s.$('tr.edit form').elements.rrn.value === '' && s.$('tr.edit form').elements.account.value === '' && s.$('tr.edit form').elements.wage.value === '12,000');
await s.click(s.$('tr.edit [data-log]')); ok('본 기록', /관리자\(시험\) · 주민번호 봄/.test(s.tx(s.$('[data-loglist]'))) && /고침/.test(s.tx(s.$('[data-loglist]')))); s.shot('log');
await s.click(s.$('tr.edit [data-drop="rrn"]')); await s.save({}); ok('한 칸 지우기', /주민번호 없음/.test(s.tx(s.tr(TA))) && /6789/.test(s.tx(s.tr(TA))));
await s.click(s.tr(TA).querySelector('[data-edit]')); await s.save({ bank: '*', other: '새은행' }); ok('은행 직접 적기', /새은행 ····6789/.test(s.tx(s.tr(TA))));
/* 계약서 PDF */
const pick = async (name, data, type = 'application/pdf') => { const i = s.tr(TA).querySelector('[data-cadd] input'); Object.defineProperty(i, 'files', { configurable: true, value: [new s.w.File([data], name, { type })] }); i.dispatchEvent(new s.w.Event('change', { bubbles: true })); await sleep(500); };
await pick('사진.png', 'x', 'image/png'); ok('PDF 가 아니면 서버로 안 보냄', !disk.size && /PDF 파일만/.test(s.tx(s.d.body)));
await pick('근로계약서 <b>가</b>.pdf', '%PDF-1.7 시험 %%EOF'); ok('계약서 넣기: 이름이 글자 그대로 보임', disk.size === 1 && /근로계약서/.test(s.tx(s.tr(TA).querySelector('[data-cget]'))) && !s.tr(TA).querySelector('[data-cget] b')); s.shot('contract');
let got; s.w.URL.createObjectURL = b => { got = b; return 'blob:x'; }; s.w.URL.revokeObjectURL = () => {}; s.w.HTMLAnchorElement.prototype.click = function () { got.saved = this.download; };
await s.click(s.tr(TA).querySelector('[data-cget]'), 500); ok('계약서 받기', got?.type === 'application/pdf' && /\.pdf$/.test(got.saved));
s.tr(TA).querySelector('[data-cdel]').click(); await sleep(100); ok('계약서 지우기는 먼저 물어봄', /지울까요/.test(s.tx(s.$('.modal'))) && disk.size === 1); s.$('.modal').dispatchEvent(new s.w.Event('submit', { bubbles: true, cancelable: true })); await sleep(500); ok('계약서 지움', !disk.size && !s.tr(TA).querySelector('[data-cget]'));
SP(''); await s.click(s.$('.rail a[href="#staff"]')); s.w.location.hash = '#profile'; await sleep(200); s.w.location.hash = '#staff'; await sleep(500);
ok('열쇠가 없으면 안내하고 두 칸을 잠금', /암호 열쇠가 없어서/.test(s.tx(s.$('#main')))); await s.click(s.tr(TA).querySelector('[data-edit]')); ok('두 칸 잠김', s.$('tr.edit form').elements.rrn.disabled && s.$('tr.edit form').elements.account.disabled && !s.$('tr.edit form').elements.wage.disabled); SP(KEY);
s.tr(TA).querySelector('[data-erase]').click(); await sleep(100); ok('모두 지우기는 먼저 물어봄', /모두 지울까요|지울까요/.test(s.tx(s.$('.modal')))); s.$('.modal').dispatchEvent(new s.w.Event('submit', { bubbles: true, cancelable: true })); await sleep(500);
ok('모두 지움', /시급 없음/.test(s.tx(s.tr(TA))) && !(await q('select 1 from ops.staff_private')).length);
const pr = fs.readFileSync(path.join(ROOT, 'shared/problem-report.js'), 'utf8'); ok('문제 보내기 사진이 data-secret 을 뺌', /filter: n => .*hasAttribute\('data-secret'\)/.test(pr));
ok('주소에 값이 없음', calls.every(c => /^\/staff-private\/[\w-]+$/.test(c))); ok('화면 오류 없음', !errs.length); if (errs.length) console.log(errs.slice(0, 3));
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
