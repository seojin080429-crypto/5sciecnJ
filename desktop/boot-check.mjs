// 출시 전 부팅 검사: 설치 파일에 들어갈 화면(desktop/dist/index.html)을 실제로 켜 봐요. 진짜 서버에는 연결하지 않아요.
//   node prepare.mjs && JSDOM_DIR=/jsdom이 있는/node_modules node boot-check.mjs
// 보는 것: 스크립트 구문, 로그인 화면이 뜨는지, 로그인한 관리자·조교의 첫 화면, 업데이트 확인을 부르는지, 코드가 멈춰도 구조용 화면이 뜨는지
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const { JSDOM, VirtualConsole } = createRequire(process.env.JSDOM_DIR ? process.env.JSDOM_DIR.replace(/\/?$/, '/') : import.meta.url)('jsdom');
const html = readFileSync(process.env.INDEX || new URL('./dist/index.html', import.meta.url), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.ok(scripts.length >= 4, '스크립트를 찾지 못했어요');
scripts.forEach((s, i) => new vm.Script(s, { filename: `index.html#script${i + 1}` }));
console.log(`✓ 스크립트 ${scripts.length}개 구문`);

async function boot(role, { broken = false, ms = 2600 } = {}) {
  const errs = [], calls = [], vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented|Could not load/.test(e.message)) errs.push(e.detail?.stack || e.message); });
  const session = role ? { user: { id: 'u1' }, access_token: 'x' } : null;
  const page = html.replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link rel="(stylesheet|preconnect|manifest)"[^>]*>/g, '');
  const w = new JSDOM(broken ? page.replace("const LOGIN_DOMAIN", 'const const LOGIN_DOMAIN') : page, { url: 'http://tauri.localhost/', runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
    w.fetch = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' });
    w.addEventListener('unhandledrejection', e => errs.push(String(e.reason?.stack || e.reason)));
    if (broken) { const st = w.setTimeout.bind(w); w.setTimeout = (f, t, ...a) => st(f, t === 15000 ? 50 : t, ...a); }
    w.__TAURI__ = { core: { invoke: async c => { calls.push(c); return c === 'app_version' ? '0.0.1' : null; } }, event: { listen: async () => () => {} } };
    const q = name => { const ops = []; const p = new Proxy(function () {}, { apply: () => p, get(_, k) {
      if (k === 'then') return (a, b) => Promise.resolve(name === 'profiles' && ops.includes('single') ? { data: { id: 'u1', name: '시험', role, active: true, phone: '' }, error: null }
        : /must_change|is_/.test(name) ? { data: false, error: null } : { data: ops.includes('single') || ops.includes('maybeSingle') ? null : [], error: null, count: 0 }).then(a, b);
      return (...args) => { ops.push(k); return p; }; } }); return p; };
    const ch = { on() { return ch; }, subscribe() { return ch; }, unsubscribe() {} };
    w.supabase = { createClient: () => ({ from: q, rpc: q, channel: () => ch, removeChannel() {}, auth: { getSession: async () => ({ data: { session } }), signOut: async () => ({}), startAutoRefresh() {}, stopAutoRefresh() {}, onAuthStateChange: f => { setTimeout(() => f('INITIAL_SESSION', session), 0); return { data: { subscription: { unsubscribe() {} } } }; } } }) };
  } }).window;
  await wait(ms); const out = { errs, calls, d: w.document, started: w.__opsStarted === true, invoked: c => calls.includes(c), click: async id => { w.document.getElementById(id).click(); await wait(50); } };
  out.close = () => w.close(); return out;
}
for (const [role, name] of [['', '로그인 화면'], ['admin', '관리자 첫 화면'], ['ta', '조교 첫 화면']]) {
  const b = await boot(role);
  assert.deepEqual(b.errs, [], `${name}에서 오류가 났어요`); assert.ok(b.started, `${name}: 화면 코드가 끝까지 켜지지 않았어요`);
  assert.ok(b.invoked('app_update_check'), `${name}: 업데이트 확인을 부르지 않았어요`);
  if (role) assert.ok(b.d.querySelector('.gnav') && b.d.querySelector('#main')?.textContent.trim(), `${name}이 비어 있어요`); else assert.ok(b.d.getElementById('ph') && b.d.getElementById('pw'), '로그인 칸이 없어요');
  assert.equal(b.d.getElementById('ops-rescue'), null); b.close(); console.log(`✓ ${name}: 오류 0, 업데이트 확인 부름`);
}
{ const b = await boot('', { broken: true, ms: 800 });
  assert.equal(b.started, false); assert.ok(b.d.getElementById('ops-rescue'), '화면 코드가 깨졌는데 구조용 화면이 안 떠요');
  await b.click('ops-rescue-up'); assert.ok(b.invoked('app_update_check')); b.close(); console.log('✓ 화면 코드가 깨져도 업데이트 단추가 나와요'); }
console.log('부팅 검사 통과'); process.exit(0);
