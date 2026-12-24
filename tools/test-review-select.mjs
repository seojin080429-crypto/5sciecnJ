// '확인 기다리는 문제' 모두 고르기 시험: xvfb-run -a node tools/test-review-select.mjs
// 진짜 브라우저(WebKitWebDriver, Ubuntu: apt install webkit2gtk-driver xvfb)로 문제은행 화면을 열고 실제로 눌러 봐요.
// 서버에는 연결하지 않아요(가짜 문제만). 다른 판 시험: BANK_DIR=/경로/bank, 화면 사진: SHOT=/경로/파일.png
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const bank = process.env.BANK_DIR ? new URL('file://' + process.env.BANK_DIR.replace(/\/?$/, '/')) : new URL('../bank/', import.meta.url);

// 가짜 서버: 주소의 ?shared=&draft=&cap= 으로 문제 수를 정해요
const FAKE = `(() => {
  const P = new URLSearchParams(location.search), N = +P.get('draft'), SH = +P.get('shared'), CAP = P.get('cap') !== '0';
  const base = i => ({ id: 'q' + i, code: 'ME-T-26-' + String(i).padStart(4, '0'), category: 'own', status: 'draft', subject: '물질과 에너지', units: [], source: '가짜 주간지', source_q: i, review: { level: i % 50 === 1 ? 'red' : i % 50 === 2 ? 'ok' : 'none' }, created_at: '2026-12-19T00:00:00Z', shared: null });
  const Q = [...Array(N)].map((_, i) => base(i + 1));
  for (let i = 0; i < SH; i++) Q.push({ ...base(90001 + i), status: 'done', shared: { by: 'u', name: '조교', at: '2026-12-20T00:00:00Z', note: '애매해요', notes: [] } });
  window.UPDATES = [];
  const from = t => { let F = [], lim = Infinity, head = false, upd = null, one = false;
    const run = async () => {
      if (t === 'bank_questions') {
        if (upd) { const id = F.find(f => f[0] === 'id')[1]; const q = Q.find(x => x.id === id); Object.assign(q, upd); window.UPDATES.push([id, upd]); await new Promise(r => setTimeout(r, 150)); return { data: q, error: null }; }
        const all = Q.filter(q => F.every(([k, v, neg]) => neg ? q[k] !== v : q[k] === v));
        return { data: head ? null : one ? all[0] : all.slice(0, CAP ? lim : Infinity), count: all.length, error: null }; }
      if (one) return { data: { id: 'u', name: '조교', role: 'ta', active: true }, error: null };
      return { data: [], count: 0, error: null }; };
    const p = new Proxy({}, { get: (_, k) => k === 'then' ? (a, b) => run().then(a, b) : (...a) => {
      if (k === 'eq') F.push([a[0], a[1]]); if (k === 'not') F.push([a[0], a[2], true]); if (k === 'limit') lim = a[0]; if (k === 'select' && a[1]?.head) head = true;
      if (k === 'update') upd = a[0]; if (k === 'single' || k === 'maybeSingle') one = true; return p; } });
    return p; };
  const s = { user: { id: 'u' }, access_token: 'x' };
  window.supabase = { createClient: () => ({ from, rpc: async () => ({ data: null, error: null }), auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange() {}, signOut() {} } }) };
})();`;
const srv = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
  if (p === 'vendor/supabase.js') { res.setHeader('content-type', 'text/javascript'); return res.end(FAKE); }
  try { const b = await readFile(p.startsWith('shared/') ? new URL('../shared/' + p.slice(7), import.meta.url) : new URL(p, bank));
    res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8'); res.end(b); }
  catch { res.statusCode = 404; res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => srv.on('listening', r));
const web = srv.address().port, wd = 20000 + process.pid % 20000;
const drv = spawn('WebKitWebDriver', ['--port=' + wd], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const call = async (method, path, body) => { const r = await fetch(`http://127.0.0.1:${wd}${path}`, { method, body: body && JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j.value)); return j.value; };
let sid, failed = 0;
const js = (script, ...args) => call('POST', `/session/${sid}/execute/sync`, { script, args });
const click = async sel => { const e = await call('POST', `/session/${sid}/element`, { using: 'css selector', value: sel }); await call('POST', `/session/${sid}/element/${Object.values(e)[0]}/click`, {}); };
const until = async (script, what) => { for (let i = 0; i < 100; i++) { if (await js(script)) return; await sleep(50); } throw new Error('기다려도 안 나와요: ' + what); };
const open = async (draft, shared, cap = 1) => { await call('POST', `/session/${sid}/url`, { url: `http://127.0.0.1:${web}/?draft=${draft}&shared=${shared}&cap=${cap}#review` }); await until(`return !!document.querySelector('#ckall')`, '목록'); await js(`window.writeHwpx = async () => {}`); };
const state = () => js(`const a = document.querySelector('#ckall'), c = [...document.querySelectorAll('[data-ck]')], b = document.querySelector('#okpick'); return { rows: c.length, on: c.filter(x => x.checked).length, all: a.checked, some: a.indeterminate, off: b.disabled, txt: b.textContent }`);
const test = async (name, f) => { const t = Date.now(); try { await f(); console.log(`통과  ${name} (${Date.now() - t}ms)`); } catch (e) { failed++; console.log(`실패  ${name}\n      ${String(e.message).split('\n').slice(0, 12).join('\n      ')}`); } };
const walk = async n => {   // 모두 고르기 → 하나 빼기 → 다시 모두 → 모두 풀기 → 하나만
  await click('#ckall'); assert.deepEqual(await state(), { rows: n, on: n, all: true, some: false, off: false, txt: `고른 ${n}문제 확인 끝` });
  await click('[data-ck]'); assert.deepEqual(await state(), { rows: n, on: n - 1, all: false, some: true, off: false, txt: `고른 ${n - 1}문제 확인 끝` });
  await click('#ckall'); assert.equal((await state()).on, n);
  await click('#ckall'); assert.deepEqual(await state(), { rows: n, on: 0, all: false, some: false, off: true, txt: '고른 문제 확인 끝' });
  await click('[data-ck]'); assert.deepEqual(await state(), { rows: n, on: 1, all: false, some: true, off: false, txt: '고른 1문제 확인 끝' });
};
try {
  for (let i = 0; ; i++) { try { await call('GET', '/status'); break; } catch (e) { if (i > 60) throw e; await sleep(100); } }
  sid = (await call('POST', '/session', { capabilities: {} })).sessionId;
  await test('공통 검수 문제 없음, 7문제: 고르기', async () => { await open(7, 0); await walk(7); assert.equal(await js(`return !!document.querySelector('#morenote')`), false); });
  await test('공통 검수 문제 있음, 7문제: 모두 고르기만 눌러 보기 (사용자가 겪은 일)', async () => { await open(7, 2); await click('#ckall'); if (process.env.SHOT) await writeFile(process.env.SHOT, Buffer.from(await call('GET', `/session/${sid}/screenshot`), 'base64')); assert.equal((await state()).on, 7); });
  await test('공통 검수 문제 있음, 7문제: 고르기', async () => { await open(7, 2); await walk(7); });
  await test('3,285문제 중 500개만 보임: 보이는 500개만 골라지고 안내가 나옴', async () => { await open(3285, 2); await walk(500); assert.match(await js(`return document.querySelector('#morenote').textContent`), /3,285개 가운데 먼저 넣은 500개까지만.*500문제만/); });
  await test('목록에 3,285문제가 다 있어도 고르기', async () => { await open(3285, 2, 0); await walk(3285); });
  await test('취소하면 아무것도 안 바뀜, 확인하면 고른 문제만 바뀜', async () => {
    await open(7, 2); await click('#ckall'); await click('#okpick'); await until(`return !!document.querySelector('.modal')`, '확인 창');
    const t = await js(`return document.querySelector('.modal').textContent`); assert.match(t, /7문제를 확인 끝으로/); assert.match(t, /빨강 표시가 1문제/); assert.match(t, /AI 검수를 안 한 문제가 5개/); assert.match(t, /되돌리는 버튼은 없어요/);
    await click('.modal [data-x]'); await sleep(300); assert.deepEqual(await js('return UPDATES'), []);
    await click('#ckall'); await click('[data-ck="q3"]'); await click('[data-ck="q5"]'); await click('#okpick'); await until(`return !!document.querySelector('.modal')`, '확인 창'); await click('.modal button.solid');
    await until('return UPDATES.length > 0', '저장'); await click('[data-ck="q6"]'); assert.equal((await state()).off, true, '저장하는 동안에는 다시 못 눌러야 해요');
    await until(`return document.querySelectorAll('[data-ck]').length === 5`, '새 목록'); assert.deepEqual((await js('return UPDATES')).map(u => u[0]).sort(), ['q3', 'q5']);
  });
} finally { if (sid) await call('DELETE', `/session/${sid}`).catch(() => {}); drv.kill(); srv.close(); }
console.log(failed ? `${failed}개 실패` : '모두 통과'); process.exit(failed ? 1 : 0);
