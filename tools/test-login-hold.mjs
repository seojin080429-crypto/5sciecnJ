// 문제은행 로그인·계정 확인 시험 (2026-12-27): node tools/test-login-hold.mjs
// 진짜 화면 파일(bank/*.js)을 jsdom에서 켜고, 가짜 로그인 서버·API로 실제 사고를 그대로 흉내 내요. 진짜 서버에는 연결하지 않아요.
// jsdom이 필요해요: 아무 폴더에서 npm i jsdom 뒤 JSDOM_DIR=/그폴더. 다른 판 시험: BANK_DIR=/경로/bank, 하나만: ONLY=글자
// 가짜 supabase-js는 auth-js 2.120.0 소스(GoTrueClient.ts)의 순서를 따라요: 켤 때 INITIAL_SESSION + SIGNED_IN/TOKEN_REFRESHED, 만료되면 갱신,
// 갱신이 거절되면 로그인을 지우고 SIGNED_OUT, 못 닿으면(AuthRetryableFetchError) 로그인을 남김. 로그인이 없으면 공개 키로 요청이 나감(그래서 빈 화면이 돼요).
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { JSDOM, VirtualConsole } = createRequire(process.env.JSDOM_DIR ? process.env.JSDOM_DIR.replace(/\/?$/, '/') : import.meta.url)('jsdom');
const bank = process.env.BANK_DIR ? process.env.BANK_DIR.replace(/\/?$/, '/') : new URL('../bank/', import.meta.url).pathname;
const FAST = 10;   // 앱 안의 기다리는 시간을 10배 빠르게
const wait = ms => new Promise(r => setTimeout(r, ms));
const KEY = '5cience-bank-auth';

const PEOPLE = {
  t: { id: 't', name: '가짜선생', role: 'admin', active: true, teacher: true },
  a: { id: 'a', name: '가짜조교', role: 'ta', active: true, teacher: false },
  x: { id: 'x', name: '꺼진계정', role: 'ta', active: false, teacher: false },
  s: { id: 's', name: '학생', role: 'student', active: true, teacher: false },
};
function world() {   // 가짜 서버
  const W = { log: [], sessions: new Set(), n: 0, offline: false, hook: null, clientLog: [] };
  W.issue = uid => { const n = ++W.n; W.sessions.add('S' + n); return { access_token: `A:${uid}:S${n}:${n}`, refresh_token: `R:${uid}:S${n}`, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: uid } }; };
  const json = (status, body, head) => ({ status, body: head ? '' : JSON.stringify(body) });
  W.answer = async (method, path, auth, body) => {
    const [, uid, sid] = /^A:/.test(auth) ? auth.split(':') : [];
    if (path.startsWith('/auth/v1/token')) {
      const b = JSON.parse(body || '{}');
      if (b.refresh_token) { const [, u, s] = b.refresh_token.split(':'); return W.sessions.has(s) ? json(200, W.issue(u)) : json(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); }
      const u = b.password === 'ok' ? Object.keys(PEOPLE).find(k => b.email.startsWith({ t: '01011111111', a: '01022222222', x: '01033333333', s: '01044444444' }[k])) : null;
      return u ? json(200, W.issue(u)) : json(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (path.startsWith('/auth/v1/logout')) { W.sessions.delete(sid); return json(204, {}); }
    if (path.startsWith('/auth/v1/user')) return W.sessions.has(sid) ? json(200, { id: uid }) : json(403, { error_code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' });
    if (path.startsWith('/rest/v1/')) {
      const head = method === 'HEAD';
      if (!uid) return json(401, { code: '42501', message: 'permission denied for table ' + path.slice(9) }, head);
      const p = PEOPLE[uid];
      if (path.startsWith('/rest/v1/profiles')) return p ? json(200, p) : json(406, { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object' });
      if (path.includes('must_change_initial_password')) return json(200, uid === 'first');
      if (path.includes('is_materials_teacher')) return json(200, !!p?.teacher);
      if (path.startsWith('/rest/v1/bank_questions')) return { ...json(200, [], head), count: 5 };
      return json(200, path.includes('single=1') ? null : []);
    }
    return json(404, {});
  };
  W.fetch = async (input, init = {}) => {
    const u = new URL(String(input?.url || input)), method = (init.method || 'GET').toUpperCase(), path = u.pathname + u.search;
    const auth = String(init.headers?.Authorization || '').replace('Bearer ', ''), rec = { method, path, anon: !auth.startsWith('A:'), body: init.body }; W.log.push(rec);
    const nth = W.log.filter(x => x.path.split('?')[0] === u.pathname && x.method === method).length;   // 이 요청이 몇 번째인지(한꺼번에 온 요청도 구분)
    await wait(3);
    if (W.offline) { rec.status = 0; throw Object.assign(new TypeError('Load failed'), {}); }
    const h = W.hook && await W.hook(rec, nth);
    const a = h || await W.answer(method, path, auth, init.body); rec.status = a.status;
    return new Response([204, 304].includes(a.status) ? null : a.body, { status: a.status, headers: a.count != null ? { 'x-count': String(a.count) } : {} });
  };
  W.count = (re, st) => W.log.filter(x => re.test(x.path) && (st == null || x.status === st)).length;
  return W;
}
const FUTURE = { status: 401, body: '{"code":"PGRST303","details":null,"hint":null,"message":"JWT issued at future"}' };
const NOCODE = { status: 401, body: '' };

function fakeSupabase(win, W) {   // auth-js 2.120.0 흉내
  return { createClient: (url, key, opt) => {
    const F = opt?.global?.fetch || W.fetch, ls = win.localStorage, subs = [];
    const get = () => JSON.parse(ls.getItem(KEY) || 'null'), put = s => ls.setItem(KEY, JSON.stringify(s));
    const emit = async (ev, s) => { W.clientLog.push(ev); for (const f of subs) { try { await f(ev, s); } catch (e) { W.clientLog.push('콜백 오류 ' + e.message); } } };
    let queue = [], ref = null; const note = (ev, s) => queue ? queue.push([ev, s]) : emit(ev, s);
    const err = async r => { const j = await r.json().catch(() => ({})); return r.status >= 500 ? { name: 'AuthRetryableFetchError', status: r.status, message: 'server' } : { name: j.error_code === 'session_not_found' ? 'AuthSessionMissingError' : 'AuthApiError', status: r.status, code: j.error_code, message: j.msg || '' }; };
    const remove = async () => { ls.removeItem(KEY); await note('SIGNED_OUT', null); };
    const req = async (path, init) => { try { const r = await F(url + path, init); return r.ok ? { data: r.status === 204 ? null : await r.json() } : { error: await err(r) }; } catch (e) { return { error: { name: 'AuthRetryableFetchError', status: 0, message: e.message } }; } };
    const refresh = s => ref ||= (async () => { try {
      const before = s.refresh_token; let r; for (let i = 0; i < 4; i++) { r = await req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: before }) }); if (r.error?.name !== 'AuthRetryableFetchError') break; await wait(20 * 2 ** i); }
      if (r.error) { if (r.error.name !== 'AuthRetryableFetchError' && !(get()?.expires_at * 1000 > Date.now())) await remove(); return { error: r.error }; }
      if (get()?.refresh_token !== before) return { error: { name: 'AuthRefreshDiscardedError' } };
      put(r.data); await note('TOKEN_REFRESHED', r.data); return { data: r.data };
    } finally { ref = null; } })();
    const load = async () => { const s = get(); if (!s) return { data: { session: null }, error: null }; if (s.expires_at * 1000 - Date.now() > 90e3) return { data: { session: s }, error: null };
      const r = await refresh(s); return r.error ? { data: { session: null }, error: r.error } : { data: { session: r.data }, error: null }; };
    const ready = (async () => { await null; const s = get(); if (s) { if (s.expires_at * 1000 - Date.now() <= 90e3) await refresh(s); else note('SIGNED_IN', s); } })();
    ready.then(async () => { const q = queue; queue = null; for (const [e, s] of q) await emit(e, s); });
    const auth = {
      getSession: async () => { await ready; return load(); },
      onAuthStateChange: f => { subs.push(f); ready.then(async () => { const r = await load(); W.clientLog.push('INITIAL_SESSION'); await f('INITIAL_SESSION', r.error ? null : r.data.session); }); return { data: {} }; },
      signInWithPassword: async b => { await ready; const r = await req('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify(b) }); if (r.error) return { data: {}, error: r.error }; put(r.data); await emit('SIGNED_IN', r.data); return { data: r.data, error: null }; },
      signOut: async () => { await ready; const r = await load(); if (r.error && r.error.name !== 'AuthSessionMissingError') { if (r.error.name === 'AuthRetryableFetchError') await remove(); return { error: r.error }; } const t = r.data.session?.access_token; await remove(); if (t) await req('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }); return { error: null }; },
      getUser: async () => { await ready; const r = await load(); if (r.error) return { data: { user: null }, error: r.error }; if (!r.data.session) return { data: { user: null }, error: { name: 'AuthSessionMissingError', status: 400 } };
        const u = await req('/auth/v1/user', { headers: { Authorization: 'Bearer ' + r.data.session.access_token } }); if (u.error?.name === 'AuthSessionMissingError') await remove(); return u.error ? { data: { user: null }, error: u.error } : { data: { user: u.data }, error: null }; },
    };
    const run = async (path, method, body, one) => { const s = (await auth.getSession()).data.session; let r; try { r = await F(`${url}/rest/v1/${path}${one ? '?single=1' : ''}`, { method, body, headers: { apikey: key, Authorization: 'Bearer ' + (s?.access_token || key) } }); } catch (e) { return { data: null, count: null, status: 0, error: { code: '', message: 'TypeError: ' + e.message } }; }
      const t = await r.text(), j = t ? JSON.parse(t) : null; return r.ok ? { data: j, count: +(r.headers.get('x-count') || 0), status: r.status, error: null } : { data: null, count: null, status: r.status, error: j || { message: '' } }; };
    const from = t => { let m = 'GET', body, one = false; const p = new Proxy({}, { get: (_, k) => k === 'then' ? (a, b) => run(t, m, body, one).then(a, b) : (...a) => { if (k === 'select' && a[1]?.head) m = 'HEAD'; if (k === 'update' || k === 'insert' || k === 'upsert') { m = k === 'update' ? 'PATCH' : 'POST'; body = JSON.stringify(a[0]); } if (k === 'single' || k === 'maybeSingle') one = true; return p; } }); return p; };
    W.auth = auth; W.sb = { from }; W.expireAndTick = async () => { const s = get(); s.expires_at = 1; put(s); await auth.getSession(); };
    return { auth, from, rpc: async n => run('rpc/' + n, 'POST', '{}') };
  } };
}
async function open(W, { session = null, hash = '#settings' } = {}) {   // 앱 켜기
  const read = f => readFileSync(bank + f, 'utf8');
  let html = read('index.html').replace(/<link[^>]*>/g, '').replace(/<script src="([^"]+)"><\/script>/g, (_, f) => f.startsWith('vendor/') || f.startsWith('shared/') ? '' : existsSync(bank + f) ? `<script>${read(f).replace(/<\/script/gi, '<\\/script').replace('__BANK_VERSION__', '시험')}</script>` : '');
  const errs = [], vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message));
  const dom = new JSDOM(html, { url: 'https://bank.test/' + hash, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    const st = w.setTimeout.bind(w); w.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / FAST, ...a);
    w.fetch = W.fetch; w.Response = Response; w.matchMedia = () => ({ matches: false, addEventListener() {} }); w.scrollTo = () => {};
    w.__TAURI__ = { core: { invoke: async c => c === 'drive_status' ? { connected: true, email: 'fake@example.com' } : c === 'ai_detect' ? [] : null } };
    if (session) { w.localStorage.setItem(KEY, JSON.stringify(session)); }
    w.supabase = fakeSupabase(w, W);
  } });
  const w = dom.window, d = w.document, q = s => d.querySelector(s);
  const A = { w, q, errs, close: () => w.close(),
    screen: () => q('.shell') ? '화면' : q('#lf') ? '로그인' : q('#hold') ? '연결 중' : '불러오는 중',
    drive: () => /Google Drive \(선생님 PC\)/.test(d.body.textContent), msg: () => q('#err')?.textContent || '', text: () => d.body.textContent.replace(/\s+/g, ' '),
    async until(f, what, ms = 4000) { for (let t = 0; t < ms; t += 10) { if (f()) return; await wait(10); } throw new Error(`기다려도 안 돼요: ${what} (지금 ${A.screen()}: ${A.text().slice(0, 120)})`); },
    async login(phone, pw = 'ok') { q('#ph').value = phone; q('#pw').value = pw; q('#lf').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); } };
  return A;
}
const old = s => ({ ...s, expires_at: 1 });   // 한 시간 넘게 꺼 뒀던 로그인(켤 때 새 토큰을 받아요 = 사고 때와 같음)
const inside = async (A, W, { drive = true } = {}) => { await A.until(() => A.screen() === '화면' && /화면 *시스템/.test(A.text()), '설정 화면'); assert.equal(A.drive(), drive, 'Google Drive 칸'); assert.equal(W.count(/logout/), 0, '로그아웃하면 안 돼요'); };
const settle = () => wait(400);

let failed = 0, ran = 0; const loose = []; process.on('unhandledRejection', e => loose.push(String(e?.message || e))); process.on('uncaughtException', e => loose.push(String(e?.message || e)));
const test = async (name, f) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; ran++; const W = world(), apps = []; try { await f(W, async o => { const a = await open(W, o); apps.push(a); return a; }); for (const a of apps) assert.deepEqual(a.errs, [], '화면 오류'); assert.deepEqual(loose.splice(0), [], '잡히지 않은 오류'); console.log('통과  ' + name); }
  catch (e) { failed++; console.log(`실패  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`); } finally { apps.forEach(a => a.close()); loose.length = 0; } };

await test('보통 켜기: 선생님, Drive 칸 보임, 계정 확인은 한 번', async (W, open) => { const A = await open({ session: W.issue('t') }); await inside(A, W); await settle(); assert.equal(W.count(/profiles/), 1); assert.equal(W.count(/rest/, 401), 0); });
await test('오래 꺼 뒀다 켜기: 새 로그인 받고 바로 들어감', async (W, open) => { const A = await open({ session: old(W.issue('t')) }); await inside(A, W); assert.equal(W.count(/profiles/), 1); });
await test('12-26 22:29 · 12-27 00:47 사고 그대로: 계정 확인 셋 중 둘 401, 하나는 늦게 됨', async (W, open) => {
  W.hook = async (r, n) => { if (/profiles/.test(r.path)) { if (n <= 2) return FUTURE; await wait(60); } };
  const A = await open({ session: old(W.issue('t')) }); await inside(A, W); await settle(); await inside(A, W); assert.equal(W.count(/rest/, 401), 2); assert.equal(W.log.filter(x => x.anon && /rest/.test(x.path)).length, 0, '로그인 없이 나간 요청'); });
await test('같은 사고인데 이유가 안 적힌 401', async (W, open) => { W.hook = async (r, n) => /profiles/.test(r.path) && n <= 2 ? NOCODE : null; const A = await open({ session: old(W.issue('t')) }); await inside(A, W); });
await test('첫 비밀번호 확인이 401', async (W, open) => { W.hook = async (r, n) => /must_change/.test(r.path) && n <= 2 ? NOCODE : null; const A = await open({ session: W.issue('t') }); await inside(A, W); });
await test('선생님인지 확인이 두 번 실패: 숨기지 않고 다시 확인', async (W, open) => { W.hook = async (r, n) => /is_materials/.test(r.path) && n <= 2 ? { status: 503, body: '{"message":"x"}' } : null; const A = await open({ session: W.issue('t') }); await inside(A, W); });
await test('서버 오류(502)가 이어지다 풀림: 화면을 막고 기다림', async (W, open) => { let bad = true; W.hook = async r => bad && /rest/.test(r.path) ? { status: 502, body: '{}' } : null; const A = await open({ session: W.issue('t') });
  await A.until(() => /서버에 연결하고 있어요/.test(A.text()), '연결 중 안내'); assert.equal(A.screen(), '연결 중'); await A.until(() => A.q('#hretry'), '다시 확인 버튼'); bad = false; A.q('#hretry').click(); await inside(A, W); });
await test('인터넷 없이 켜기(로그인 유효) → 인터넷 연결', async (W, open) => { const s = W.issue('t'); W.offline = true; const A = await open({ session: s }); await A.until(() => /서버에 연결하고 있어요/.test(A.text()), '연결 중 안내'); assert.ok(A.w.localStorage.getItem(KEY)); W.offline = false; A.w.dispatchEvent(new A.w.Event('online')); await inside(A, W); });
await test('인터넷 없이 켜기(로그인 갱신 필요) → 인터넷 연결', async (W, open) => { const s = old(W.issue('t')); W.offline = true; const A = await open({ session: s }); await A.until(() => A.screen() === '연결 중', '연결 중'); await settle(); assert.equal(A.screen(), '연결 중'); assert.ok(A.w.localStorage.getItem(KEY)); W.offline = false; await inside(A, W); });
await test('답이 안 오고 매달린 요청: 10초 뒤 다시 확인', async (W, open) => { W.hook = async (r, n) => { if (/profiles/.test(r.path) && n === 1) await wait(6000); }; const A = await open({ session: W.issue('t') }); await inside(A, W); });
await test('기간이 끝난 로그인: 로그인 화면 + 안내, 다시 로그인하면 들어감', async (W, open) => { const s = old(W.issue('t')); W.sessions.clear(); const A = await open({ session: s }); await A.until(() => A.screen() === '로그인', '로그인 화면'); await settle(); assert.equal(A.screen(), '로그인'); assert.match(A.msg(), /로그인이 풀렸어요/); await A.login('01011111111'); await inside(A, W); });
await test('서버가 계속 401이고 로그인 서버도 끝났다고 함: 로그인 화면', async (W, open) => { const s = W.issue('t'); W.sessions.clear(); W.hook = async r => /rest/.test(r.path) ? NOCODE : null; const A = await open({ session: s }); await A.until(() => A.screen() === '로그인', '로그인 화면'); await settle(); assert.equal(A.screen(), '로그인'); assert.match(A.msg(), /로그인이 풀렸어요/); });
await test('서버가 계속 401이지만 로그인은 살아 있음: 로그아웃 안 하고 기다림, 빠져나갈 버튼 있음', async (W, open) => { W.hook = async r => /rest/.test(r.path) ? NOCODE : null; const A = await open({ session: W.issue('t') }); await A.until(() => A.q('#hout'), '다시 로그인하기 버튼'); assert.equal(W.count(/logout/), 0); A.q('#hout').click(); await A.until(() => A.screen() === '로그인', '로그인 화면'); await settle(); assert.equal(A.screen(), '로그인'); });
await test('꺼진 계정: 로그인 화면 + 안내', async (W, open) => { const A = await open({ session: W.issue('x') }); await A.until(() => /쓸 수 없는 계정/.test(A.msg()), '안내'); await settle(); assert.equal(A.screen(), '로그인'); assert.match(A.msg(), /쓸 수 없는 계정/); assert.equal(A.w.localStorage.getItem(KEY), null); });
await test('없는 계정: 로그인 화면 + 안내', async (W, open) => { const A = await open({ session: W.issue('zz') }); await A.until(() => /계정 정보를 찾지 못했어요/.test(A.msg()), '안내'); assert.equal(A.screen(), '로그인'); });
await test('학생 계정으로 로그인: 못 들어감', async (W, open) => { const A = await open(); await A.until(() => A.screen() === '로그인', '로그인 화면'); await A.login('01044444444'); await A.until(() => /쓸 수 없는 계정/.test(A.msg()), '안내'); await settle(); assert.equal(A.screen(), '로그인'); assert.equal(A.q('#go').disabled, false); });
await test('조교 계정: 들어가지고 Drive 칸은 없음', async (W, open) => { const A = await open({ session: W.issue('a') }); await inside(A, W, { drive: false }); assert.match(A.text(), /가짜조교 · 조교/); });
await test('처음 켜기: 넣던 번호가 안 지워짐, 틀린 비밀번호, 맞는 비밀번호', async (W, open) => { const A = await open(); await A.until(() => A.screen() === '로그인', '로그인 화면'); A.q('#ph').value = '010-1111'; await settle(); assert.equal(A.q('#ph').value, '010-1111'); assert.equal(A.msg(), ''); assert.equal(W.count(/rest/), 0);
  await A.login('01011111111', 'no'); await A.until(() => /맞지 않아요/.test(A.msg()), '틀림 안내'); await A.login('01011111111'); await inside(A, W); });
await test('로그인 직후 401 두 번', async (W, open) => { W.hook = async (r, n) => /profiles/.test(r.path) && n <= 2 ? FUTURE : null; const A = await open(); await A.until(() => A.screen() === '로그인', '로그인 화면'); await A.login('01011111111'); await inside(A, W); });
await test('쓰는 중 로그인 갱신: 화면 그대로, 다시 안 그림', async (W, open) => { const A = await open({ session: W.issue('t') }); await inside(A, W); const el = A.q('.shell'), n = W.count(/profiles/); await W.expireAndTick(); await settle(); assert.equal(A.q('.shell'), el); assert.equal(W.count(/profiles/), n); });
await test('쓰는 중 로그인이 끝남(갱신 거절): 로그인 화면', async (W, open) => { const A = await open({ session: W.issue('t') }); await inside(A, W); W.sessions.clear(); await W.expireAndTick(); await A.until(() => A.screen() === '로그인', '로그인 화면'); await settle(); assert.equal(A.screen(), '로그인'); assert.match(A.msg(), /로그인이 풀렸어요/); });
await test('쓰는 중 인터넷이 끊긴 채 로그인 갱신 시각: 화면 그대로', async (W, open) => { const A = await open({ session: W.issue('t') }); await inside(A, W); W.offline = true; await W.expireAndTick(); await settle(); assert.equal(A.screen(), '화면'); assert.ok(A.w.localStorage.getItem(KEY)); W.offline = false; });
await test('쓰는 중 저장된 로그인이 말없이 사라짐: 다음 요청에서 로그인 화면', async (W, open) => { const A = await open({ session: W.issue('t') }); await inside(A, W); A.w.localStorage.removeItem(KEY); A.w.location.hash = '#home'; await A.until(() => A.screen() === '로그인', '로그인 화면'); assert.match(A.msg(), /로그인이 풀렸어요/); });
await test('쓰는 중 저장이 "미래 로그인" 401: 한 번만 저장되고 화면 그대로', async (W, open) => { const A = await open({ session: W.issue('t') }); await inside(A, W); W.hook = async (r, n) => /bank_files/.test(r.path) && r.method === 'POST' && n <= 2 ? FUTURE : null; const r = await W.sb.from('bank_files').upsert({ a: 1 }); assert.equal(r.error, null); assert.deepEqual(W.log.filter(x => /bank_files/.test(x.path) && x.method === 'POST').map(x => [x.status, x.body]), [[401, '{"a":1}'], [401, '{"a":1}'], [200, '{"a":1}']]); assert.equal(A.screen(), '화면'); });
await test('로그아웃 단추: 안내 없이 로그인 화면, 다시 로그인', async (W, open) => { const A = await open({ session: W.issue('t') }); await inside(A, W); A.q('#logout').click(); await A.until(() => A.screen() === '로그인', '로그인 화면'); await settle(); assert.equal(A.msg(), ''); assert.equal(A.screen(), '로그인'); assert.equal(W.count(/logout/), 1); W.log.length = 0; await A.login('01022222222'); await inside(A, W, { drive: false }); });
await test('확인하는 도중에 로그아웃됨: 늦게 온 답이 화면을 그리지 않음', async (W, open) => { W.hook = async (r, n) => { if (/profiles/.test(r.path)) await wait(150); }; const A = await open({ session: W.issue('t') }); await A.until(() => W.count(/profiles/) > 0, '계정 확인 시작'); W.auth.signOut(); await A.until(() => A.screen() === '로그인', '로그인 화면'); await settle(); assert.equal(A.screen(), '로그인'); });
await test('빈 화면 상태에서 로그아웃 단추 (0.2.49까지 안내한 방법)', async (W, open) => { const A = await open({ session: W.issue('t') }); await A.until(() => A.screen() === '화면', '화면'); A.w.localStorage.removeItem(KEY); A.q('#logout').click(); await A.until(() => A.screen() === '로그인', '로그인 화면'); await settle(); assert.equal(A.screen(), '로그인'); await A.login('01011111111'); await A.until(() => A.screen() === '화면' && A.drive(), '다시 들어가고 Drive 칸 보임'); });
console.log(failed ? `${ran}개 중 ${failed}개 실패` : `${ran}개 모두 통과`); process.exit(failed ? 1 : 0);
