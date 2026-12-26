// PDF·사진 → 쪽 → 문제 칸(번호 자동 인식) → 문제 그림. 운영실 v0.1.74 '문제 자르기'에서 옮겨 왔어요.
'use strict';
const PT_MM = 25.4 / 72;
const BANK_PXMM = 7;   // 잘라 낼 때 mm당 화소 (≈178dpi)
let PDFJS = null;
async function loadPDFJS() {
  if (PDFJS) return PDFJS;
  if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF 도구를 불러오지 못했어요')); document.head.appendChild(s); });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  return PDFJS = window.pdfjsLib;
}
async function bankPagesFrom(file) {
  const out = [];
  if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) {
    const lib = await loadPDFJS(), doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p), vp1 = page.getViewport({ scale: 1 });
      const wMm = vp1.width * PT_MM, hMm = vp1.height * PT_MM;
      const k = Math.min(2.2, 1500 / vp1.width), vp = page.getViewport({ scale: k }), c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: x, viewport: vp }).promise;
      let items = [];
      try { const tc = await page.getTextContent();
        items = tc.items.filter(it => it.str && it.str.trim()).map(it => { const [px, py] = vp1.convertToViewportPoint(it.transform[4], it.transform[5]);
          const h = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
          return { s: it.str, x: px * PT_MM, y: (py - h * .85) * PT_MM, w: (it.width || 0) * PT_MM, h: h * PT_MM }; }); } catch {}
      out.push({ label: `${file.name} ${p}쪽`, pdf: page, wMm, hMm, canvas: c, items });
    }
  } else {
    const bmp = await createImageBitmap(file), wMm = 210, hMm = 210 * bmp.height / bmp.width;
    const k = Math.min(1, 1500 / bmp.width), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    out.push({ label: file.name, bmp, pxmm: bmp.width / wMm, wMm, hMm, canvas: c, items: [] });
  }
  return out;
}
const BANK_NUM = /^\s*0?(\d{1,2})\s*(?:[.)．]|번(?![가-힣]))/;
/* 글자가 있는 PDF에서 문항 번호를 찾아 문제 칸 잡기. 번호가 1씩 이어지는 가장 긴 줄을 써요 (보기·본문 속 숫자는 빠져요). */
const BANK_LEVEL = { '하': 2, '중': 5, '상': 8 };   // 난이도 1~9에서 하·중·상의 가운데
/* opts.wb = 내신 문제집: 001·002처럼 세 자리 큰 번호를 기준으로 잡아요(번호 뒤 점 없음). 번호 옆 하·중·상은 난이도로. */
function bankDetect(pages, kind, opts = {}) {
  const cands = [];
  pages.forEach((P, p) => P.items.forEach((it, i) => {
    if (it.h < 2 || it.h > 12 || it.y > P.hMm - 12) return;
    let m = opts.wb ? null : it.s.match(BANK_NUM), numW;
    if (opts.wb) { const w = it.s.match(/^\s*(\d{3})\s*$/); if (!w || it.h < 3) return; m = [it.s, w[1]]; numW = it.w; }
    if (m && !opts.wb) numW = it.w * Math.min(1, m[0].trimEnd().length / Math.max(1, it.s.length)) || m[0].trim().length * it.h * .55;
    else if (opts.wb) {}
    else if (/^\s*0?\d{1,2}\s*$/.test(it.s)) { const nx = P.items[i + 1]; if (nx && /^\s*[.)．]/.test(nx.s) && Math.abs(nx.y - it.y) < 1.5 && nx.x - (it.x + it.w) < 2.5) { m = [it.s, it.s.trim().replace(/^0/, '')]; numW = nx.x + 1.2 - it.x; } }
    if (!m) return;
    if (P.items.some(o => o !== it && Math.abs(o.y - it.y) < 1.2 && o.x < it.x - .5 && o.x + o.w > it.x - 4)) return;   // 줄 맨 앞이 아니면 빼요
    const c = { p, n: +m[1], x: it.x, y: it.y, h: it.h, nw: Math.max(2.5, numW || 3) };
    if (opts.wb) {   // 번호 오른쪽 가까이의 하·중·상 표시
      const lv = P.items.find(o => o !== it && Math.abs((o.y + o.h / 2) - (it.y + it.h / 2)) < it.h * .7 && o.x > it.x + it.w - .5 && o.x < it.x + it.w + 10 && /^\s*[하중상]\s*$/.test(o.s));
      if (lv) { c.level = BANK_LEVEL[lv.s.trim()]; c.nw = Math.max(c.nw, lv.x + lv.w - it.x + .5); }
    }
    cands.push(c);
  }));
  if (!cands.length) return [];
  /* 쪽마다 x 위치로 단 나누기 → 읽는 순서(쪽 → 왼쪽 단 → 위에서 아래) */
  const colOf = c => { const P = pages[c.p]; return c.x > P.wMm * .42 ? 1 : 0; };
  cands.sort((a, b) => a.p - b.p || colOf(a) - colOf(b) || a.y - b.y);
  let best = [];
  for (let s = 0; s < cands.length; s++) {
    if (cands[s].n > 60 && !opts.wb) continue;
    const ch = [cands[s]];
    for (let j = s + 1; j < cands.length; j++) if (cands[j].n === ch[ch.length - 1].n + 1) ch.push(cands[j]);
    if (ch.length > best.length) best = ch;
  }
  if (best.length < 2 && cands.length > 1) return [];
  const twoCol = best.some(c => colOf(c) === 1) && best.some(c => colOf(c) === 0);
  const midX = p => { const r = best.filter(c => c.p === p && colOf(c) === 1); const all = best.filter(c => colOf(c) === 1); return Math.min(...(r.length ? r : all).map(c => c.x)) - 2; };
  // 쪽 왼쪽 여백(왼쪽 단 번호 x): 글자를 못 읽는 PDF에서 오른쪽 끝을 좌우 대칭으로 어림해요
  const pageLeft = p => { const r = best.filter(c => c.p === p && colOf(c) === 0); const all = best.filter(c => colOf(c) === 0); const L = r.length ? r : all.length ? all : best; return Math.min(...L.map(c => c.x)); };
  const secOf = new Map();
  // 소제목 줄 글: 'A 해수의 화학적 성질 / 염분' (맨 앞 한 글자 표시는 빼요)
  const headText = (P, y0, y1, l, r) => P.items.filter(it => it.y >= y0 && it.y < y1 && it.x >= l - 4 && it.x < r).sort((a, b) => Math.abs(a.y - b.y) < 1.2 ? a.x - b.x : a.y - b.y)
    .filter(it => !/^\s*[A-Z]\s*$/.test(it.s)).reduce((acc, it, k, L) => { const pr = L[k - 1], t = it.s.trim().replace(/^[A-Z]\s+(?=\S)/, '');
      const join = pr && Math.abs(pr.y - it.y) < 1.2 && it.x - (pr.x + pr.w) < it.h * .15; return acc + (k && !join ? ' ' : '') + t; }, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  // 그림으로 아래 이어짐 찾기: from 아래로 내려가며 잉크가 있는 줄을 따라가다가 8mm 넘게 비면 멈춰요(쪽 번호·꼬리말 앞)
  const inkDown = (P, l, r, from, lim) => {
    const cv = P.canvas; if (!cv || !cv.width || from >= lim) return from;
    const k = cv.width / P.wMm, x0 = Math.round((l + 2) * k), x1 = Math.round((r - 2) * k), y0 = Math.round(from * k), y1 = Math.min(cv.height, Math.round(lim * k));
    if (x1 - x0 < 10 || y1 - y0 < 2) return from;
    let d; try { d = cv.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, x1 - x0, y1 - y0).data; } catch { return from; }
    const W = x1 - x0, Hh = y1 - y0, gap = 8 * k; let last = -1;
    const dark = i => d[i] + d[i + 1] + d[i + 2] < 540 && d[i + 3] > 0;
    // 단 사이 세로줄처럼 위아래로 쭉 이어진 줄(거의 모든 줄에 잉크)은 세지 않아요
    const rule = new Uint8Array(W); for (let x = 0; x < W; x++) { let n = 0; for (let y = 0; y < Hh; y++) if (dark((y * W + x) * 4)) n++; rule[x] = n > Hh * .85 ? 1 : 0; }
    for (let y = 0; y < Hh; y++) {
      let ink = 0; for (let x = 0; x < W; x++) { if (rule[x]) continue; if (dark((y * W + x) * 4)) { if (++ink > 2) break; } }
      if (ink > 2) last = y; else if (y - last > gap) break;
    }
    return last < 0 ? from : Math.min(lim, from + (last + 1) / k + 1.5);
  };
  // 그 줄 글씨가 대부분 파란색인가(교사용 해설판의 파란 답·해설 줄)
  const inkBlue = (P, x0, y0, x1, y1) => {
    const cv = P.canvas; if (!cv || !cv.width) return false; const k = cv.width / P.wMm;
    const X = Math.max(0, Math.round(x0 * k)), Y = Math.max(0, Math.round(y0 * k)), W = Math.max(1, Math.round((x1 - x0) * k)), H = Math.max(1, Math.round((y1 - y0) * k));
    let d; try { d = cv.getContext('2d', { willReadFrequently: true }).getImageData(X, Y, W, H).data; } catch { return false; }
    let ink = 0, blue = 0;
    for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx > 235 && mn > 225) continue; ink++; if (mx === b && mx - mn > 40 && b > r + 30) blue++; }
    return ink > 20 && blue / ink > .45;
  };
  // 줄 묶기: 같은 높이 글자들을 한 줄로 {y, h, b(아래), x0, t}
  const linesIn = (P, l, r, y0, y1) => { const L = [];
    for (const it of P.items.filter(it => it.x >= l - 4 && it.x < r && it.y > y0 && it.y < y1 && it.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const ln = L.find(x => Math.abs(x.y - it.y) < 1.2); if (ln) { ln.its.push(it); ln.h = Math.max(ln.h, it.h); ln.y = Math.min(ln.y, it.y); }
      else L.push({ y: it.y, h: it.h, its: [it] }); }
    // 글은 왼쪽부터 이어 붙여요(같은 줄 오른쪽 그래프 눈금 글자가 앞에 끼지 않게)
    L.forEach(ln => { ln.its.sort((a, b) => a.x - b.x); ln.x0 = ln.its[0].x; ln.t = ''; ln.r = ln.x0;
      for (const it of ln.its) { ln.t += (ln.t && it.x - ln.r > it.h * .15 ? ' ' : '') + it.s.trim(); ln.r = Math.max(ln.r, it.x + it.w); } });
    L.sort((a, b) => a.y - b.y); L.forEach(x => { x.b = x.y + x.h; }); return L; };
  // 공통 지문 표시: [010~011], [10~11]
  const PASS = /^[\[［【(]?\s*(\d{1,3})\s*[~∼～〜\-–—−]\s*(\d{1,3})\s*[\]］】)]/;
  const passOf = t => { const m = String(t).replace(/\s+/g, '').match(PASS); return m && +m[2] > +m[1] && +m[2] - +m[1] < 10 ? [+m[1], +m[2]] : null; };
  const passages = [];
  const out = best.map((c, i) => {
    const P = pages[c.p], col = colOf(c), mid = twoCol ? midX(c.p) : P.wMm;
    const left = Math.max(0, c.x - 1.5);
    const nx = best.slice(i + 1).find(d => d.p === c.p && colOf(d) === col);
    const symR = Math.min(P.wMm - 3, P.wMm - pageLeft(c.p) + 2);   // 오른쪽 여백 = 왼쪽 여백이라고 보고
    const firstY = Math.min(...best.filter(d => d.p === c.p).map(d => d.y)) - 3;
    let right, guessed = false;
    if (twoCol && col === 0) {
      const leftR = Math.max(c.x + 10, ...P.items.filter(it => it.x >= left - 1 && it.x < mid && it.y >= firstY && it.y < P.hMm - 14).map(it => it.x + it.w));   // 왼쪽 단 글자 끝 (가운데 세로줄·제목은 빼요)
      // 글자 줄이 단 너비의 75%도 안 되면 글자가 그림·윤곽선이라 못 읽은 것 → 마지막 문제 아래쪽을 그림으로 잘라요
      guessed = leftR < left + .75 * (mid - left);
      right = Math.max(left + 20, mid - 1);   // 왼쪽 단은 가운데까지(표·그림이 글자보다 넓을 때도). 가운데 세로줄은 자를 때 지워요
      // 오른쪽 단에 번호가 하나도 없는데 같은 높이에 글이 있으면(쪽 전체를 쓰는 '빈출 자료 보기' 같은 문제) 쪽 끝까지
      if (!best.some(d => d.p === c.p && colOf(d) === 1) && P.items.filter(it => it.x > mid + 2 && it.y > c.y - 2 && it.y < P.hMm - 20).length > 5) right = symR;
    } else {
      const textR = Math.min(P.wMm - 4, Math.max(c.x + 10, ...P.items.filter(it => it.x >= left - 1 && it.y >= firstY && it.y < P.hMm - 14).map(it => it.x + it.w)));
      guessed = textR < c.x + .75 * (symR - c.x);
      right = guessed ? symR : Math.max(textR + 1.5, twoCol ? symR : 0);   // 오른쪽 단은 쪽 오른쪽 여백까지(표·그림 끝이 글자보다 넓을 때도)
    }
    let bottom;
    // 문제집 소제목(A 해수의 화학적 성질 / 염분 같은 줄)이 다음 번호 위에 있으면 그 위에서 끊고, 소제목은 다음 문제 단원 힌트로 써요
    let headY = null;
    const bodyH = (() => { const hs = P.items.map(it => it.h).sort((a, b) => a - b); return hs[hs.length >> 1] || 4; })();
    if (opts.wb && nx) { const hs = P.items.filter(it => it.y > c.y + c.h + 4 && it.y < nx.y - 3 && it.x >= left - 4 && it.x < left + 12 && /^\s*[A-Z](\s|$)/.test(it.s) && it.h >= Math.max(3, bodyH * 1.25));
      if (hs.length) { headY = Math.min(...hs.map(it => it.y)); secOf.set(nx, headText(P, headY - 1, nx.y - 1, left, right)); } }
    if (opts.wb && !secOf.has(c) && !best.slice(0, i).some(d => d.p === c.p && colOf(d) === col)) {   // 단 맨 위 문제: 위쪽 소제목
      const hs = P.items.filter(it => it.y < c.y - 3 && it.y > 8 && it.x >= left - 4 && it.x < left + 12 && /^\s*[A-Z](\s|$)/.test(it.s) && it.h >= Math.max(3, bodyH * 1.25));
      if (hs.length) secOf.set(c, headText(P, Math.min(...hs.map(it => it.y)) - 1, c.y - 1, left, right)); }
    // 단 맨 위 문제 위에 공통 지문([016~018] …)이 있으면 그 지문도 묶인 문제마다 붙여요
    if (!best.slice(0, i).some(d => d.p === c.p && colOf(d) === col)) {
      const U = linesIn(P, left, right, 8, c.y - 1), um = U.find(x => passOf(x.t) && x.x0 < left + 12);
      if (um) { const [a, b] = passOf(um.t); passages.push({ p: c.p, a, b, x: left, y: um.y - 2, w: right - left, bottom: c.y - 2.5, open: false }); } }
    // 문제 뒤 공통 지문([010~011])·소단원 제목 띠(용존기체 같은 따로 떨어진 짧은 줄)는 이 문제 칸에서 빼요
    { const endY = nx ? nx.y - 1 : P.hMm - 14, L = linesIn(P, left, right, c.y + c.h + 3, endY);
      let cut = null;
      const pm = L.find(x => passOf(x.t));
      if (pm) { const [a, b] = passOf(pm.t);
        cut = pm.y; passages.push({ p: c.p, a, b, x: left, y: pm.y - 2, w: right - left, bottom: nx ? nx.y - 2.5 : P.hMm - 3, open: !nx }); }
      // 소제목 띠는 바로 다음이 다음 문제 번호이거나 [010~011] 공통 지문일 때만(그래프 눈금·파란 답 줄을 띠로 잘못 보지 않게)
      if (opts.wb) L.forEach((x, k) => { if (cut != null && x.y >= cut) return;
        const up = k ? x.y - L[k - 1].b : 99, dn = (L[k + 1]?.y ?? endY) - x.b, after = L[k + 1];
        if (x.t.length >= 2 && x.t.length <= 20 && !/[.?!)\]다]$/.test(x.t) && !/^[\d(①-⑩ㄱ-ㅎ<〈]/.test(x.t) && up >= x.h * 1.8 && dn >= x.h * 1.2
          && (!after || passOf(L.slice(k + 1).find(z => z.x0 < left + 12)?.t || '')) && x.x0 < left + 12 && !inkBlue(P, x.x0, x.y, x.r, x.b)) {
          cut = Math.min(cut ?? x.y, x.y - 1); if (nx && !secOf.has(nx)) secOf.set(nx, x.t.slice(0, 80)); } });
      if (cut != null) headY = Math.min(headY ?? cut, cut);
      // 선지(①~⑤)·○× 소문항 줄보다 위에서는 절대 끊지 않아요(문제 칸에 선지까지)
      const lastCh = [...L].reverse().find(x => /^[①-⑤]|^\(\s*\d\s*\)/.test(x.t) && (pm ? x.y < pm.y : true));
      if (headY != null && lastCh && headY < lastCh.b + 1) headY = pm && pm.y > lastCh.b ? pm.y : null; }
    if (nx) bottom = (headY ?? nx.y) - 2.5;
    else if (headY != null) bottom = headY - 2.5;
    else if (guessed) bottom = P.hMm - 3;   // 단 끝까지 잡고, 자를 때 아래 빈칸·쪽 번호를 그림으로 보고 잘라요
    else { const inCol = P.items.filter(it => it.y >= c.y && it.x >= left - 1 && it.x < right && !(it.y > P.hMm - 18 && it.s.trim().length <= 8));
      bottom = Math.min(P.hMm - 2, Math.max(c.y + c.h, ...inCol.map(it => it.y + it.h)) + 2);
      // 글자로 못 읽은 부분(수식·반응식 상자·〈보기〉 아래쪽·선지가 그림/윤곽선인 PDF)이 아래에 이어지면 그림을 보고 끝까지 늘려요
      bottom = inkDown(P, left, right, bottom, P.hMm - 3); }
    const top = Math.max(0, c.y - 2);
    return { p: c.p, n: c.n, kind, open: !nx && guessed && headY == null, x: left, y: top, w: right - left, h: Math.max(6, bottom - top), nb: { x: c.x - left, y: c.y - top, w: c.nw, h: c.h }, ...(c.level ? { level: c.level } : {}), ...(secOf.get(c) ? { section: secOf.get(c) } : {}) };
  });
  // 공통 지문 칸을 묶인 문제마다 하나씩 붙여요(같은 번호 칸은 위에서부터 이어 붙여 한 문제 그림이 돼요)
  const nums = new Set(out.map(b => b.n));
  for (const g of passages) for (let n = g.a; n <= g.b && n - g.a < 10; n++) if (nums.has(n)) out.push({ p: g.p, n, kind, x: g.x, y: g.y, w: g.w, h: Math.max(6, g.bottom - g.y), passage: true, pa: g.a, pb: g.b, first: n === g.a || !nums.has(n - 1), open: g.open });
  return out;
}
/* 손으로 그린 칸: 왼쪽 위에 번호 글자가 있으면 그 자리를 기억 */
function bankNumIn(P, b) {
  const it = P.items.filter(it => it.x >= b.x - 1 && it.x < b.x + 15 && it.y >= b.y - 1 && it.y < b.y + 12 && BANK_NUM.test(it.s)).sort((a, c) => a.y - c.y || a.x - c.x)[0];
  if (!it) return null; const m = it.s.match(BANK_NUM);
  return { n: +m[1], nb: { x: it.x - b.x, y: it.y - b.y, w: Math.max(2.5, it.w * Math.min(1, m[0].trimEnd().length / it.s.length)), h: it.h } };
}
/* 칸 → 그림 (흰 바탕). 같은 번호 칸이 여러 개면(단을 넘어간 문제) 위아래로 이어 붙여요 */
async function bankCrop(P, b) {
  const k = P.pdf ? BANK_PXMM : Math.min(BANK_PXMM, P.pxmm);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.w * k)); c.height = Math.max(1, Math.round(b.h * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  if (P.pdf) { const vp = P.pdf.getViewport({ scale: BANK_PXMM * PT_MM, offsetX: -b.x * BANK_PXMM, offsetY: -b.y * BANK_PXMM }); await P.pdf.render({ canvasContext: x, viewport: vp }).promise; }
  else x.drawImage(P.bmp, b.x * P.pxmm, b.y * P.pxmm, b.w * P.pxmm, b.h * P.pxmm, 0, 0, c.width, c.height);
  if (b.nb) { x.fillStyle = '#fff'; x.fillRect((b.nb.x - .7) * k, (b.nb.y - .7) * k, (b.nb.w + 1.4) * k, (b.nb.h + 1.4) * k); }
  bankEdgeRule(c, x, k);
  if (b.open) { const h = bankTrimBottom(c, x, k); if (h < c.height) { const t = document.createElement('canvas'); t.width = c.width; t.height = h; t.getContext('2d').drawImage(c, 0, 0); return { c: t, k, w: b.w, h: h / k }; } }
  return { c, k, w: b.w, h: b.h };
}
/* 칸 오른쪽·왼쪽 끝 4mm 안에 위아래로 길게 이어진 선(단 사이 세로줄)이 있으면 흰색으로 지워요 */
function bankEdgeRule(c, x, k) {
  const W = c.width, H = c.height, band = Math.min(Math.round(4 * k), Math.floor(W / 4)); if (H < 20 || band < 2) return;
  const d = x.getImageData(0, 0, W, H).data, dark = col => { let n = 0; for (let y = 0; y < H; y++) { const i = (y * W + col) * 4; if (d[i] + d[i + 1] + d[i + 2] < 600) n++; } return n / H; };
  // 오른쪽: 띠 안에서 가장 왼쪽 세로줄부터 끝까지 지워요(두 줄 겹친 것도)
  for (let col = W - band; col < W; col++) if (dark(col) > .6) { x.fillStyle = '#fff'; x.fillRect(Math.max(0, col - 2), 0, W - col + 2, H); break; }
  for (let col = band - 1; col >= 0; col--) if (dark(col) > .6) { x.fillStyle = '#fff'; x.fillRect(0, 0, col + 3, H); break; }
}
/* 단의 마지막 문제: 내용 아래로 18mm 넘게 비어 있으면 거기서 잘라요(아래 쪽 번호·빈칸 빼기). 돌려주는 값 = 새 높이(px) */
function bankTrimBottom(c, x, k) {
  const W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data, gapPx = 18 * k;
  let last = -1, white = 0;
  for (let y = 0; y < H; y++) {
    let ink = 0; for (let i = (y * W) * 4, e = i + W * 4; i < e; i += 8) if (d[i] + d[i + 1] + d[i + 2] < 600) { ink++; if (ink > 1) break; }
    if (ink > 1) { if (last >= 0 && white >= gapPx) break; last = y; white = 0; } else if (last >= 0) white++;
  }
  return last < 0 ? H : Math.min(H, Math.round(last + 2.5 * k));
}
async function bankStitch(pages, boxes) {
  const parts = []; for (const b of boxes) parts.push(await bankCrop(pages[b.p], b));
  const k = Math.min(...parts.map(p => p.k)), gap = parts.length > 1 ? 2 : 0;
  const w = Math.max(...parts.map(p => p.w)), h = parts.reduce((a, p) => a + p.h, 0) + gap * (parts.length - 1);
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  let y = 0; parts.forEach(p => { x.drawImage(p.c, 0, Math.round(y * k), Math.round(p.w * k), Math.round(p.h * k)); y += p.h + gap; });
  let url = c.toDataURL('image/webp', .86); if (url.length > 600000) url = c.toDataURL('image/webp', .7);
  if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', .85);
  return { url, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, canvas: c };
}
/* 해설판 문제집: 파란 글씨(정답 ✓·○×·고친 말·해설)를 흰색으로 지워 깨끗한 문제 그림을 만들어요.
   돌려주는 값 {canvas, n}: n = 지운 파란 점 수(적으면 학생용 = 파란 글씨 없음) */
function bankStripBlue(src) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data; let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx !== b || mx < 90 || mx - mn < 12 || (mx - mn) / mx < .06) continue;
    const h = 240 + 60 * (r - g) / (mx - mn);   // 색상각: 파랑이 가장 밝은 색일 때(180 청록 ~ 240 파랑 ~ 300 자주)
    if (h < 185 || h > 250) continue;
    d[i] = d[i + 1] = d[i + 2] = 255; if (mx - mn > 40) n++;
  }
  x.putImageData(im, 0, 0);
  return { canvas: c, n };
}
/* 아래쪽 흰 여백 잘라 내기(파란 해설을 지운 뒤 남는 빈칸) */
function trimWhiteBottom(c, pad = 12) {
  const x = c.getContext('2d'), W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data; let last = 0;
  for (let y = H - 1; y >= 0 && !last; y--) for (let i = y * W * 4, e = i + W * 4; i < e; i += 8) if (d[i] + d[i + 1] + d[i + 2] < 690) { last = y; break; }
  const h = Math.min(H, last + pad); if (h >= H - 2 || h < 20) return c;
  const t = document.createElement('canvas'); t.width = W; t.height = h; t.getContext('2d').drawImage(c, 0, 0); return t;
}
const canvasUrl = c => { let url = c.toDataURL('image/webp', .86); if (url.length > 600000) url = c.toDataURL('image/webp', .7); if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', .85); return url; };
const bankTextIn = (P, b) => P.items.filter(it => it.x + it.w / 2 >= b.x && it.x + it.w / 2 <= b.x + b.w && it.y + it.h / 2 >= b.y && it.y + it.h / 2 <= b.y + b.h)
  .sort((a, c) => Math.abs(a.y - c.y) < 1.2 ? a.x - c.x : a.y - c.y).map(it => it.s.trim()).join(' ').replace(/\s+/g, ' ').slice(0, 4000);


/* 칸 그리기 화면. el 안에 쪽들을 그리고, 칸을 끌어 만들고·옮기고·크기 바꿔요.
   S.boxes = [{id,p,x,y,w,h,kind:'q'|'s',n,nb}] (mm) */
function cutter(el, onChange) {
  const S = { pages: [], boxes: [], sel: null, mode: 'q', seq: 0 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pct = (v, t) => (v / t * 100).toFixed(3) + '%';
  const nextN = kind => Math.max(0, ...S.boxes.filter(b => b.kind === kind).map(b => b.n)) + 1;
  function drawPages() {
    el.innerHTML = S.pages.map((P, i) => `<div class="pg" data-p="${i}" style="aspect-ratio:${P.wMm}/${P.hMm}"><div class="ov"></div><span class="pn">${i + 1}쪽</span></div>`).join('');
    S.pages.forEach((P, i) => el.querySelector(`[data-p="${i}"]`).prepend(P.canvas));
  }
  function drawBoxes(p) {
    const P = S.pages[p], ov = el.querySelector(`[data-p="${p}"] .ov`); if (!ov) return;
    ov.innerHTML = S.boxes.filter(b => b.p === p).map(b => `<div class="bx ${b.kind}${b.passage ? ' pass' : ''}${b.id === S.sel ? ' on' : ''}" data-id="${b.id}" style="left:${pct(b.x, P.wMm)};top:${pct(b.y, P.hMm)};width:${pct(b.w, P.wMm)};height:${pct(b.h, P.hMm)}"><span class="lb"${b.passage && !b.first ? ' hidden' : ''}>${b.kind === 's' ? '해설 ' : ''}${b.passage ? `공통 지문 → ${b.pa === b.pb ? b.n : `${b.pa}~${b.pb}`}번에 붙여요` : b.n}</span>${b.id === S.sel ? ['nw', 'ne', 'sw', 'se'].map(h => `<i class="${h}" data-h="${h}"></i>`).join('') : ''}</div>`).join('');
  }
  const drawAll = () => { S.pages.forEach((_, p) => drawBoxes(p)); onChange && onChange(); };
  el.addEventListener('pointerdown', e => {
    const ov = e.target.closest('.ov'); if (!ov || e.button) return; e.preventDefault();
    const p = +ov.parentElement.dataset.p, P = S.pages[p], r = ov.getBoundingClientRect();
    const mm = ev => [clamp((ev.clientX - r.left) / r.width * P.wMm, 0, P.wMm), clamp((ev.clientY - r.top) / r.height * P.hMm, 0, P.hMm)];
    const [x0, y0] = mm(e), bEl = e.target.closest('.bx');
    let b, mode, orig, moved = false;
    if (bEl) { b = S.boxes.find(x => x.id === +bEl.dataset.id); mode = e.target.dataset.h || 'move'; orig = { ...b }; if (S.sel !== b.id) { S.sel = b.id; drawAll(); } }
    else { b = { id: ++S.seq, p, x: x0, y: y0, w: 0, h: 0, kind: S.mode, n: nextN(S.mode) }; mode = 'new'; }
    ov.setPointerCapture(e.pointerId);
    const mv = ev => { const [x, y] = mm(ev); moved = true;
      if (mode === 'new') { Object.assign(b, { x: Math.min(x0, x), y: Math.min(y0, y), w: Math.abs(x - x0), h: Math.abs(y - y0) }); if (!S.boxes.includes(b) && b.w > 4 && b.h > 4) { S.boxes.push(b); S.sel = b.id; } }
      else if (mode === 'move') { b.x = clamp(orig.x + x - x0, 0, P.wMm - b.w); b.y = clamp(orig.y + y - y0, 0, P.hMm - b.h); }
      else { let L = orig.x, T = orig.y, R = orig.x + orig.w, B = orig.y + orig.h;
        if (mode.includes('w')) L = Math.min(x, R - 4); if (mode.includes('e')) R = Math.max(x, L + 4); if (mode.includes('n')) T = Math.min(y, B - 4); if (mode.includes('s')) B = Math.max(y, T + 4);
        Object.assign(b, { x: L, y: T, w: R - L, h: B - T }); }
      if (mode !== 'move' && b.nb) b.nb = null;
      drawBoxes(p); };
    const up = () => { ov.removeEventListener('pointermove', mv); ov.removeEventListener('pointerup', up); ov.removeEventListener('pointercancel', up);
      if (mode === 'new' && S.boxes.includes(b)) { const f = bankNumIn(P, b); if (f) { if (!S.boxes.some(o => o !== b && o.kind === b.kind && o.n === f.n)) b.n = f.n; b.nb = f.n === b.n ? f.nb : null; } }
      if (mode === 'new' && !S.boxes.includes(b) && !moved) S.sel = null;
      drawAll(); };
    ov.addEventListener('pointermove', mv); ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
  });
  const onKey = e => { if (!S.sel || !el.isConnected || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); S.boxes = S.boxes.filter(b => b.id !== S.sel); S.sel = null; drawAll(); } };
  document.addEventListener('keydown', onKey);
  // 작업 창은 다른 화면에 갔다 와도 남아 있어서 지우지 않아요(onKey가 화면에 붙어 있을 때만 움직여요)
  return {
    S,
    async open(files) { const pages = []; for (const f of files) pages.push(...await bankPagesFrom(f)); if (!pages.length) throw new Error('쪽이 없어요'); S.pages = pages; S.boxes = []; S.sel = null; drawPages(); return pages; },
    auto(kind, opts) { const found = bankDetect(S.pages, kind || S.mode, opts).map(b => ({ ...b, id: ++S.seq })); if (found.length) { S.boxes = S.boxes.filter(b => b.kind !== (kind || S.mode)).concat(found); S.sel = null; } drawAll(); return found.length; },
    setMode(m) { S.mode = m; },
    select(id) { S.sel = id; drawAll(); el.querySelector(`.bx[data-id="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
    remove(id) { S.boxes = S.boxes.filter(b => b.id !== id); if (S.sel === id) S.sel = null; drawAll(); },
    clear() { S.boxes = []; S.sel = null; drawAll(); },
    redraw: drawAll,
    /* 번호별로 묶기: Map(n → [칸들], 읽는 순서) */
    groups(kind) { const m = new Map(); [...S.boxes].filter(b => b.kind === kind).sort((a, b) => a.p - b.p || (a.x > S.pages[a.p].wMm * .42) - (b.x > S.pages[b.p].wMm * .42) || a.y - b.y).forEach(b => { if (!m.has(b.n)) m.set(b.n, []); m.get(b.n).push(b); }); return new Map([...m].sort((a, b) => a[0] - b[0])); },
  };
}
