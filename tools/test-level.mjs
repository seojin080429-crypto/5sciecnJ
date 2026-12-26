// 난이도 1~9 시험: node tools/test-level.mjs (서버·브라우저 없이 글자와 계산만)
import { readFile, readdir } from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const bank = new URL('../bank/', import.meta.url), rd = f => readFile(new URL(f, bank), 'utf8');
const src = Object.fromEntries(await Promise.all(['core.js', 'cut.js', 'pick.js', 'render.js', 'ai.js', 'views1.js', 'views2.js', 'views3.js'].map(async f => [f, await rd(f)])));
// 앱은 옛 칸(1~5)을 읽지도 쓰지도 않아요. AI 답(j.difficulty)만 예외
for (const [f, s] of Object.entries(src)) { assert.ok(!/\b[a-z]*[^j\s]\.difficulty|\bdifficulty:|, difficulty,/.test(s.replace(/j\.difficulty/g, '')), f + ' 에 옛 칸이 남았어요'); assert.ok(!s.includes('[1, 2, 3, 4, 5].map(d'), f); }
const line = (f, re) => { const m = src[f].match(re); assert.ok(m, `${f} ${re}`); return m[0]; };
const c = vm.createContext({}); vm.runInContext([
  line('core.js', /^const LEVELS = .*$/m), line('core.js', /^const DIFF = .*$/m), line('core.js', /^const toLevel = .*$/m), line('cut.js', /^const BANK_LEVEL = .*$/m), line('render.js', /^const DIFF_TXT = [\s\S]*?^}/m),
  line('pick.js', /^const PICK_LV = .*$/m), line('pick.js', /^const lvOf = .*$/m), line('views3.js', /^const PF_DEF = [\s\S]*?;$/m), line('views3.js', /^const pfLoad = .*$/m), line('ai.js', /^const LEVEL_RULE = `[\s\S]*?`;$/m),
  'this.T = { LEVELS, DIFF, toLevel, BANK_LEVEL, DIFF_TXT, qMeta, lvOf, pfLoad, LEVEL_RULE };'].join('\n'), c);
const T = c.T, j = v => JSON.parse(JSON.stringify(v));
assert.equal(T.DIFF.length, 10); assert.equal(T.DIFF[6], '6 중상');
for (const v of T.LEVELS) { const g = { e: '하', m: '중', h: '상' }[T.lvOf({ level: v })]; assert.ok(T.DIFF[v].startsWith(`${v} ${g}`), T.DIFF[v]); assert.ok(T.DIFF_TXT[v].startsWith(`${v}(${g}`)); }
assert.deepEqual(Object.values(T.BANK_LEVEL).map(v => T.lvOf({ level: v })), ['e', 'm', 'h']);
assert.deepEqual([undefined, '', 'x', 0, 3.4, 12, -2, '7'].map(v => T.toLevel(v)), [5, 5, 5, 5, 3, 9, 1, 7]); assert.equal(T.toLevel('', 8), 8);
assert.equal(T.qMeta({ level: 6, code: 'A' }, { showDiff: true }), 'A · 난이도 6(중상)'); assert.equal(T.qMeta({ level: 6, code: 'A' }, {}), 'A'); assert.equal(T.qMeta({ level: null }, { showDiff: true }), null);
assert.deepEqual(j(T.pfLoad({ diffs: ['3', '4'], q: 'ㄱ' }).lv), ['4', '5', '6', '7', '8']); assert.deepEqual(j(T.pfLoad(null).lv), []); assert.deepEqual(j(T.pfLoad({ lv: ['7'], diffs: ['1'] }).lv), ['7']); assert.ok(!('diffs' in T.pfLoad({ diffs: [] })));
assert.match(T.LEVEL_RULE, /1~9/); assert.ok(src['ai.js'].split('${LEVEL_RULE}').length === 3, '타이핑·변형 두 지시에 들어가야 해요');
console.log('난이도 1~9 시험 통과');
