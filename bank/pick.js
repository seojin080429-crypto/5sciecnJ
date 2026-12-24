// 시험지 자동 고르기 계산 (정서진 12-24: "하 몇문제 중 몇문제 상 몇문제 이렇게 나눠서 고를 수 있게")
// 화면은 views3.js. 여기는 '어떤 문제를 고를지'만 정해요.
'use strict';
/* 난이도 칸(1~5)을 하·중·상으로 묶어요: 하 = 1·2, 중 = 3, 상 = 4·5.
   문제집의 하·중·상은 2·3·4로 저장돼 있어서(BANK_LEVEL) 1·3·5로만 보면 하·상이 하나도 안 나와요.
   난이도를 안 정한 문제는 '중'으로 치지 않고 따로 둬요('난이도 상관없이'로만 골라져요). */
const PICK_LV = [['e', '하', '쉬움·조금 쉬움'], ['m', '중', '보통'], ['h', '상', '조금 어려움·어려움']];
const lvOf = q => { const d = +q?.difficulty || 0; return !d ? '' : d <= 2 ? 'e' : d === 3 ? 'm' : 'h'; };
const lvName = k => PICK_LV.find(x => x[0] === k)?.[1] || '';
const lvCount = L => { const c = { e: 0, m: 0, h: 0, none: 0 }; L.forEach(q => { c[lvOf(q) || 'none']++; }); return c; };
const lvText = L => { const c = lvCount(L); return [...PICK_LV.map(([k, v]) => c[k] ? `${v} ${c[k]}` : ''), c.none ? `난이도 없음 ${c.none}` : ''].filter(Boolean).join(' · '); };

/* 한 시험지에 같이 넣지 않을 두 문제인지: 중복 검사에 걸린 짝, 글자가 거의 같은 문제, 원본과 그 변형(편집의 '중복/유사 제거'와 같은 기준) */
const PICK_ROW = new WeakMap();
const pickRow = q => { let r = PICK_ROW.get(q); if (!r) PICK_ROW.set(q, r = dupRow(q)); return r; };
const pickTwin = (q, k) => (q.dup || []).some(d => d.id === k.id) || (k.dup || []).some(d => d.id === q.id) || dupRelated(q, k) || dupSim(pickRow(q), pickRow(k)) >= DUP_MIN;
const pickShuffle = L => { L = [...L]; for (let i = L.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [L[i], L[j]] = [L[j], L[i]]; } return L; };

/* pool에서 난이도별 want{e,m,h,any} 문항을 골라요. units = {단원: 문항 수}를 적으면 그 단원에서 그만큼 나오게 맞추고, 나머지는 단원 상관없이.
   난이도와 단원을 둘 다 맞춰야 해서 하나씩 뽑지 않고 최대 흐름(난이도 → 문제 → 단원)으로 풀어요. 그래야 맞출 수 있는데 모자란다고 하지 않아요.
   have = 이미 담은 문제(이것과 겹치는 문제는 안 골라요), late = 될 수 있으면 다시 안 고를 문제 id(다시 고르기).
   돌려주는 값: { picked, short: {e,m,h,any}, shortUnits: {단원: 수}, twins: 겹쳐서 뺀 수 } */
function autoPick(pool, want, units = {}, { have = [], late = new Set() } = {}) {
  const LV = ['e', 'm', 'h', 'any'].filter(k => want[k] > 0), UN = Object.keys(units).filter(u => units[u] > 0);
  const total = LV.reduce((t, k) => t + want[k], 0), inUnits = UN.reduce((t, u) => t + units[u], 0);
  let Q = pickShuffle(pool); Q = [...Q.filter(q => !late.has(q.id)), ...Q.filter(q => late.has(q.id))];
  // 마디: 0 = 시작, 1 = 끝, 난이도, 단원(+단원 상관없이), 문제마다 들어가는 쪽·나가는 쪽
  const nL = 2, nU = nL + LV.length, nQ = nU + UN.length + 1, G = Array.from({ length: nQ + Q.length * 2 }, () => []), to = [], cap = [];
  const arc = (a, b, c) => { G[a].push(to.length); to.push(b); cap.push(c); G[b].push(to.length); to.push(a); cap.push(0); return to.length - 2; };
  const lvArc = LV.map((k, i) => arc(0, nL + i, want[k])), unArc = UN.map((u, i) => arc(nU + i, 1, units[u]));
  arc(nU + UN.length, 1, Math.max(0, total - inUnits));
  const mid = Q.map((q, i) => { const a = nQ + i * 2, k = lvOf(q);
    LV.forEach((l, j) => { if (l === k || l === 'any') arc(nL + j, a, 1); });
    const m = arc(a, a + 1, 1);
    UN.forEach((u, j) => { if ((q.units || []).includes(u)) arc(a + 1, nU + j, 1); }); arc(a + 1, nU + UN.length, 1);
    return m; });
  const from = new Int32Array(G.length);
  const more = () => { from.fill(-1); from[0] = -2; const w = [0];   // 한 문제 더 넣을 길 찾기
    for (let h = 0; h < w.length; h++) for (const e of G[w[h]]) if (cap[e] > 0 && from[to[e]] === -1) { from[to[e]] = e; if (to[e] === 1) { for (let v = 1; v !== 0; v = to[from[v] ^ 1]) { cap[from[v]]--; cap[from[v] ^ 1]++; } return true; } w.push(to[e]); }
    return false; };
  const drop = i => {   // 고른 문제 하나를 빼고 다시는 못 고르게
    const a = nQ + i * 2, back = e => { cap[e]++; cap[e ^ 1]--; };
    const inE = G[a].find(e => (e & 1) && cap[e] > 0), l = to[inE]; back(inE ^ 1); back(G[0].find(e => to[e] === l));
    const outE = G[a + 1].find(e => !(e & 1) && cap[e] === 0), u = to[outE]; back(outE); back(G[u].find(e => to[e] === 1));
    cap[mid[i]] = 0; cap[mid[i] ^ 1] = 0; };
  const good = new Set(); let twins = 0;
  for (;;) {
    while (more());
    const on = mid.map((m, i) => cap[m ^ 1] > 0 ? i : -1).filter(i => i >= 0), now = new Set(on); let bad = false;
    for (const i of good) if (!now.has(i)) good.delete(i);
    for (const i of on) { if (good.has(i)) continue;
      if (have.some(k => pickTwin(Q[i], k)) || [...good].some(j => pickTwin(Q[i], Q[j]))) { drop(i); twins++; bad = true; } else good.add(i); }
    if (!bad) break;
  }
  const rank = { e: 0, m: 1, h: 2, '': 3 }, short = {}, shortUnits = {};
  LV.forEach((k, i) => { if (cap[lvArc[i]] > 0) short[k] = cap[lvArc[i]]; }); UN.forEach((u, i) => { if (cap[unArc[i]] > 0) shortUnits[u] = cap[unArc[i]]; });
  return { picked: [...good].map(i => Q[i]).sort((a, b) => rank[lvOf(a)] - rank[lvOf(b)]), short, shortUnits, twins };
}
