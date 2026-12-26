// 표로 된 선지 시험: node tools/test-choice-table.mjs
// 가짜 문제만 써요. 편집 화면·한글 파일 읽기까지 보려면 jsdom이 있는 폴더를 알려 주세요: JSDOM_DIR=/경로 node tools/test-choice-table.mjs
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const bank = new URL('../bank/', import.meta.url), rd = f => readFileSync(new URL(f, bank), 'utf8');
const JS = process.env.JSDOM_DIR ? createRequire(process.env.JSDOM_DIR.replace(/\/?$/, '/')) ('jsdom').JSDOM : null;
const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);

const c = vm.createContext({ TextEncoder, TextDecoder, console, Blob, Response, DecompressionStream, DOMParser: JS && new JS('').window.DOMParser });
vm.runInContext(['eqdata.js', 'eqmeasure.js', 'hwpx-skel.js', 'hwpx.js'].map(rd).join('\n') + '\nglobalThis.H = Hwpx;', c);
const H = c.H, dec = b => new TextDecoder().decode(b);
const sec = async t => dec((await H.unzip(H.build({ cols: 2, paper: 'A3', scale: 1.1, paras: H.questionParas(t, { num: 1, colChars: 31 }) })))['Contents/section0.xml']);

// 1) 칸 나누기: 수식 안의 '|'는 그대로
eq(H.splitCells('가 | $|x|$ 큼 | 나'), ['가', '$|x|$ 큼', '나']);
// 2) 예전 글 선지 알아보기
eq(H.guessTable(['㉠ 증가, ㉡ 감소', '㉠ 감소, ㉡ 증가']), { head: ['㉠', '㉡'], rows: [['증가', '감소'], ['감소', '증가']] });
eq(H.guessTable(['(가) 물 (나) 불', '(가) 불 (나) 물']), { head: ['(가)', '(나)'], rows: [['물', '불'], ['불', '물']] });
eq(H.guessTable(['산성 / 염기성', '중성 / 산성']), { head: ['', ''], rows: [['산성', '염기성'], ['중성', '산성']] });
eq(H.guessTable(['$x$ 1, $y$ 2', '$x$ 3, $y$ 4']), { head: ['$x$', '$y$'], rows: [['1', '2'], ['3', '4']] });
assert.equal(H.guessTable(['ㄱ', 'ㄴ', 'ㄱ, ㄴ']), null);
// 3) 표 선지가 아니면 null(예전 문제는 choice_table 이 없어요) — 글에 '|'가 있어도 표로 안 바꿔요
assert.equal(H.choiceTable({ choices: ['a | b', 'c | d'] }), null);
assert.equal(H.choiceTable({ choices: ['ㄱ', 'ㄴ'], choice_table: null }), null);
// 4) 한글 파일: 테두리 표 / 제목 밑줄 표
const line = { stem: '가짜 문제', choices: ['중성 | $rm H _{2} O$ | 산성', '산성 | 염기성 | 중성', '중성 | 중성 | 중성', '염기성 | 산성 | 산성', '산성 | 산성 | 염기성'], choice_table: { head: ['$rm A + B$', '둘', '셋'], line: true } };
let x = await sec(line); assert.match(x, /rowCnt="6" colCnt="4"/); assert.equal((x.match(/<hp:tbl /g) || []).length, 1); assert.doesNotMatch(x, /중성 \|/);
const under = { stem: '가짜 문제', choices: ['ㄱ | ㄴ', 'ㄴ | ㄱ', 'ㄱ | ㄷ', 'ㄷ | ㄱ', 'ㄴ | ㄷ'], choice_table: { head: ['㉠', '㉡'], line: false } };
x = await sec(under); assert.match(x, /rowCnt="4" colCnt="10"/, '좁은 표는 두 개씩'); assert.match(x, /borderFillIDRef="7"/);
// 5) 어떤 폭에서도 넘치지 않아요
for (const chars of [41, 31, 25, 19]) for (const t of [line, under, { ...line, choices: line.choices.map(s => s.replace(/성/g, '성이고 아주 긴 글이 들어간 칸')) }]) {
  const L = H.tabLayout(H.choiceTable(t), chars), w = L.per * (L.num + L.w.reduce((a, b) => a + b, 0) + L.gap * L.w.length) + L.bgap; assert.ok(w <= chars + 0.2, `${chars}글자 폭: ${w}`); }
// 6) AI 답 정리
{ const a = vm.createContext({ console, Hwpx: H }), s = rd('ai.js'), cut = (f, t) => s.slice(s.indexOf(f), s.indexOf(t)); vm.runInContext(cut('const CIRC_NUM', '/* 문제 하나 타이핑') + '\nglobalThis.CT = cleanTyped;', a);
  const ok = a.CT({ stem: '1. 본문', choices: ['① 증가 | 감소', '감소|증가'], choice_table: { head: ['', '㉠', '㉡'], line: false }, answer: '①' });
  eq([ok.choices, ok.choice_table, ok.answer], [['증가 | 감소', '감소 | 증가'], { head: ['㉠', '㉡'], line: false }, '1']);
  assert.equal(a.CT({ stem: '', choices: ['ㄱ', 'ㄴ'], choice_table: null }).choice_table, undefined);
  assert.equal(a.CT({ stem: '', choices: ['ㄱ | ㄴ', 'ㄴ'], choice_table: { head: ['a', 'b'] } }).choice_table, undefined, '칸 수가 안 맞으면 표로 안 받아요'); }
console.log('표 선지 기본 시험 통과');

if (!JS) { console.log('JSDOM_DIR 이 없어서 한글 파일 읽기·편집 화면은 안 봤어요.'); process.exit(0); }
// 7) 내보낸 한글 파일을 다시 읽으면 표 선지로 돌아와요. 글 선지는 예전 그대로
const back = async t => { const d = await H.read(H.build({ cols: 1, paras: H.questionParas(t, { num: 1, colChars: 41 }) })); return H.splitQuestions(d.lines)[0]; };
for (const t of [line, under]) { const q = await back(t); eq([q.stem, q.choices.map(s => s.replace(/\s+/g, ' ')), q.choice_table], [t.stem, t.choices, t.choice_table]); }
assert.equal((await back({ stem: '가짜', choices: ['아주 긴 보기 글이라서 한 줄에 하나씩 들어가는 첫째', '둘째', '셋째'] })).choice_table, undefined);

// 8) 편집 화면
const Q = { id: 'q1', code: 'CR-T-26-0001', category: 'own', status: 'draft', subject: '화학 반응의 세계', units: [], source: '가짜 주간지', source_q: 1, kind: 'mc', answer: '1', review: null, img: null, created_at: '2026-12-19T00:00:00Z', shared: null,
  typed: { stem: '가짜 본문은?\n$rm HCl$ / $rm NH _{3}$', choices: ['중성 / 산성', '산성 / 중성', '중성 / 중성'], answer: '1', explain: '', figs: [] } };
const FAKE = `(() => { const Q = ${JSON.stringify(Q)}; window.SAVED = [];
  const from = t => { let upd = null, one = false; const run = async () => { if (t === 'bank_questions') { if (upd) { Object.assign(Q, upd); window.SAVED.push(upd); } return { data: one || upd ? Q : [], count: 0, error: null }; } return { data: one ? { id: 'u', name: '조교', role: 'ta', active: true } : [], count: 0, error: null }; };
    const p = new Proxy({}, { get: (_, k) => k === 'then' ? (a, b) => run().then(a, b) : (...a) => { if (k === 'update') upd = a[0]; if (k === 'single' || k === 'maybeSingle') one = true; return p; } }); return p; };
  const s = { user: { id: 'u' }, access_token: 'x' };
  window.supabase = { createClient: () => ({ from, rpc: async () => ({ data: null, error: null }), auth: { getSession: async () => ({ data: { session: s } }), onAuthStateChange() {}, signOut() {} } }) }; })();`;
const srv = createServer((req, res) => { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
  try { const b = p === 'vendor/supabase.js' ? FAKE : readFileSync(new URL(p.startsWith('shared/') ? '../' + p : p, bank)); res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8'); res.end(b); } catch { res.statusCode = 404; res.end(); } }).listen(0, '127.0.0.1');
await new Promise(r => srv.on('listening', r));
const { VirtualConsole } = createRequire(process.env.JSDOM_DIR.replace(/\/?$/, '/'))('jsdom'), errs = [], vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message)); vc.on('error', e => errs.push(String(e)));
const dom = await JS.fromURL(`http://127.0.0.1:${srv.address().port}/index.html#q/q1`, { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) { w.matchMedia = () => ({ matches: false, addEventListener() {} }); w.scrollTo = () => {};
  // jsdom은 form.칸이름 을 몰라요 → 이 화면에서 쓰는 이름만 넣어 줘요
  for (const n of ['stem', 'answer', 'explain', 'difficulty', 'category', 'subject', 'year', 'school', 'source_kind', 'book_page', 'source', 'source_q', 't_concept', 't_type', 'feature', 'memo']) Object.defineProperty(w.HTMLFormElement.prototype, n, { configurable: true, get() { return this.elements.namedItem(n) || undefined; } }); } });
const W = dom.window, D = W.document, $ = s => D.querySelector(s), wait = async (f, m) => { for (let i = 0; i < 100; i++) { if (f()) return; await new Promise(r => setTimeout(r, 50)); } throw new Error('안 나옴: ' + m + '\n' + errs.slice(0, 5).join('\n')); };
const click = s => $(s).dispatchEvent(new W.MouseEvent('click', { bubbles: true })), type = (s, v) => { const e = $(s); e.value = v; e.dispatchEvent(new W.Event('input', { bubbles: true })); };
await wait(() => $('#chs input[data-ch]'), '글 보기 칸');
click('#lv [data-v=html]'); assert.equal(D.querySelectorAll('#left table.chtab').length, 0);
click('[data-ct=on]');
eq([...D.querySelectorAll('#chs input')].map(e => e.value), ['$rm HCl$', '$rm NH _{3}$', '중성', '산성', '산성', '중성', '중성', '중성'], '본문 끝줄 제목이 표 제목으로');
assert.equal($('textarea[name=stem]').value, '가짜 본문은?');
assert.equal(D.querySelectorAll('#left table.chtab.line tr').length, 4);
type('#chs input[data-r="0"][data-c="1"]', '염기성'); click('[data-ct=add]'); type('#chs input[data-r="-1"][data-c="2"]', '셋'); click('[data-ct=line]');
assert.ok($('#left table.chtab:not(.line)')); assert.match($('#left table.chtab').textContent, /염기성/);
click('[data-ct=cut]'); click('#keep'); await wait(() => W.SAVED.some(u => u.typed), '저장');
const sv = W.SAVED.find(u => u.typed); eq([sv.typed.choices, sv.typed.choice_table], [['중성 | 염기성', '산성 | 중성', '중성 | 중성'], { head: ['$rm HCl$', '$rm NH _{3}$'], line: false }]);
if ($('[data-ct=off]')) { click('[data-ct=off]'); eq([...D.querySelectorAll('#chs input[data-ch]')].map(e => e.value)[0], '$rm HCl$ 중성, $rm NH _{3}$ 염기성'); assert.equal(D.querySelectorAll('#left table.chtab').length, 0); }
console.log('한글 파일 읽기·편집 화면 시험 통과', sv.body_text ? '· 찾기 글: ' + sv.body_text : '');
W.close(); srv.close(); process.exit(0);
