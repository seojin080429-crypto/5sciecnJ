// 시험지 '자동으로 고르기' 시험: xvfb-run -a node tools/test-auto-pick.mjs
// ① 고르는 계산(bank/pick.js)만 여러 조건으로, ② 진짜 브라우저(WebKitWebDriver)로 화면을 눌러 봐요. 서버에는 연결하지 않아요(가짜 문제만).
// 화면 사진: SHOTS=/경로/폴더
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const bank = new URL('../bank/', import.meta.url), SHOTS = process.env.SHOTS;
let failed = 0;
const PART = process.env.PART;   // calc = 계산만, ui = 화면만
const test = async (name, f) => { if (PART === 'ui' && name.startsWith('계산')) return; const t = Date.now(); try { await f(); console.log(`통과  ${name} (${Date.now() - t}ms)`); } catch (e) { failed++; console.log(`실패  ${name}\n      ${String(e.stack).split('\n').slice(0, 14).join('\n      ')}`); } };

/* 가짜 문제: 화학·지구과학, 난이도 하(2) 20% · 중(5) 40% · 상(8) 10% · 안 정함 30% (1·9도 조금), 스무 문제마다 하나는 앞 문제와 글이 같음 */
const MAKE = `(N, DRAFT) => {
  const U = { '화학': ['화학과 우리 생활', '물질 양의 단위, 몰', '화학 반응의 양적 관계', '몰 농도'], '지구과학': ['지구의 역사', '한반도의 암석', '태양계 천체'] };
  let seed = 7; const r = () => (seed = seed * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff, W = '물질 용액 기체 압력 온도 부피 질량 입자 이온 전자 원자 분자 결합 반응 평형 농도 산성 염기 금속 산소 수소 탄소 질소 염소 비율 그래프 자료 실험 결과 그림'.split(' ');
  const text = i => '[가짜 ' + i + '번] ' + Array.from({ length: 14 }, () => W[r() * W.length | 0] + (r() * 900 + 100 | 0)).join(' ') + '. 이에 대한 설명으로 옳은 것은?';
  const Q = [];
  for (let i = 1; i <= N + DRAFT; i++) { const s = i % 3 ? '화학' : '지구과학', x = r(), d = x < .02 ? 1 : x < .2 ? 2 : x < .6 ? 5 : x < .68 ? 8 : x < .7 ? 9 : null, twin = i % 20 === 0 && Q[i - 4];
    const body = twin ? twin.body_text : text(i);
    Q.push({ id: 'q' + i, code: (s === '화학' ? 'CH' : 'ES') + '-T-26-' + String(i).padStart(4, '0'), category: i % 5 ? 'own' : 'private', status: i > N ? 'draft' : 'done', subject: s, units: i % 11 ? [U[s][r() * U[s].length | 0]] : [], level: twin ? twin.level : d,
      kind: i % 9 ? 'mc' : 'sa', answer: i % 9 ? String(1 + i % 5) : '답', source: '가짜 문제집 ' + (i % 4 + 1), source_q: i, year: 2020 + i % 7, dup: null, dup_ok: false, origin_id: null, body_text: body, explain: '가짜 해설', review: { level: 'none' }, created_at: '2026-12-19T00:00:00Z', shared: null,
      typed: { stem: body, choices: i % 9 ? ['ㄱ', 'ㄴ', 'ㄱ, ㄴ', 'ㄴ, ㄷ', 'ㄱ, ㄴ, ㄷ'] : [], answer: '1', explain: '가짜 해설', figs: [] } }); }
  return Q; }`;

/* ---------- ① 계산 ---------- */
const ctx = vm.createContext({ console });
const v1 = await readFile(new URL('views1.js', bank), 'utf8');
vm.runInContext(v1.split('\n').filter(l => /^const (DUP_MIN|dupNorm|dupRelated)|^function dup(Row|Sim)|^  const \[x, y\] = a\.g/.test(l)).join('\n') + '\n' + (await readFile(new URL('pick.js', bank), 'utf8')) + `\nthis.T = { autoPick, lvOf, lvCount, pickTwin, make: ${MAKE} };`, ctx);
const { autoPick, lvOf, lvCount, pickTwin, make } = ctx.T, big = make(6000, 0), n = c => ({ e: c.e, m: c.m, h: c.h, none: c.none });
const clean = P => { assert.equal(new Set(P.map(q => q.id)).size, P.length, '같은 문제가 두 번'); P.forEach((a, i) => P.slice(i + 1).forEach(b => assert.ok(!pickTwin(a, b), `거의 같은 문제 ${a.id} ${b.id}`))); };
await test('계산: 6,000문제에서 하 5 · 중 10 · 상 5, 200번', () => { const seen = new Set();
  for (let i = 0; i < 200; i++) { const r = autoPick(big, { e: 5, m: 10, h: 5, any: 0 }); assert.deepEqual(n(lvCount(r.picked)), { e: 5, m: 10, h: 5, none: 0 }); clean(r.picked); r.picked.forEach(q => seen.add(q.id)); assert.equal(Object.keys(r.short).length, 0); }
  assert.ok(seen.size > 2000, '늘 같은 문제만 나오면 안 돼요: ' + seen.size); });
await test('계산: 하 → 중 → 상 순서로 담김, 1~3=하, 4~6=중, 7~9=상, 안 정한 문제는 중이 아님', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, null].map(d => lvOf({ level: d })), ['e', 'e', 'e', 'm', 'm', 'm', 'h', 'h', 'h', '']);
  assert.equal(autoPick(big, { e: 2, m: 2, h: 2, any: 0 }).picked.map(lvOf).join(''), 'eemmhh'); });
await test('계산: 모자라면 있는 만큼만, 몇 개 모자란지 알려 줌', () => { const P = big.filter(q => lvOf(q) !== 'h').concat(big.filter(q => q.level === 9).slice(0, 2));
  const r = autoPick(P, { e: 3, m: 3, h: 5, any: 0 }); assert.deepEqual({ ...r.short }, { h: 3 }); assert.equal(r.picked.length, 8); });
await test('계산: 난이도와 단원을 같이 맞춤(하나씩 뽑으면 막히는 경우)', () => {
  const q = (id, d, u) => ({ id, level: d, units: [u], body_text: '' }), P = [q('a', 2, '가'), q('b', 2, '나'), q('c', 5, '가')];
  for (let i = 0; i < 50; i++) { const r = autoPick(P, { e: 1, m: 1, h: 0, any: 0 }, { '가': 1, '나': 1 }); assert.equal(r.picked.map(x => x.id).sort().join(), 'b,c'); } });
await test('계산: 6,000문제, 단원 4개 + 난이도 + 상관없이', () => { const P = big.filter(q => q.subject === '화학'), un = { '화학과 우리 생활': 20, '물질 양의 단위, 몰': 20, '화학 반응의 양적 관계': 20, '몰 농도': 20 };
  const r = autoPick(P, { e: 20, m: 40, h: 20, any: 10 }, un); assert.equal(r.picked.length, 90); clean(r.picked); for (const u in un) assert.ok(r.picked.filter(q => q.units.includes(u)).length >= 20, u); const c = lvCount(r.picked); assert.ok(c.e >= 20 && c.m >= 40 && c.h >= 20); });
await test('계산: 글이 모두 같은 2,000문제면 하나만, 이미 담은 문제와 같은 글이면 안 고름', () => { const P = big.slice(0, 2000).map(q => ({ ...q, body_text: '똑같은 글이 들어 있는 가짜 문제예요. 옳은 것을 고르세요.', level: 5 }));
  assert.equal(autoPick(P, { e: 0, m: 5, h: 0, any: 0 }).picked.length, 1); assert.equal(autoPick(P.slice(1), { e: 0, m: 5, h: 0, any: 0 }, {}, { have: [P[0]] }).picked.length, 0); });

/* ---------- ② 화면 ---------- */
const FAKE = `(() => {
  const P = new URLSearchParams(location.search), Q = (${MAKE})(+P.get('done'), +P.get('draft')); window.QS = Q; window.WRITES = [];
  const from = t => { let F = [], lo = 0, hi = Infinity, head = false, one = false, inn = null;
    const run = async () => {
      if (t === 'bank_questions') { const all = Q.filter(q => F.every(([k, v]) => q[k] === v) && (!inn || inn.includes(q.id))); return { data: head ? null : all.slice(lo, hi + 1), count: all.length, error: null }; }
      if (one) return { data: t === 'profiles' ? { id: 'u', name: '조교', role: 'ta', active: true } : null, error: null };
      return { data: [], count: 0, error: null }; };
    const p = new Proxy({}, { get: (_, k) => k === 'then' ? (a, b) => run().then(a, b) : (...a) => {
      if (k === 'eq') F.push([a[0], a[1]]); if (k === 'not') F.push([a[0], 'x']); if (k === 'in') inn = a[1]; if (k === 'range') [lo, hi] = a; if (k === 'select' && a[1]?.head) head = true;
      if (/^(insert|update|upsert|delete)$/.test(k)) window.WRITES.push([t, k]); if (k === 'single' || k === 'maybeSingle') one = true; return p; } });
    return p; };
  const s = { user: { id: 'u' }, access_token: 'x' };
  window.supabase = { createClient: () => ({ from, rpc: async () => ({ data: null, error: null }), auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange() {}, signOut() {} } }) };
})();`;
const VER = JSON.parse(await readFile(new URL('src-tauri/tauri.conf.json', bank), 'utf8')).version;
if (PART === 'calc') { console.log(failed ? `${failed}개 실패` : '계산 모두 통과'); process.exit(failed ? 1 : 0); }
const srv = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
  if (p === 'vendor/supabase.js') { res.setHeader('content-type', 'text/javascript'); return res.end(FAKE); }
  try { const b = await readFile(p.startsWith('shared/') ? new URL('../shared/' + p.slice(7), import.meta.url) : new URL(p, bank));
    res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8'); res.end(p === 'core.js' ? String(b).replace('__BANK_VERSION__', VER) : b); }
  catch { res.statusCode = 404; res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => srv.on('listening', r));
const web = srv.address().port, wd = 20000 + process.pid % 20000, drv = spawn('WebKitWebDriver', ['--port=' + wd], { stdio: 'ignore' }), sleep = ms => new Promise(r => setTimeout(r, ms));
const call = async (method, path, body) => { const r = await fetch(`http://127.0.0.1:${wd}${path}`, { method, body: body && JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j.value)); return j.value; };
let sid;
const js = (script, ...args) => call('POST', `/session/${sid}/execute/sync`, { script, args });
const el = async sel => Object.values(await call('POST', `/session/${sid}/element`, { using: 'css selector', value: sel }))[0];
const click = async sel => call('POST', `/session/${sid}/element/${await el(sel)}/click`, {});
const type = async (sel, v) => { const e = await el(sel); await call('POST', `/session/${sid}/element/${e}/clear`, {}); if (v !== '') await call('POST', `/session/${sid}/element/${e}/value`, { text: String(v) }); };
const until = async (script, what) => { for (let i = 0; i < 100; i++) { if (await js(script)) return; await sleep(50); } throw new Error('기다려도 안 나와요: ' + what); };
const shot = async name => { if (SHOTS) await writeFile(`${SHOTS}/${name}.png`, Buffer.from(await call('GET', `/session/${sid}/screenshot`), 'base64')); };
const wrote = [], note = async () => wrote.push(...await js('return window.WRITES || []'));
const open = async (done, draft, paper = {}, hash = '#paper/1') => { await note(); await call('POST', `/session/${sid}/url`, { url: `http://127.0.0.1:${web}/?done=${done}&draft=${draft}` }); await js(`localStorage.clear(); localStorage.setItem('5cience-bank-paper', JSON.stringify(arguments[0]))`, paper);
  await call('POST', `/session/${sid}/url`, { url: `http://127.0.0.1:${web}/?done=${done}&draft=${draft}&t=${Math.random()}${hash}` }); await until(`return !!document.querySelector('#ql .qc, #ql .empty, #pl .qc, #pl .empty')`, '화면'); };
const auto = async () => { await click('[data-mode=auto]'); await until(`return !!document.querySelector('#ago')?.textContent && !!document.querySelector('#ql .qc, #ql .empty')`, '자동 칸'); };
const st = () => js(`const it = PAPER.items.map(id => QS.find(q => q.id === id)); return { n: it.length, uniq: new Set(PAPER.items).size, lv: ['e','m','h',''].map(k => it.filter(q => lvOf(q) === k).length), subj: [...new Set(it.map(q => q.subject))], status: [...new Set(it.map(q => q.status))], ids: PAPER.items, msg: document.querySelector('#am')?.textContent, go: document.querySelector('#ago')?.textContent, off: document.querySelector('#ago')?.disabled, sum: document.querySelector('#asum')?.textContent, note: document.querySelector('#anote')?.textContent, cards: document.querySelectorAll('.qlist .qc').length }`);
const pick = async (e, m, h, any = '') => { for (const [k, v] of Object.entries({ e, m, h, any })) await type(`[data-lv=${k}]`, v); await click('#ago'); await sleep(150); };
try {
  for (let i = 0; ; i++) { try { await call('GET', '/status'); break; } catch (e) { if (i > 60) throw e; await sleep(100); } }
  sid = (await call('POST', '/session', { capabilities: {} })).sessionId; await call('POST', `/session/${sid}/window/rect`, { width: 1440, height: 1150 });
  await test('화면: 확인 끝 5,000문제에서 하 5 · 중 10 · 상 5 자동으로 고르기', async () => { await open(5000, 3285, { f: { goal: 20 } }); await auto(); await js(`document.querySelector('#pf [name=subject]').value = '화학'; document.querySelector('#pf [name=subject]').dispatchEvent(new Event('change', { bubbles: true }))`); await sleep(500);
    assert.equal((await st()).off, true, '수를 안 적으면 못 눌러야 해요'); await shot('1_before');
    await pick(5, 10, 5); const s = await st(); await shot('2_after');
    assert.deepEqual([s.n, s.uniq, s.lv, s.subj, s.status, s.cards], [20, 20, [5, 10, 5, 0], ['화학'], ['done'], 20]); assert.match(s.msg, /20문제를 골랐어요\(하 5 · 중 10 · 상 5\)/); assert.match(s.sum, /목표 20문제에 딱 맞아요/); assert.match(s.note, /난이도를 안 정한 문제 [\d]+개/); assert.match(s.note, /'확인 전'인 화학 문제 2190개/); });
  await test('화면: 다시 고르기는 바꾸고, 더 담기는 더하기, 새로 고쳐도 남음', async () => { const a = await st(); await click('#ago'); await sleep(200); const b = await st(); assert.equal(b.n, 20); assert.ok(b.ids.filter(x => a.ids.includes(x)).length < 3, '거의 다 새 문제여야 해요');
    await click('#amore'); await sleep(200); const c = await st(); assert.deepEqual([c.n, c.uniq, c.lv], [40, 40, [10, 20, 10, 0]]); assert.deepEqual(c.ids.slice(0, 20), b.ids);
    await js('location.reload()'); await sleep(300); await until(`return document.querySelectorAll('#ql .qc').length > 0`, '다시 연 화면'); assert.equal((await st()).n, 40); assert.equal(await js(`return document.querySelector('[data-lv=m]').value`), '10'); });
  await test('화면: 한 문제 빼기 · 다른 문제로 바꾸기', async () => { await open(5000, 0); await auto(); await pick(3, 3, 3); const a = await st(), id = a.ids[4];
    await click(`[data-id="${id}"] [data-mv=sw]`); await sleep(250); const b = await st(); assert.equal(b.n, 9); assert.ok(!b.ids.includes(id)); assert.deepEqual(b.lv, [3, 3, 3, 0]); assert.equal(b.ids.filter((x, i) => x !== a.ids[i]).length, 1);
    await click(`[data-id="${b.ids[0]}"] [data-mv=x]`); await sleep(250); assert.deepEqual((await st()).lv, [2, 3, 3, 0]); assert.equal((await st()).cards, 8); });
  await test('화면: 직접 고른 문제는 다시 골라도 남음, 직접 고르기 화면은 예전 그대로', async () => { await open(5000, 0); assert.equal(await js(`return document.querySelectorAll('#ql .qc').length`), 24); await click('#ql .qc [data-pick]'); const mine = (await st()).ids[0];
    await auto(); await pick(2, 2, 2); await click('#ago'); await sleep(200); const s = await st(); assert.equal(s.n, 7); assert.equal(s.ids[0], mine); assert.match(s.sum, /직접 고른 1문제는 그대로/);
    await click('[data-mode=hand]'); await until(`return document.querySelector('#cnt').textContent.startsWith('검색 결과')`, '직접 고르기'); assert.equal((await st()).n, 7); });
  await test('화면: 문제가 모자랄 때', async () => { await open(40, 0); await auto(); await pick(2, 30, 10); const s = await st(); assert.equal(s.n, s.uniq); assert.match(s.msg, /모자라서 중 \d+문제, 상 \d+문제를 못 채웠어요/); assert.match(await js(`return document.querySelector('[data-av=h]').textContent`), /문제뿐이에요/); await shot('3_short'); });
  await test('화면: 확인 끝난 문제가 하나도 없을 때', async () => { await open(0, 3285); await auto(); await pick(5, 5, 5); const s = await st(); assert.equal(s.n, 0); assert.match(s.msg, /하나도 못 골랐어요/); assert.match(s.note, /'확인 전'인 문제 3285개/); });
  await test('화면: 단원별 수도 같이, 합이 넘치면 막음', async () => { await open(5000, 0, { mode: 'auto', f: { subject: '화학' } }); await click('.pwauto summary'); await type('[data-au="몰 농도"]', 6); await pick(4, 4, 2); let s = await st(); assert.deepEqual(s.lv, [4, 4, 2, 0]); assert.ok(await js(`return PAPER.items.map(id => QS.find(q => q.id === id)).filter(q => q.units.includes('몰 농도')).length >= 6`));
    await type('[data-au="몰 농도"]', 11); s = await st(); assert.equal(s.off, true); assert.match(s.sum, /보다 많아요/); await click('#theme'); await shot('5_units_dark'); });
  await test('화면: 편집에서 다른 문제로 바꾸면 배점도 옮겨 감', async () => { await open(5000, 0); await auto(); await pick(2, 2, 2); await click('#next'); await until(`return document.querySelectorAll('#pl .qc').length === 6`, '편집'); await click('#ptsEven'); const a = await st(), p = await js(`return PAPER.points[PAPER.items[2]]`);
    await click(`[data-id="${a.ids[2]}"] [data-mv=sw]`); await sleep(300); const b = await st(); assert.equal(b.n, 6); assert.notEqual(b.ids[2], a.ids[2]); assert.deepEqual(b.lv, [2, 2, 2, 0]); assert.equal(await js(`return PAPER.points[PAPER.items[2]]`), p); assert.equal(await js(`return Object.keys(PAPER.points).length`), 6); assert.match(await js(`return document.querySelector('#pn').textContent`), /난이도 하 2 · 중 2 · 상 2/); await shot('4_edit'); });
  await test('화면: 서버에는 아무것도 안 씀', async () => { await note(); assert.deepEqual(wrote, []); });
} catch (e) { failed++; console.log('멈춤', e); } finally { if (sid) await call('DELETE', `/session/${sid}`).catch(() => {}); drv.kill(); srv.close(); }
console.log(failed ? `${failed}개 실패` : '모두 통과'); process.exit(failed ? 1 : 0);
