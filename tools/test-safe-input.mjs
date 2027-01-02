/* 입력·발송 안전 시험 (2027-01-01 점검에서 고친 것): 진짜 index.html 을 jsdom 으로 켜고 가짜 DB·가짜 발송 서버로 눌러 봐요. 실제로 보내지 않아요. 사람·번호는 모두 가짜.
   JSDOM_DIR=/jsdom이 있는/node_modules node tools/test-safe-input.mjs      (INDEX=/다른/index.html 이면 그 파일을 시험) */
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const { JSDOM, VirtualConsole } = createRequire(path.join(process.env.JSDOM_DIR || '.', 'x.js'))('jsdom');
const html = fs.readFileSync(process.env.INDEX || new URL('../index.html', import.meta.url), 'utf8').replace(/<script src="[^"]*"><\/script>/g, '').replace(/<link rel="(stylesheet|preconnect|manifest)"[^>]*>/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms)), id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let n = 0, bad = 0; const errs = [], ok = (t, v) => { n++; if (!v) bad++; console.log((v ? 'PASS ' : 'FAIL ') + t); };
const DAY = '2026-12-30', R1 = id(501), R2 = id(502), T1 = id(401), T2 = id(402);
function seed() {
  const st = (i, name, x = {}) => ({ id: id(i), name, school: '가나고', grade: '고1', active: true, status: 'active', memo: null, enrolled_on: '2026-01-02', created_at: '2026-01-02T00:00:00Z', ...x });
  const students = [st(11, '가학생'), st(12, '나학생'), st(13, '쉬는이', { status: 'paused', active: false }), st(14, '같은이')];
  const tests = [{ id: T1, title: '시험 하나', answers: ['1', '2', 'X', '물'], kinds: ['mc', 'mc', 'sa', 'sa'], points: [25, 25, 25, 25], bank_items: [] }, { id: T2, title: '시험 둘', answers: ['1', '2'], kinds: ['mc', 'mc'], points: [50, 50], bank_items: [] }];
  return { profiles: [{ id: 'u1', name: '시험 관리자', role: 'admin', active: true, phone: '01000000000' }], branches: [{ id: 'b1', name: '시험지점', sort: 1 }], classes: [{ id: 'c1', branch_id: 'b1', name: '하나반', subject: '통합과학', start_day: '2026-12-01', active: true, sort: 1 }],
    students, student_contacts: [{ student_id: id(11), phone: null, parent_phone: '01000000101' }, { student_id: id(12), phone: null, parent_phone: '01000000102' }, { student_id: id(13), phone: null, parent_phone: null }, { student_id: id(14), phone: null, parent_phone: '01000000104' }],
    enrollments: [id(11), id(12)].map(s => ({ class_id: 'c1', student_id: s })), tests,
    rounds: [{ id: R1, class_id: 'c1', test_id: T1, round_no: 1, held_on: DAY }, { id: R2, class_id: 'c1', test_id: T2, round_no: 2, held_on: DAY }],
    results: [[R1, 11, 100, 'a'], [R1, 12, 75, 'b'], [R2, 11, 50, 'c'], [R2, 12, 0, 'd']].map(([round_id, s, score, t]) => ({ round_id, student_id: id(s), answers: round_id === R1 ? ['1', '2', 'X', '물'] : ['1', ''], absent: false, correct: 1, score, report_token: t.repeat(8) + '-0000-4000-8000-000000000000' })),
    weekly_reports: [], monthly_reports: [], message_log: [], app_settings: [], lesson_logs: [] };
}
const KEY = { students: ['id'], student_contacts: ['student_id'], results: ['round_id', 'student_id'], enrollments: ['class_id', 'student_id'], weekly_reports: ['class_id', 'student_id', 'day'], monthly_reports: ['class_id', 'student_id', 'month'], lesson_logs: ['class_id', 'day'] };
async function open(hash, { update = null, hook = {}, send = null, templates = [], status = null, rpc = {} } = {}) {
  const db = seed(), log = [], sends = [], confirms = [], invokes = [], ctl = { confirm: false, hook, send, update, install: null }; let seq = 900;
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented|Could not load/.test(e.message)) errs.push(e.detail?.stack || e.message); });
  const rel = (name, r) => name === 'enrollments' ? { ...r, students: db.students.find(s => s.id === r.student_id) } : name === 'rounds' ? { ...r, tests: db.tests.find(t => t.id === r.test_id) } : { ...r };
  async function run(name, ops) {
    const get = k => ops.find(o => o[0] === k), w = get('insert') || get('upsert'), up = get('update'), T = (db[name] ||= []), K = KEY[name] || ['id'];
    log.push([name, ops.map(o => o[0]).join('.')]);
    const h = await ctl.hook[name]?.(ops, db); if (h?.error) return { data: null, error: h.error };
    const match = r => ops.every(([k, a, b]) => k === 'eq' ? String(r[a]) === String(b) : k === 'in' ? b.map(String).includes(String(r[a])) : k === 'gte' ? r[a] >= b : k === 'lte' ? r[a] <= b : k === 'lt' ? r[a] < b : true);
    let rows;
    if (w) rows = [].concat(w[1]).flatMap(x => { const old = w[0] === 'upsert' && T.find(r => K.every(k => r[k] === x[k])); if (old) { if (w[2]?.ignoreDuplicates) return []; Object.assign(old, x); return [old]; }
      const r = { ...(K[0] === 'id' || /_reports$/.test(name) ? { id: id(++seq) } : {}), ...(/_reports$/.test(name) ? { token: 'e'.repeat(8) + '-0000-4000-8000-' + String(seq).padStart(12, '0') } : {}), ...(name === 'message_log' ? { sent_at: new Date().toISOString() } : {}), ...(name === 'students' ? { active: true, status: 'active' } : {}), ...x }; T.push(r); return [r]; });
    else if (up) { rows = T.filter(match); rows.forEach(r => Object.assign(r, up[1])); }
    else if (get('delete')) { rows = T.filter(match); db[name] = T.filter(r => !rows.includes(r)); }
    else rows = T.filter(match);
    rows = rows.map(r => rel(name, r)); if (h?.after) await h.after();
    return get('single') || get('maybeSingle') ? { data: rows[0] || null, error: null } : { data: rows, error: null, count: rows.length };
  }
  const w = new JSDOM(html, { url: 'http://tauri.localhost/' + hash, runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true, beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.AbortSignal.timeout = () => undefined;
    if (!w.crypto.randomUUID) w.crypto.randomUUID = () => id(++seq);
    /* jsdom 은 form.칸이름 을 몰라서 브라우저처럼 만들어 줘요 */
    for (const k of ['name', 'phone', 'parent_phone', 'school', 'grade', 'memo', 'enrolled_on', 'parent_name', 'parent_relation', 'test', 'day', 'v']) { const own = Object.getOwnPropertyDescriptor(w.HTMLFormElement.prototype, k); Object.defineProperty(w.HTMLFormElement.prototype, k, { configurable: true, get() { return this.elements.namedItem(k) || own?.get?.call(this); } }); }
    w.localStorage.setItem('5cience-tour-asked', '1'); w.confirm = t => { confirms.push(t); return ctl.confirm; };
    w.addEventListener('unhandledrejection', e => errs.push(String(e.reason?.stack || e.reason)));
    w.fetch = async (u, o = {}) => { const p = String(u).replace(/^https?:\/\/[^/]+/, ''), R = (s, j) => ({ ok: s < 400, status: s, json: async () => j, text: async () => JSON.stringify(j) });
      if (p === '/health') return R(200, { ready: true, sender: '021-****-4567', alimtalk: true }); if (p === '/templates') return R(200, { templates }); if (p.startsWith('/status')) return R(200, { messages: status ? status(sends, p.split('groupId=')[1]) : [] });
      if (p === '/send') { const b = JSON.parse(o.body); sends.push(b); if (ctl.send) return ctl.send(b, R); return R(200, { groupId: 'G1', results: b.messages.map((m, i) => ({ ref: m.ref, ok: true, messageId: 'M' + i })) }); }
      return R(404, {}); };
    w.__TAURI__ = { core: { invoke: async c => { invokes.push(c); return c === 'app_version' ? '0.0.1' : c === 'app_update_check' ? ctl.update : c === 'app_update_install' ? new Promise((_, no) => { ctl.install = no; }) : null; } }, event: { listen: async () => () => {} } };
    const mk = isRpc => name => { const ops = []; const p = new Proxy(function () {}, { get(_, k) { if (k === 'then') return (a, b) => (isRpc ? Promise.resolve({ data: rpc[name] ?? false, error: null }) : run(name, ops)).then(a, b); return (...x) => { ops.push([k, ...x]); return p; }; } }); return p; };
    const s = { user: { id: 'u1' }, access_token: 'x' }, ch = { on() { return ch; }, subscribe() { return ch; }, unsubscribe() {} };
    w.supabase = { createClient: () => ({ from: mk(false), rpc: mk(true), channel: () => ch, removeChannel() {}, auth: { getSession: async () => ({ data: { session: s } }), refreshSession: async () => ({ data: { session: s } }), signOut: async () => ({}), startAutoRefresh() {}, stopAutoRefresh() {}, onAuthStateChange: f => { setTimeout(() => f('INITIAL_SESSION', s), 0); return { data: { subscription: { unsubscribe() {} } } }; } } }) };
  } }).window;
  await sleep(700); const d = w.document, $ = x => d.querySelector(x);
  const fire = (el, type, k = 'Event') => el.dispatchEvent(new w[k](type, { bubbles: true, cancelable: true }));
  return { w, d, $, db, log, sends, confirms, invokes, ctl, fire, text: el => (el?.textContent || '').replace(/\s+/g, ' ').trim(),
    type: (el, v) => { el.value = v; fire(el, 'input'); }, go: async h => { w.location.hash = h; await sleep(250); }, toasts: () => [...d.querySelectorAll('.toast')].map(x => x.textContent).join(' | '), close: () => w.close() };
}

/* 1·4. 성적 입력 */
{ const s = await open('#grades/r/' + R1), row = i => s.$(`tr[data-id="${id(i)}"]`), sa = i => row(i).querySelector('[data-sa]');
  ok('정답이 X인 문항: 저장된 X(맞음)가 O로 보임', sa(11)?.value === 'OO');
  s.type(sa(11), 'XO'); ok('틀림(X)으로 적으면 오답으로 채점', s.text(row(11).querySelector('[data-c]')) === '3/4' && s.text(row(11).querySelector('[data-s]')) === '75');
  await s.go('#grades/c1'); ok('저장 전에 메뉴를 옮기면 물어봄, 취소하면 그대로', s.confirms.length === 1 && s.w.location.hash === '#grades/r/' + R1 && sa(11)?.value === 'XO');
  await s.go('#grades/c1'); ok('두 번째에도 또 물어봄', s.confirms.length === 2 && !!row(11));
  ok('창을 닫으려 해도 막음', !s.w.dispatchEvent(new s.w.Event('beforeunload', { cancelable: true })));
  let free; s.ctl.hook.results = ops => ops.some(o => o[0] === 'upsert') ? new Promise(r => { free = () => r(null); }) : null;
  s.$('#rsave').click(); await sleep(50); s.type(sa(12), 'O.'); await s.go('#home'); ok('저장하는 중에는 못 옮김', s.w.location.hash === '#grades/r/' + R1); free(); await sleep(100);
  ok('틀림은 ✗ 로 저장(정답 X 와 구분)', s.db.results.find(r => r.round_id === R1 && r.student_id === id(11)).answers[2] === '✗');
  await s.go('#home'); ok('저장하는 동안 고친 줄은 아직 저장 안 됨으로 남음', s.confirms.length === 3);
  s.ctl.hook = {}; s.$('#rsave').click(); await sleep(100); await s.go('#grades/c1'); ok('저장한 뒤에는 묻지 않고 옮김', s.confirms.length === 3 && s.w.location.hash === '#grades/c1');
  const t = s.db.tests[0], g = (o, a) => s.w.eval(`JSON.stringify(saFix(${JSON.stringify(o.n)}, ${JSON.stringify(a)}, ${JSON.stringify(o.o)}))`);
  ok('정답을 고쳐 다시 채점: X(맞음)·✗(틀림)이 뒤집히지 않음', g({ n: t }, ['1', '2', 'X', 'X']) === '["1","2","X","X"]' && g({ n: t, o: t }, ['1', '2', '✗', '물']) === '["1","2","✗","물"]'
    && g({ n: { ...t, answers: ['1', '2', 'O', '물'] }, o: t }, ['1', '2', 'X', '물']) === '["1","2","O","물"]' && g({ n: t, o: { ...t, answers: ['1', '2', 'O', '물'] } }, ['1', '2', 'X', '물']) === '["1","2","✗","물"]'); s.close(); }

/* 2. 업데이트 */
{ const s = await open('#grades/r/' + R1, { update: { version: '9.9.9', current: '0.0.1', notes: '시험' } }); await sleep(1300);
  ok('일하는 중에는 업데이트 창이 저절로 안 뜨고 위쪽 표시만', !s.$('.modal-veil') && /9\.9\.9/.test(s.text(s.$('.gnav-upd'))) && /새 버전/.test(s.toasts()));
  s.type(s.$('[data-sa]'), 'OX'); s.$('.gnav-upd').click(); await sleep(30); ok('저장 안 한 것이 있으면 업데이트를 안 시작함', !s.$('.modal-veil') && /먼저 저장/.test(s.toasts()));
  s.$('#rsave').click(); await sleep(100); s.$('.gnav-upd').click(); await sleep(30); s.fire(s.$('.modal-veil form'), 'submit'); await sleep(50);
  const e = new s.w.KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }); s.$('[data-ans]').dispatchEvent(e);
  ok('받는 동안 화면과 키 입력을 막음', s.invokes.includes('app_update_install') && !!s.$('.modal-veil [role=alertdialog]') && e.defaultPrevented);
  s.ctl.install('실패 안내'); await sleep(50); const e2 = new s.w.KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }); s.$('[data-ans]').dispatchEvent(e2);
  ok('실패하면 막은 것이 걷히고 이유를 알림', !s.$('.modal-veil') && !e2.defaultPrevented && /실패 안내/.test(s.toasts())); s.close(); }

/* 5·6. 발송 */
const ready = async s => { await sleep(500); return s.$('#nsend'); };
const press = async s => { s.$('#nsend').click(); await sleep(50); const f = s.$('.modal-veil form'); if (!f) return null; const t = s.text(f); s.fire(f, 'submit'); await sleep(200); return t; };
{ const s = await open('#sms/' + R1), b = await ready(s); ok('점수가 다 오면 보내기가 열림', !b.disabled);
  ok('회차에서 들어오면 종합 리포트에 그 시험이 골라져 있음', s.$('#tpls [data-t=combo]').classList.contains('on') && s.$('[data-k=cround]').value === R1 && s.$('[data-k=day]').value === DAY);
  ok('문자로만 가던 두 가지는 목록에 없음', !s.$('#tpls [data-t=monthly]') && !s.$('#tpls [data-t=test]'));
  let free; s.ctl.hook.results = ops => ops.some(o => o[0] === 'eq' && o[2] === R1) ? new Promise(r => { free = () => r(null); }) : null;
  const sel = s.$('[data-k=cround]'); sel.value = R2; s.fire(sel, 'input'); await sleep(200); sel.value = R1; s.$('[data-k=cround]').value = R1; s.fire(s.$('[data-k=cround]'), 'input'); await sleep(50);
  ok('불러오는 동안 보내기 잠금', b.disabled); const s2 = s.$('[data-k=cround]'); s2.value = R2; s.fire(s2, 'input'); await sleep(50); free(); await sleep(300);
  await press(s); const txt = s.sends[0]?.messages.map(m => m.text).join('\n') || '';
  ok('회차를 빨리 바꿔도 마지막에 고른 회차 점수만 감', /복습 테스트: 50점/.test(txt) && !/복습 테스트: (75|100)점/.test(txt));
  ok('받는 글의 링크가 비어 있지 않음', /\?w=eeeeeeee-/.test(txt) && !/…/.test(txt)); ok('기록은 사람마다 한 줄', s.db.message_log.length === 2); s.close(); }
{ const s = await open('#sms/' + R1, { hook: { weekly_reports: ops => ops.some(o => o[0] === 'upsert') ? { error: { message: '거절' } } : null, results: (_, db) => { db.results.forEach(r => { r.report_token = undefined; }); } } }); await ready(s);
  s.$('#nsend').click(); await sleep(50);
  ok('링크를 못 만든 학생이 있으면 묻지도 보내지도 않음', !s.$('.modal-veil') && !s.sends.length && /링크를 만들지 못했어요/.test(s.toasts())); s.close(); }
{ const s = await open('#sms/' + R1); await ready(s);   // 회차를 불러오는 중에 반을 바꿈: 앞 조회가 끝나도 새 반이 다 올 때까지 잠겨 있어야 해요
  s.db.classes.push({ ...s.db.classes[0], id: 'c2', name: '둘반' }); s.db.enrollments.push({ class_id: 'c2', student_id: id(14) }); s.w.eval("CLASSES.push({ ...CLASSES[0], id: 'c2', name: '둘반' }); pickStudents = async () => ({ cls: 'c2', ids: ['" + id(14) + "'] })");
  let f1, f2, f3; s.ctl.hook = { results: () => new Promise(r => { f1 = () => r(null); }), enrollments: () => new Promise(r => { f2 = () => r(null); }), student_contacts: () => new Promise(r => { f3 = () => r(null); }) };
  const sel = s.$('[data-k=cround]'); sel.value = R2; s.fire(sel, 'input'); await sleep(40); s.$('#pkbtn').click(); await sleep(40); f1(); await sleep(150); const a1 = s.$('#nsend').disabled && !/가학생/.test(s.text(s.$('#nlist')));
  s.$('#tpls [data-t=notice]').click(); await sleep(40); f2?.(); await sleep(150); const a2 = s.$('#nsend').disabled; f3?.(); await sleep(80); f2?.(); await sleep(80); f3?.(); await sleep(300);
  ok('반을 바꾸는 동안은 앞 조회가 끝나도 잠겨 있음', a1 && a2); ok('다 오면 새 반 학생만', /같은이/.test(s.text(s.$('#nlist'))) && !/가학생|나학생/.test(s.text(s.$('#nlist'))) && !s.$('#nsend').disabled); s.close(); }
{ const s = await open('#sms/' + R1); await ready(s); s.ctl.hook.results = () => ({ error: { message: '끊김' } });
  const sel = s.$('[data-k=cround]'); sel.value = R2; s.fire(sel, 'input'); await sleep(200); ok('점수를 못 불러오면 보내기를 잠그고 이유를 보임', s.$('#nsend').disabled && /끊김/.test(s.text(s.$('#sbhelp')))); s.close(); }
{ const s = await open('#sms/' + R1); await ready(s); s.ctl.send = async () => { throw new TypeError('network'); };
  await press(s); ok('답을 못 받으면 실패가 아니라 확인 못 함', /확인하지 못했어요/.test(s.text(s.$('.modal-veil'))) && /보냈는지 확인 못 함/.test(s.text(s.$('#nlist'))) && !s.db.message_log.length);
  s.$('.modal-veil [data-x]').click(); await sleep(20);
  s.ctl.send = (b, R) => R(200, { groupId: null, results: b.messages.map((m, i) => ({ ref: m.ref, ok: true, dup: true, messageId: 'M' + i, groupId: 'G0' })) });
  const q = await press(s); ok('다시 누르면 두 번 갈 수 있다고 먼저 알림', /2건은 조금 전에 보냈는지 확인하지 못했어요/.test(q || ''));
  ok('이미 간 것이면 기록은 한 번, 원래 묶음 번호로', s.db.message_log.length === 2 && s.db.message_log.every(x => x.group_id === 'G0') && /다시 안 보냄/.test(s.toasts()));
  await press(s); ok('또 눌러도 기록이 늘지 않음', s.db.message_log.length === 2); s.close(); }

/* 배운 내용 자동저장: 적고 바로 날짜·반을 바꿔도 다른 수업 기록을 덮지 않아야 해요 (2027-01-02 감사) */
{ const D2 = '2026-12-23', s = await open('#sms/' + R1); await ready(s);
  const log = (d, c = 'c1') => s.db.lesson_logs.filter(x => x.class_id === c && x.day === d), day = d => { const e = s.$('[data-k=day]'); e.value = d; s.fire(e, 'input'); };
  s.db.lesson_logs.push({ class_id: 'c1', day: D2, learned: '둘째 날 원래 내용', test_level: 'hard' });
  s.type(s.$('[data-k=content]'), '첫날 내용'); day(D2); await sleep(900);
  ok('배운 내용: 적고 바로 날짜를 바꿔도 적은 날에 저장', log(DAY)[0]?.learned === '첫날 내용'); ok('배운 내용: 바꾼 날의 원래 기록은 그대로', log(D2).length === 1 && log(D2)[0].learned === '둘째 날 원래 내용' && log(D2)[0].test_level === 'hard' && s.$('[data-k=content]').value === '둘째 날 원래 내용');
  s.type(s.$('[data-k=content]'), '둘째 날 고침'); day(DAY); await sleep(200); s.type(s.$('[data-k=content]'), '첫날 고침'); await sleep(900);
  ok('배운 내용: 두 날을 잇달아 고쳐도 둘 다 저장', log(D2)[0].learned === '둘째 날 고침' && log(DAY)[0].learned === '첫날 고침');
  let free; s.ctl.hook.lesson_logs = ops => ops.some(o => o[0] === 'upsert') ? null : new Promise(r => { free = () => r(null); }); day(D2); await sleep(50); s.type(s.$('[data-k=content]'), '불러오는 중에 적음'); await sleep(900);
  ok('배운 내용: 불러오는 중에는 저장하지 않음', log(D2)[0].learned === '둘째 날 고침'); free(); await sleep(200); ok('배운 내용: 다 오면 그 날 기록이 보임', s.$('[data-k=content]').value === '둘째 날 고침');
  s.ctl.hook.lesson_logs = ops => ops.some(o => o[0] === 'upsert') ? null : { error: { message: '기록 끊김' } }; day(DAY); await sleep(200); s.type(s.$('[data-k=content]'), '못 불러온 채 적음'); await sleep(900);
  ok('배운 내용: 못 불러오면 칸도 잠김', s.$('[data-k=content]').disabled);
  ok('배운 내용: 못 불러오면 보내기를 잠그고 원래 기록을 안 덮음', log(DAY)[0].learned === '첫날 고침' && s.$('#nsend').disabled && /기록 끊김/.test(s.toasts())); s.close(); }

{ const D2 = '2026-12-23', s = await open('#sms/' + R1); await ready(s);   // 수업 기록은 왔는데 출결만 늦게 올 때, 저장이 늦을 때
  const log = d => s.db.lesson_logs.filter(x => x.day === d), day = d => { const e = s.$('[data-k=day]'); e.value = d; s.fire(e, 'input'); }, C = () => s.$('[data-k=content]');
  s.db.lesson_logs.push({ class_id: 'c1', day: D2, learned: '원래 내용', test_level: 'hard' }); s.type(C(), '첫날'); await sleep(900);
  let free; s.ctl.hook.attendance = () => new Promise(r => { free = () => r(null); }); day(D2); await sleep(150); const locked = C().disabled && s.$('[data-k=level]').disabled; s.type(C(), '앞 화면 글에 더 적음'); await sleep(900);
  ok('배운 내용: 출결만 늦을 때도 칸을 잠그고 저장 안 함', locked && log(D2)[0].learned === '원래 내용'); free(); await sleep(200);
  ok('배운 내용: 다 오면 칸이 열리고 그 날 기록이 보임', !C().disabled && !s.$('[data-k=level]').disabled && C().value === '원래 내용' && log(D2)[0].test_level === 'hard'); s.ctl.hook.attendance = null;
  let put; s.ctl.hook.lesson_logs = ops => ops.some(o => o[0] === 'upsert') ? new Promise(r => { put = () => r(null); }) : null; s.type(C(), '늦게 저장됨'); await sleep(800); day(DAY); await sleep(60); day(D2); await sleep(150);
  const wait = C().disabled; put(); s.ctl.hook.lesson_logs = null; await sleep(400); ok('배운 내용: 저장이 늦어도 기다렸다가 새 내용으로 다시 부름', wait && C().value === '늦게 저장됨' && log(D2)[0].learned === '늦게 저장됨' && log(DAY)[0].learned === '첫날');
  s.type(C(), '하나'); await sleep(800); s.type(C(), '둘'); await sleep(900); ok('배운 내용: 잇달아 고치면 마지막 것이 남음', log(D2)[0].learned === '둘'); s.close(); }

{ const B = '2026-12-23', E = '2026-12-16', s = await open('#sms/' + R1); await ready(s);   // 저장이 늦는 동안 B → E → B, E 조회도 늦게 (감사 3차)
  const log = d => s.db.lesson_logs.find(x => x.day === d), day = d => { const e = s.$('[data-k=day]'); e.value = d; s.fire(e, 'input'); }, C = () => s.$('[data-k=content]'), now = () => C().value + '/' + s.$('[data-k=level]').value;
  s.db.lesson_logs.push({ class_id: 'c1', day: B, learned: 'B 내용', test_level: 'hard' }, { class_id: 'c1', day: E, learned: 'E 내용', test_level: 'easy' });
  let put, got = []; s.ctl.hook.lesson_logs = ops => new Promise(r => { if (ops.some(o => o[0] === 'upsert')) put = () => r(null); else got.push(() => r(null)); });
  s.type(C(), '첫날 씀'); day(B); await sleep(60); const lock1 = C().disabled; day(E); await sleep(60); put(); await sleep(80); day(B); await sleep(60); s.type(C(), '사이에 적음'); await sleep(800);
  while (got.length) { got.shift()(); await sleep(120); } await sleep(200);
  ok('배운 내용: 저장·조회가 늦을 때 B→E→B로 바꿔도 B 기록이 보임', lock1 && now() === 'B 내용/hard' && !C().disabled);
  s.ctl.hook.lesson_logs = null; s.type(C(), 'B 고침'); await sleep(900);
  ok('배운 내용: 그 뒤 고쳐도 세 날 기록이 안 섞임', log(B).learned === 'B 고침' && log(B).test_level === 'hard' && log(E).learned === 'E 내용' && log(E).test_level === 'easy' && log(DAY).learned === '첫날 씀');
  for (let k = 0; k < 40; k++) { day([B, E, DAY][(k * 7 + (k >> 2)) % 3]); await sleep((k * 13) % 45); } day(E); await sleep(500);
  ok('배운 내용: 날짜를 40번 빠르게 바꿔도 기록이 그대로', now() === 'E 내용/easy' && log(B).learned === 'B 고침' && log(E).learned === 'E 내용' && log(DAY).learned === '첫날 씀'); s.close(); }

{ const s = await open('#sms/' + R1); await ready(s); const C = () => s.$('[data-k=content]'), L = () => s.db.lesson_logs[0];   // 다른 템플릿의 내용이 수업 기록에 들어가지 않기 (감사 4차)
  s.type(C(), '수업 내용'); await sleep(900); s.$('#tpls [data-t=clinic]').click(); await sleep(300); s.type(C(), '클리닉 안내 글'); await sleep(900); s.$('#tpls [data-t=combo]').click(); await sleep(400);
  const lv = s.$('[data-k=level]'); const seen = C().value; lv.value = 'hard'; s.fire(lv, 'input'); await sleep(900);
  ok('배운 내용: 클리닉 안내를 쓰고 돌아와 난이도를 바꿔도 그대로', seen === '수업 내용' && s.db.lesson_logs.length === 1 && L().learned === '수업 내용' && L().test_level === 'hard');
  s.type(C(), '바로 넘어감'); s.$('#tpls [data-t=notice]').click(); await sleep(100); s.$('#tpls [data-t=combo]').click(); await sleep(500); ok('배운 내용: 적고 바로 템플릿을 바꿨다 와도 남음', C().value === '바로 넘어감' && L().learned === '바로 넘어감'); s.close(); }
{ const J = '2027-01-09', s = await open('#sms/' + R1); await ready(s);   // 한마디: 달을 바꿔 불러오는 중에는 못 고침
  const m = s.$('input[name=nlink][value=month]'); m.checked = true; s.fire(m, 'change'); await sleep(300); const cmt = () => s.$('.nrow [data-a=cmt]'), rows = mo => s.db.monthly_reports.filter(x => x.month === mo), put = async v => { s.$('.modal-veil textarea').value = v; s.$('.modal-veil .btn.solid').click(); await sleep(200); };
  cmt().click(); await sleep(50); await put('12월 한마디'); ok('한마디: 그 달 한 명에게만 저장', rows('2026-12-01').filter(x => x.comment === '12월 한마디').length === 1);
  let free = []; s.ctl.hook.monthly_reports = () => new Promise(r => free.push(() => r(null))); const d = s.$('[data-k=day]'); d.value = J; s.fire(d, 'input'); await sleep(50); cmt()?.click(); await sleep(50); const blocked = !s.$('.modal-veil'); s.$('.nrow [data-a=memo]').click(); await sleep(50);
  ok('한마디·특이사항: 불러오는 중에는 안 열림', blocked && !s.$('.modal-veil') && /불러오는 중/.test(s.toasts())); while (free.length) { free.shift()(); await sleep(80); } s.ctl.hook.monthly_reports = null; await sleep(300);
  cmt().click(); await sleep(50); const empty = s.$('.modal-veil textarea').value === ''; await put('1월 한마디');
  ok('한마디: 두 달 기록이 안 섞임', empty && rows('2026-12-01').filter(x => x.comment === '12월 한마디').length === 1 && rows('2027-01-01').filter(x => x.comment === '1월 한마디').length === 1 && !rows('2026-12-01').some(x => x.comment === '1월 한마디')); s.close(); }

/* 카톡이 안 가면 문자로 대신 보내지 않고 '안 보내짐'으로만 (2027-01-02) */
const vars = (c, ...n) => ({ content: c, variables: n.map(x => `#{${x}}`) });
const KTPL = [{ templateId: 'K1', name: '공지사항', ...vars('[#{지점}] [#{수업명}] 공지사항\n#{학생명} 학생\n■ 제목: #{제목}\n■ 공지 내용\n#{공지내용}', '지점', '수업명', '학생명', '제목', '공지내용') },
  { templateId: 'K2', name: '클리닉 참여 투표', ...vars('[#{지점}] [#{수업명}] 클리닉 참여 투표\n#{학생명} 학생, #{클리닉날짜}\n#{시간대}', '지점', '수업명', '학생명', '클리닉날짜', '시간대') }];
const failFor = who => sends => sends.flatMap(b => b.messages.map((m, i) => ({ ref: m.ref, messageId: 'M' + i, ...(m.ref.startsWith(who) ? { state: 'failed', statusMessage: '카카오톡 미사용자' } : { state: 'delivered', statusMessage: '도착' }) })));
{ const s = await open('#sms/' + R1, { templates: KTPL, status: failFor(id(12)) }); await ready(s); s.$('#tpls [data-t=notice]').click(); await sleep(300);
  s.type(s.$('[data-k=subject]'), '일정'); s.type(s.$('[data-k=text]'), '휴강'); await sleep(50); ok('카톡: 문자로 대신 안 보낸다고 적힘', /문자로 대신 보내지 않고/.test(s.text(s.$('#sbhelp'))) && !s.$('#sbfail'));
  const q = await press(s); ok('카톡: 보내기 전에도 알림', /문자로 대신 가지 않고/.test(q || '') && s.sends.length === 1 && s.sends[0].channel === 'ata');
  s.$('#nchk').click(); await sleep(200); const row = nm => s.text([...s.d.querySelectorAll('.nrow')].find(r => r.textContent.includes(nm)));
  ok('카톡: 안 간 사람은 안 보내짐과 까닭, 간 사람은 도착', /안 보내짐 · 카카오톡 미사용자/.test(row('나학생')) && /도착/.test(row('가학생')) && !/안 보내짐/.test(row('가학생')));
  ok('카톡: 이름이 모여서 뜨고 문자는 안 나감', /안 보내진 것 1건: 나학생\(학부모\)/.test(s.text(s.$('#sbfail'))) && /안 보내진 것이 1건/.test(s.toasts()) && s.sends.length === 1);
  ok('카톡: 기록도 실패로', s.db.message_log.map(x => x.status).sort().join() === 'delivered,failed');
  s.$('#tpls [data-t=hw]').click(); await sleep(400); ok('카톡: 다른 템플릿으로 바꾸면 모음 글은 안 보임', !s.$('#sbfail')); s.close(); }
{ const day = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), links = [[11, '가학생'], [12, '나학생']].map(([i, name]) => ({ student_id: id(i), name, token: 't' + i }));
  const s = await open('#clinic', { templates: KTPL, status: failFor(id(12)), rpc: { clinic_vote_links: links } }); s.db.clinic_sessions = [{ id: id(701), class_id: 'c1', day, start_time: '14:00:00', end_time: '16:00:00', title: '클리닉' }];
  await sleep(200); s.$('#cvotes').click(); await sleep(150); s.$('.modal-veil [name=day]').value = day; s.$('[data-send]').click(); await sleep(300);
  ok('클리닉 투표: 알림톡이고 문자로 대신 안 보낸다고 적힘', /알림톡 2건/.test(s.text(s.$('[data-info]'))) && /문자로 대신 보내지 않고/.test(s.text(s.$('[data-info]'))) && !s.text(s.$('[data-fail]')));
  s.ctl.hook.message_log = ops => ops.some(o => o[0] === 'insert') ? { error: { message: '저장 거절' } } : null; s.ctl.send = (b, R) => R(200, { groupId: 'G0', results: b.messages.map((m, i) => i ? { ref: m.ref, ok: false, statusMessage: '접수 거절' } : { ref: m.ref, ok: true, messageId: 'Z0' }) });
  s.$('[data-go]').click(); await sleep(50); s.fire([...s.d.querySelectorAll('.modal-veil form')].at(-1), 'submit'); await sleep(300); ok('클리닉 투표: 바로 거절된 사람 이름과 기록 저장 실패를 알림', /안 보내짐: 나학생\(학부모\)/.test(s.text(s.$('[data-res]'))) && /기록을 저장하지 못했어요/.test(s.toasts()));
  const again = async () => { s.$('[data-go]').click(); await sleep(50); s.fire([...s.d.querySelectorAll('.modal-veil form')].at(-1), 'submit'); await sleep(300); return s.text(s.$('[data-res]')); };
  s.ctl.hook = {}; s.ctl.send = (b, R) => R(200, { groupId: null, results: b.messages.map((m, i) => i ? { ref: m.ref, ok: false, unknown: true, statusMessage: '모름' } : { ref: m.ref, ok: true, dup: true, messageId: 'Z9', groupId: 'GOLD' }) });
  const u1 = await again(), u2 = await again(); ok('클리닉 투표: 모르는 것은 안 보내짐이 아니라 확인 못 함', /확인 못 함[^·]*나학생\(학부모\)/.test(u1) && !/안 보내짐|실패/.test(u1 + u2)); ok('클리닉 투표: 조금 전에 보낸 것은 원래 묶음 번호로 한 번만 기록', s.db.message_log.length === 1 && s.db.message_log[0].group_id === 'GOLD'); s.db.message_log.length = 0;
  let once = 1; s.ctl.hook.message_log = ops => ops.some(o => o[0] === 'insert') && once-- > 0 ? { error: { message: '칸 없음' } } : null; s.ctl.send = null; s.d.querySelectorAll('.toast').forEach(x => x.remove()); await again(); ok('클리닉 투표: 간단한 기록만 남아도 알림', s.db.message_log.length === 2 && /결과 확인용 기록/.test(s.toasts())); s.db.message_log.length = 0;
  s.ctl.hook = {}; s.ctl.send = null; s.sends.length = 0;
  s.$('[data-go]').click(); await sleep(50); s.fire([...s.d.querySelectorAll('.modal-veil form')].at(-1), 'submit'); await sleep(300); ok('클리닉 투표: 알림톡으로 보냄', s.sends.length === 1 && s.sends[0].channel === 'ata' && s.db.message_log.length === 2);
  s.$('[data-send]').click(); await sleep(300); ok('클리닉 투표: 다시 열면 안 보내진 이름이 뜸', /안 보내진 것 1건: 나학생\(학부모\)/.test(s.text(s.$('[data-fail]'))) && s.db.message_log.map(x => x.status).sort().join() === 'delivered,failed'); s.close(); }

{ let st2 = 0; const s = await open('#sms/' + R1, { templates: KTPL, status: (sends, g) => { if (st2 === 1) throw new Error('잠깐 끊김'); return g === 'GA' ? sends[0].messages.map((m, i) => ({ ref: m.ref, messageId: 'A' + i, state: 'delivered', statusMessage: '도착' })) : []; } }); await ready(s); s.$('#tpls [data-t=notice]').click(); await sleep(300);
  s.type(s.$('[data-k=subject]'), '일정'); s.type(s.$('[data-k=text]'), '휴강'); s.ctl.send = (b, R) => R(200, { groupId: 'GA', results: b.messages.map((m, i) => ({ ref: m.ref, ok: true, messageId: 'A' + i })) }); await press(s);
  const timers = [], real = s.w.setTimeout; s.w.setTimeout = (f, ms, ...a) => ms >= 20000 ? (timers.push(f), 0) : real.call(s.w, f, ms, ...a);
  s.type(s.$('[data-k=text]'), '휴강 둘째'); s.ctl.send = (b, R) => R(200, { groupId: 'GB', results: b.messages.map((m, i) => i ? { ref: m.ref, ok: false, statusMessage: '접수 거절' } : { ref: m.ref, ok: false, unknown: true, statusMessage: '모름' }) }); await press(s); s.$('.modal-veil [data-x]')?.click(); await sleep(20);
  s.$('#nchk').click(); await sleep(200); ok('카톡: 앞서 보낸 것의 도착이 이번 실패를 덮지 않음', /안 보내짐 · 접수 거절/.test(s.text(s.$('#nlist'))) && !/도착/.test(s.text(s.$('#nlist'))) && /안 보내진 것 1건/.test(s.text(s.$('#sbfail'))));
  s.type(s.$('[data-k=text]'), '휴강 셋째'); s.ctl.send = (b, R) => R(200, { groupId: 'GC', results: b.messages.map((m, i) => i ? { ref: m.ref, ok: true, messageId: 'C1' } : { ref: m.ref, ok: false, unknown: true, statusMessage: '모름' }) }); await press(s); s.$('.modal-veil [data-x]')?.click(); await sleep(20);
  ok('카톡: 모르는 것이 섞여도 나머지 결과 확인을 예약', timers.length === 1); st2 = 1; await timers.pop()(); await sleep(100); ok('카톡: 결과 조회가 끊겨도 다시 확인', timers.length === 1 && /결과를 확인하지 못했어요/.test(s.toasts())); st2 = 0; await timers.pop()(); await sleep(100); ok('카톡: 결과가 비어 있어도 다시 확인', timers.length === 1); s.close(); }

/* 9. 학생 추가·엑셀 */
{ const s = await open('#students'), f = () => s.$('#sf'), save = async () => { s.fire(f(), 'submit'); await sleep(150); }, cnt = nm => s.db.students.filter(x => x.name === nm).length;
  let fail = 1; s.ctl.hook.student_contacts = ops => ops.some(o => o[0] === 'upsert') && fail-- > 0 ? { error: { message: '끊김' } } : null;
  s.$('#add').click(); f().name.value = '새학생'; f().querySelector('input[name=cls]').checked = true; await save(); ok('저장이 중간에 멈추면 이어서 저장하라고 알림', cnt('새학생') === 1 && /이어서/.test(s.text(s.$('#sf-msg'))));
  await save(); ok('다시 눌러도 한 명', cnt('새학생') === 1 && s.db.enrollments.length === 3); await sleep(300);
  s.ctl.hook.students = ops => ops.some(o => o[0] === 'upsert') && !s.late ? { after: async () => { s.late = 1; throw new Error('답 늦음'); } } : null;
  s.$('#add').click(); f().name.value = '늦은이'; await save(); await save(); ok('저장은 됐는데 답만 못 받아도 한 명', cnt('늦은이') === 1); await sleep(300);
  s.$('#add').click(); f().name.value = '같은이'; await save(); ok('같은 이름이 있으면 먼저 알림', cnt('같은이') === 1 && /이미 있어요/.test(s.text(s.$('#sf-msg')))); await save(); ok('다른 학생이라고 하면 추가', cnt('같은이') === 2); s.close(); }
{ const s = await open('#students'); let sheet = [];
  s.w.XLSX = { read: () => ({ SheetNames: ['a'], Sheets: { a: {} } }), utils: { sheet_to_json: () => sheet } }; s.w.eval('XLSX_P = Promise.resolve(window.XLSX)');
  const up = async rows => { sheet = rows; const i = s.$('#upf'); Object.defineProperty(i, 'files', { configurable: true, value: [{ name: 'a.xlsx', arrayBuffer: async () => new ArrayBuffer(1) }] }); s.fire(i, 'change'); await sleep(250); }, go = () => s.$('#up [data-go]');
  await up([{ 이름: '가학생', 학교: '가나고', 학년: '고2', 학부모번호: '010-0000-0101', 반: '하나반' }, { 이름: '쉬는이', 학교: '가나고', 학년: '고1' }, { 이름: '처음이', 학부모번호: '010-0000-0201', 반: '하나반' }, { 이름: '처음이', 학부모번호: '01000000201' }]);
  const pk = s.$('#up [data-pick]'); ok('이름만 같은 휴원생은 사람이 고르기 전에 못 올림', !!pk && go().disabled && /휴원/.test(s.text(pk)) && s.d.querySelectorAll('#up [data-pick]').length === 1);
  pk.value = id(13); s.fire(pk, 'change'); ok('고르면 올리기가 열림', !go().disabled);
  let fail = 1; s.ctl.hook.enrollments = ops => ops.some(o => o[0] === 'upsert') && fail-- > 0 ? { error: { message: '끊김' } } : null;
  go().click(); await sleep(200); ok('중간에 멈추면 다시 누를 수 있음', /이어서/.test(s.text(s.$('#up [data-m]'))) && !go().disabled);
  go().click(); await sleep(300); const by = nm => s.db.students.filter(x => x.name === nm);
  ok('다시 올려도 새 학생은 한 명(엑셀 안 같은 줄도 합침)', by('처음이').length === 1 && s.db.enrollments.filter(e => e.student_id === by('처음이')[0].id).length === 1);
  ok('휴원생 상태는 그대로', by('쉬는이').length === 1 && by('쉬는이')[0].status === 'paused' && by('쉬는이')[0].active === false); ok('번호까지 같은 학생은 덮어쓰기', by('가학생').length === 1 && by('가학생')[0].grade === '고2'); s.close(); }

{ const s = await open('#students'); let sheet = []; s.w.XLSX = { read: () => ({ SheetNames: ['a'], Sheets: { a: {} } }), utils: { sheet_to_json: () => sheet } }; s.w.eval('XLSX_P = Promise.resolve(window.XLSX)');
  const up = async rows => { sheet = rows; const i = s.$('#upf'); Object.defineProperty(i, 'files', { configurable: true, value: [{ name: 'a.xlsx', arrayBuffer: async () => new ArrayBuffer(1) }] }); s.fire(i, 'change'); await sleep(250); };
  await up([{ 이름: '가학생', 학교: '가나고', 학년: '고1' }]); ok('번호 없이 이름·학교·학년만 같아도 사람이 골라야 함', s.$('#up [data-pick]')?.value === '' && s.$('#up [data-go]').disabled);
  await up([{ 이름: '처음이', 학년: '고1', 학부모번호: '01000000201' }, { 이름: '처음이', 학년: '고2', 학부모번호: '01000000201' }]); ok('엑셀 안 같은 학생의 학년이 서로 다르면 못 올림', s.$('#up [data-go]').disabled && /서로 달라요/.test(s.text(s.$('#up [data-m]')))); s.close(); }

ok('화면 오류 없음', !errs.length); if (errs.length) console.log(errs.slice(0, 5).join('\n---\n'));
console.log(`${n - bad}/${n} 통과`); process.exit(bad ? 1 : 0);
