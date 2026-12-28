/* 근무 기록(시각) 화면 시험: 진짜 index.html(jsdom) + 진짜 SQL(빈 로컬 PostgreSQL). 운영 DB에 돌리지 마세요.
   먼저 run-staff-hours.sh 가 만드는 DB 를 써요. JSDOM_DIR=/어딘가/node_modules PGTEST="host=/tmp/pg port=5499 user=postgres" node tools/test-staff-hours.mjs [찍을 폴더] */
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { JSDOM, VirtualConsole } = createRequire(path.join(process.env.JSDOM_DIR || '.', 'x.js'))('jsdom');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PG = process.env.PGTEST, SHOT = process.argv[2];
if (!PG) throw new Error('PGTEST 가 필요해요');
const psql = (...a) => execFileSync('psql', ['-d', `${PG} dbname=hourstest`, '-qAt', '-v', 'ON_ERROR_STOP=1', ...a.flatMap(x => ['-c', x])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const BOSS = '00000000-0000-4000-8000-000000000001', TA = '00000000-0000-4000-8000-000000000002', TA2 = '00000000-0000-4000-8000-000000000003';
psql('truncate public.staff_payroll', `update public.profiles set name = '<b>조교</b>' where id = '${TA2}'`);
const lit = v => v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
function server(me, c) {
  const run = q => { try { const o = psql(`set request.uid = '${me}'`, 'set role authenticated', q); return { data: o ? JSON.parse(o) : null, error: null }; } catch (e) { return { data: null, error: { message: String(e.stderr).match(/ERROR: +(.*)/)?.[1] || String(e) } }; } };
  const op = k => c.ops.find(o => o[0] === k);
  if (c.name === 'profiles') { const L = JSON.parse(psql('select json_agg(p order by name) from public.profiles p')); return { data: op('single') || op('maybeSingle') ? L.find(p => p.id === me) : L, error: null }; }
  if (c.name === 'staff_payroll') {
    const w = c.ops.filter(o => ['eq', 'gte', 'lte'].includes(o[0])).map(([k, a, b]) => `${a} ${{ eq: '=', gte: '>=', lte: '<=' }[k]} ${lit(b)}`).join(' and ') || 'true';
    if (op('insert')) { const r = op('insert')[1], k = Object.keys(r); SENT.push(r); return run(`insert into public.staff_payroll(${k}) values (${k.map(x => lit(r[x]))})`); }
    if (op('delete')) return run(`delete from public.staff_payroll where ${w}`);
    const ord = c.ops.filter(o => o[0] === 'order').map(([, a, o]) => a + (o?.ascending === false ? ' desc' : '')).join(',');
    return run(`select coalesce(json_agg(x), '[]') from (select * from public.staff_payroll where ${w} order by ${ord}) x`);
  }
  if (c.name === 'must_change_initial_password' || c.name === 'is_materials_teacher') return { data: false };
  return {};
}
const SENT = [], errs = []; let n = 0, bad = 0; const ok = (t, b) => { n++; if (!b) bad++; console.log((b ? 'PASS ' : 'FAIL ') + t); }, sleep = ms => new Promise(r => setTimeout(r, ms));
async function open(me, hash) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script src="https:[^>]*><\/script>/g, '').replace(/<link rel="(stylesheet|preconnect)" href="https:[^>]*>/g, '');
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push(e.detail?.stack || e.message); });
  const books = [];
  const w = new JSDOM(html, { url: 'https://example.test/' + hash, runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
    Object.defineProperty(w.navigator, 'userAgent', { value: 'iPhone Mobile' }); w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) });
    w.addEventListener('unhandledrejection', e => errs.push(String(e.reason?.stack || e.reason)));
    const q = (name, args) => { const c = { name, args, ops: [] }; const p = new Proxy(function () {}, { get(_, k) { if (k === 'then') return (a, b) => Promise.resolve({ data: [], error: null, count: 0, ...server(me, c) }).then(a, b); if (typeof k === 'symbol') return; return (...a) => { c.ops.push([k, ...a]); return p; }; } }); return p; };
    const s = { user: { id: me }, access_token: 'x' };
    w.supabase = { createClient: () => ({ from: q, rpc: q, channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {}, auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange: f => { setTimeout(() => f('SIGNED_IN', s), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}), startAutoRefresh() {}, stopAutoRefresh() {} } }) };
  } }).window;
  /* 엑셀은 시트 내용만 잡아 봐요 */
  w.XLSX = { utils: { book_new: () => ({ s: {}, SheetNames: [] }), aoa_to_sheet: a => ({ a: JSON.parse(JSON.stringify(a)) }), book_append_sheet: (b, x, name) => { b.s[name] = x.a; b.SheetNames.push(name); } }, writeFile: (b, name) => books.push({ name, ...b.s }), write: b => (books.push({ name: 'write', ...b.s }), new Uint8Array(1)) };
  const ap = w.Node.prototype.appendChild; w.Node.prototype.appendChild = function (x) { const r = ap.call(this, x); if (x.tagName === 'SCRIPT' && /xlsx/.test(x.src)) setTimeout(() => x.onload?.(), 0); return r; };
  w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  await sleep(1100); w.document.querySelectorAll('.modal-veil').forEach(x => x.remove());
  const d = w.document, $ = q => d.querySelector(q), tx = q => ($(q)?.textContent || '').replace(/\s+/g, ' ').trim();
  const add = async o => { const f = $('#pay-add').elements; for (const [k, v] of Object.entries(o)) f[k].value = v; $('#pay-add').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await sleep(350); return tx('#pay-msg'); };
  const click = async (q, ms = 350) => { $(q).click(); await sleep(ms); };
  const shot = name => { if (SHOT) fs.writeFileSync(path.join(SHOT, name + '.html'), '<!doctype html>' + d.documentElement.outerHTML.replace(/<script[\s\S]*?<\/script>/g, '')); };
  return { w, d, $, tx, add, click, shot, books };
}
const db = (q = 'true') => psql(`select count(*) from public.staff_payroll where ${q}`);

let s = await open(TA, '#worklog'); const day = s.$('#pay-add').elements.day.value, d1 = day.slice(0, 8) + '01';
ok('조교: 메뉴와 제목이 내 근무 기록', /내 근무 기록/.test(s.tx('#main')) && !/급여/.test(s.d.body.textContent));
ok('조교: 금액 칸·조교 고르기 없음', !s.$('[name=amount]') && !s.$('[name=who]') && !s.$('#pay-who') && !s.$('#pay-sum') && !/금액\(|원\b/.test(s.tx('#pay-add')));
const f = s.$('#pay-add').elements; f.start.value = '13:00'; f.end.value = '21:30'; f.end.dispatchEvent(new s.w.Event('change')); ok('적는 동안 몇 시간인지 보여 줌', s.tx('#pay-msg') === '8시간 30분 근무');
ok('조교: 저장', await s.add({ start: '13:00', end: '21:00', note: '<i>수업</i> 보조' }) === '저장했어요.' && db() === '1');
ok('보낸 것에 금액 없음', !('amount' in SENT[0]) && SENT[0].start_time === '13:00');
ok('목록: 시각과 시간', /13:00 ~ 21:00/.test(s.tx('#pay-rows')) && /8시간/.test(s.tx('#pay-rows')) && !s.$('#pay-rows i') && s.tx('#pay-total') === '합계 8시간');
ok('끝이 이르면 막음', /늦어야/.test(await s.add({ start: '21:00', end: '13:00' })) && db() === '1');
ok('같은 시각이면 막음', /늦어야/.test(await s.add({ start: '13:00', end: '13:00' })) && db() === '1');
ok('겹치면 서버 안내가 그대로 보임', /이미 적은 시간과 겹쳐요 \(13:00 ~ 21:00\)/.test(await s.add({ start: '20:00', end: '22:00' })) && db() === '1');
psql(`insert into public.staff_payroll(user_id,day,start_time,end_time) values ('${TA2}','${day}','09:00','10:15'),('${TA2}','${d1}','09:00','10:00'),('${TA}','${d1}','08:00','11:10')`, `insert into public.staff_payroll(user_id,day,amount,note) values ('${TA2}','${d1}',60000,'예전 줄')`);
await s.click('#pay-load'); ok('조교: 남의 기록 안 보임, 합계 11시간 10분', s.$('#pay-rows').children.length === 2 && s.tx('#pay-total') === '합계 11시간 10분'); s.shot('조교');
await s.click('#pay-export'); let b = s.books.pop(); ok('조교 엑셀: 시트 하나, 금액 없음', Object.keys(b).join() === 'name,근무 기록' && b['근무 기록'].length === 3 && !JSON.stringify(b).includes('금액') && b['근무 기록'][1][5] === 3.17);
await s.click('#pay-rows [data-pay-delete]'); s.$('.modal-veil form').dispatchEvent(new s.w.Event('submit', { bubbles: true, cancelable: true })); await sleep(700); ok('조교: 자기 것 삭제', db(`user_id = '${TA}'`) === '1' && db() === '4');
s.w.location.hash = '#tutorial'; await sleep(500); ok('튜토리얼에 옛 급여 영상·글 없음', /내 근무 기록/.test(s.tx('#main')) && !/급여/.test(s.d.body.textContent)); s.w.close();

s = await open(BOSS, '#payroll');
ok('관리자: 조교별 합계', /<b>조교<\/b> ?2일 ?2시간 15분/.test(s.tx('#pay-sum')) && /조교\(시험\) ?1일 ?3시간 10분/.test(s.tx('#pay-sum')) && !s.$('#pay-sum b b'));
ok('관리자: 전체 합계', s.tx('#pay-total') === '합계 5시간 25분'); ok('예전 금액 줄도 보임', /시각 없음 ?예전 금액 60,000원/.test(s.tx('#pay-rows')));
ok('관리자: 조교 고르기 필수', /골라/.test(await s.add({ start: '13:00', end: '14:00' })));
ok('관리자: 대신 추가', await s.add({ who: TA, day, start: '13:00', end: '21:00' }) === '저장했어요.' && /조교\(시험\) ?2일 ?11시간 10분/.test(s.tx('#pay-sum'))); s.shot('관리자');
await s.click('#pay-export'); b = s.books.pop(); ok('관리자 엑셀: 기록 + 조교별 합계', b['근무 기록'].length === 6 && b['근무 기록'][0].includes('예전 금액(원)') && JSON.stringify(b['조교별 근무 합계'].find(x => x[0] === '조교(시험)')) === '["조교(시험)",2,"11시간 10분",11.17]');
s.$('#pay-who').value = TA; s.$('#pay-who').dispatchEvent(new s.w.Event('change')); await sleep(400); ok('관리자: 한 조교만', s.$('#pay-rows').children.length === 2 && s.tx('#pay-total') === '합계 11시간 10분');
s.w.location.hash = '#export'; await sleep(700); const bx = [...s.d.querySelectorAll('.xopts input')]; bx.forEach(x => { x.checked = x.value === 'pay' || x.name === 'pay' || x.dataset.k === 'pay'; }); ok('내보내기에 근무 기록 고르기', bx.some(x => x.checked) && /근무 기록/.test(s.tx('.xopts')) && !/급여/.test(s.tx('.xopts')));
s.$('#xf input[type=date]').value = d1; const go = s.$('#xgo'), xf = s.$('#xf'); [...xf.elements].forEach(e => { if (e.name && !(e.name in xf)) xf[e.name] = e; }); /* jsdom 에는 form.이름 이 없어요 */ (go.form ? go.form.dispatchEvent(new s.w.Event('submit', { bubbles: true, cancelable: true })) : go.click()); await sleep(1500); b = s.books.pop() || {};
ok('기록 내보내기: 근무 기록 + 합계 시트', b['근무 기록']?.length === 6 && b['조교별 근무 합계']?.length === 3); s.w.close();
ok('화면 오류 없음' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ').slice(0, 800) : ''), !errs.length);
console.log(`${n - bad}/${n}`); process.exit(bad ? 1 : 0);
