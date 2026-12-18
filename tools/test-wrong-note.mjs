// 오답노트 개편(078) 도우미 함수 시험: node tools/test-wrong-note.mjs
// 문제은행 화면 코드(core.js·views2.js)에서 함수만 꺼내 실행해 봐요. 브라우저·서버 없이 돌아요.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../bank/', import.meta.url);
const core = readFileSync(new URL('core.js', root), 'utf8'), v2 = readFileSync(new URL('views2.js', root), 'utf8');
const cut = (src, start, end) => { const a = src.indexOf(start), b = src.indexOf(end, a); assert.ok(a >= 0 && b > a, start); return src.slice(a, b); };
const code = cut(core, 'const TAG_KINDS', '\n}\n') + '\n}\n' + cut(v2, 'const remapChecks', '\n/* ---------- 학습 가이드');
const { remapChecks, lostChecks, simScore, tagsOf, withTags, tagKey } = new Function(code + '; return { remapChecks, lostChecks, simScore, tagsOf, withTags, tagKey };')();

// 1) 다시 만들기: 같은 문제 기록은 새 순서로, 빠진 문제 기록만 없어짐
const oldI = [{ q: 'A' }, { q: 'B' }, { q: 'V1' }], ck = { 0: { ok: true }, 1: { ok: false }, 2: { ok: true } };
const newI = [{ q: 'A' }, { q: 'V2' }, { q: 'V1' }];
assert.deepEqual(remapChecks(oldI, newI, ck), { 0: { ok: true }, 2: { ok: true } });
assert.equal(lostChecks(oldI, newI, ck), 1);
assert.deepEqual(remapChecks(oldI, oldI, ck), ck);
assert.deepEqual(remapChecks(null, newI, null), {});

// 2) 태그
const q0 = { tags: ['개념:몰 농도', '메모'] };
assert.deepEqual(withTags(q0, '개념', ['몰  농도 ', '용액 희석', '몰농도', '']), ['메모', '개념:몰 농도', '개념:용액 희석']);
assert.deepEqual(tagsOf({ tags: ['개념:몰 농도', '유형:그래프 해석'] }, '유형'), ['그래프 해석']);
assert.equal(tagKey('몰 농도'), tagKey('몰농도'));

// 3) 비슷한 문제 점수
const Q = { id: 'q', subject: '화학', units: ['몰 농도'], difficulty: 3, tags: ['개념:용액 희석', '유형:그래프 해석'] };
const same = { id: 'a', subject: '화학', units: ['몰 농도'], difficulty: 3, tags: ['개념:용액희석', '유형:그래프 해석'] };
const unitOnly = { id: 'b', subject: '화학', units: ['몰 농도'], difficulty: 5, tags: [] };
const conceptOther = { id: 'c', subject: '화학', units: ['중화 반응과 중화 적정'], difficulty: 3, tags: ['개념:용액 희석'] };
const typeOnly = { id: 'd', subject: '화학', units: ['화학 평형'], difficulty: 3, tags: ['유형:그래프 해석'] };
const otherSubj = { id: 'e', subject: '지구과학', units: ['몰 농도'], difficulty: 3, tags: ['개념:용액 희석'] };
assert.equal(simScore(Q, same), 3 + 2 + 2);
assert.equal(simScore(Q, unitOnly), 3 - 2);
assert.equal(simScore(Q, conceptOther), 2);
assert.equal(simScore(Q, typeOnly), null, '유형만 같으면 비슷한 문제가 아니에요');
assert.equal(simScore(Q, otherSubj), null);
assert.equal(simScore(Q, Q), null);
// 태그 없는 옛 문제: 단원만으로 골라요
assert.equal(simScore({ id: 'x', subject: '화학', units: ['몰 농도'] }, { id: 'y', subject: '화학', units: ['몰 농도'], difficulty: 2 }), 3 - 1);
// 단원도 태그도 없으면 못 골라요
assert.equal(simScore({ id: 'x', subject: '화학', units: [] }, unitOnly), null);
console.log('오답노트 도우미 시험 모두 통과');
