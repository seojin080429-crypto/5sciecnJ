// 문제 보여 주기(HTML 미리보기)·한글 파일 만들기·한글 뷰어(rhwp)로 그리기
'use strict';
/* 한글 수식 스크립트 → 읽기 쉬운 HTML (화면 미리보기용, 정확한 모양은 '한글 미리보기'에서) */
function eqHtml(s) {
  let t = esc(String(s).trim());
  t = t.replace(/\b(rm|it|bold|RM|IT)\s+/g, '').replace(/\b(rm|RM|it|IT)(?=[A-Z0-9(])/g, '');
  t = t.replace(/\s+([_^])/g, '$1');   // 한글 수식은 첨자 앞 띄어쓰기를 무시해요(H _{2} → H₂)
  const grp = '\\{([^{}]*)\\}';
  for (let i = 0; i < 3; i++) t = t.replace(new RegExp(grp + '\\s*over\\s*' + grp, 'g'), '<span style="display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;font-size:.85em;line-height:1.1"><span style="border-bottom:1px solid currentColor;padding:0 2px">$1</span><span>$2</span></span>');
  t = t.replace(/\bBOX\s*\{([^{}]*)\}/gi, '<span style="border:1px solid currentColor;padding:0 3px">$1</span>');
  t = t.replace(/sqrt\s*\{([^{}]*)\}/g, '√<span style="border-top:1px solid currentColor">$1</span>');
  t = t.replace(/\^\s*\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/_\s*\{([^{}]*)\}/g, '<sub>$1</sub>').replace(/\^\s*(\S)/g, '<sup>$1</sup>').replace(/_\s*(\S)/g, '<sub>$1</sub>');
  const sym = { TIMES: '×', times: '×', cdot: '·', '-&gt;': '→', rarrow: '→', larrow: '←', lrarrow: '↔', RARROW: '⇒', LARROW: '⇐', uparrow: '↑', downarrow: '↓', DOWNARROW: '⇓', UPARROW: '⇑', EXARROW: '⇄', LRARROW: '⇔', DEG: '°', deg: '°', '\\+-': '±', alpha: 'α', beta: 'β', gamma: 'γ', DELTA: 'Δ', Delta: 'Δ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', omega: 'ω', rho: 'ρ', LEFT: '', RIGHT: '', '~': '\u00a0', '`': '\u2009' };
  for (const [k, v] of Object.entries(sym)) t = t.replace(new RegExp((/^\w/.test(k) ? '\\b' : '') + k + (/\w$/.test(k) ? '\\b' : ''), 'g'), v);
  // 한글 수식은 그냥 띄어쓰기를 무시해요(띄우려면 ~ 나 `) → 태그 밖 띄어쓰기는 지워요(2 Cu O → 2CuO)
  return t.replace(/[{}]/g, '').replace(/(<[^>]*>)|[ \t\r\n]+/g, (m, tag) => tag || '').replace(/(<[^>]*>)|([+=])/g, (m, tag, op) => tag || `\u2009${op}\u2009`).replace(/<(sup|sub)>([^<]*)<\/\1>/g, (m, tg, c) => `<${tg}>${c.replace(/\u2009/g, '')}</${tg}>`);
}
const figUrl = f => f ? (f.use === 'gen' && f.gen ? f.gen : f.orig) : null;
function lineHtml(line, figs) {
  return esc(line).replace(/\$([^$]+)\$/g, (_, e) => `<span class="eq${/^\s*rm(?![a-z])/i.test(e) ? ' rm' : ''}">${eqHtml(e.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"))}</span>`)
    .replace(/\[\[그림\s*(\d+)\]\]/g, (_, n) => { if (figs === false) return `<span class="tag">그림 ${n}</span>`; const f = figs?.[n - 1], u = figUrl(f); return u ? `<img class="fig" src="${u}" style="width:${Math.round((f.w_mm || 40) * 3.2)}px;max-width:100%" alt="그림 ${n}">` : `<span class="fig miss">그림 ${n} 없음</span>`; });
}
const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];
/* 표로 된 선지: 테두리 있는 표 / 열 제목 밑줄만 있는 표(좁으면 한 줄에 두 개씩) */
function choiceTabHtml(T, figs, chars) {
  const num = i => CIRC[i] || i + 1, c = x => lineHtml(x, figs), per = T.line ? 1 : Hwpx.tabLayout(T, chars).per, hasHead = T.head.some(Boolean);
  const head = () => `<td class="n"></td>${T.head.map(x => `<th>${x ? `<span>${c(x)}</span>` : ''}</th>`).join('')}`, row = i => T.rows[i] ? `<td class="n">${num(i)}</td>${T.rows[i].map(x => `<td>${c(x)}</td>`).join('')}` : '';
  let b = hasHead ? `<tr class="h">${Array.from({ length: per }, () => head()).join('')}</tr>` : '';
  for (let i = 0; i < T.rows.length; i += per) b += `<tr>${Array.from({ length: per }, (_, k) => row(i + k)).join('')}</tr>`;
  return `<table class="chtab${T.line ? ' line' : ''}">${b}</table>`;
}
function typedHtml(t, opt = {}) {
  if (!t) return '<p class="dim">타이핑한 내용이 없어요.</p>';
  const figs = t.figs || [];
  let h = Hwpx.bogiSplit(String(t.stem || '').split('\n')).map((sg, i) => sg.box ? `<div class="bogi"><p class="bt">&lt; 보 기 &gt;</p>${sg.items.map(ln => `<p>${lineHtml(ln, figs)}</p>`).join('')}</div>` : `<p>${i === 0 && opt.num ? `<b>${opt.num}.</b> ` : ''}${lineHtml(sg.ln, figs)}</p>`).join('');
  const ch = (t.choices || []), T = Hwpx.choiceTable(t);
  if (T) h += choiceTabHtml(T, figs, opt.chars || 34);
  else if (ch.length) { const long = ch.some(c => String(c).replace(/\$[^$]*\$/g, 'xx').length > 12); h += `<ol class="ch${long ? ' col' : ''}">${ch.map((c, i) => `<li>${CIRC[i] || i + 1} ${lineHtml(String(c), figs)}</li>`).join('')}</ol>`; }
  if (opt.answer) { h += `<p style="margin-top:10px"><b>정답</b> ${esc(t.answer || '')}</p>`; if (t.explain) h += String(t.explain).split('\n').map(ln => `<p class="dim">${lineHtml(ln, figs)}</p>`).join(''); }
  return `<div class="qv">${h}</div>`;
}

/* 그림 data URL → HWPX에 넣을 PNG 바이트 */
async function figBytes(url) {
  url = await asDataUrl(url).catch(e => { console.warn('그림 받기 실패', e); return null; });   // Drive 주소면 받아 와요
  const p = dataUrlParts(url); if (!p) return null;
  if (/png|jpe?g/.test(p.mime)) return { bytes: b64.toBytes(p.data), ext: p.mime.includes('png') ? 'png' : 'jpg' };
  const c = await urlToCanvas(url); return { bytes: b64.toBytes(c.toDataURL('image/png').split(',')[1]), ext: 'png' };
}
/* 문제 여러 개 → 한글 문서(문단+그림). opts: {title, cols, withAnswer, answerSheet, codes, startNo} */
/* 선생님 시험지 양식(Miro 모의고사, 정서진 12-12): A3 2단, 첫 쪽 머리(부제·교시·영역 제목·성명/수험번호·굵은 줄), 유의 사항 상자, 쪽 아래 '쪽/전체'·저작권 */
const MIRO_NOTICE = ['답안지에 인적사항과 과목코드를 정확히 기입하세요.', '문제를 잘 읽고 선다형에 맞는 답의 번호를 찾아 답안지에 ▌표를 하고 서답형 문항은 답란에 정확히 쓰세요.', 'OMR카드의 표기는 컴퓨터용 사인펜을 사용합니다.', 'OMR 카드는 수정 테이프를 사용할 수 있으나 서답형 답안에는 수정 테이프를 사용하지 않고 두 줄을 긋고 수정합니다.', '문항에 따라 배점이 다르니 유의하세요.'];
function miroHead(o, nMc, nSa) {
  const head = [];
  head.push({ align: 'CENTER', runs: [{ t: o.sub || o.title || '', cp: 11 }] });
  head.push({ align: 'CENTER', full: bw => [{ grid: { widths: [Math.round(bw * 0.17), Math.round(bw * 0.66), bw - Math.round(bw * 0.17) - Math.round(bw * 0.66)], bf: 5, pad: [200, 100], mt: 200, mb: 100, rows: [[
    { paras: [{ align: 'CENTER', runs: [{ t: `제 ${o.period || 4} 교시`, cp: 14 }] }], bf: 3, h: o.form === 'miro4' ? 1500 : 2000 },
    { paras: [{ align: 'CENTER', runs: [{ t: o.area || '과학탐구 영역', cp: 12 }, { t: o.subj ? ` ${o.subj}` : '', cp: 11 }] }], h: 2000 },
    { paras: [{}], h: 2000 }]] } }] });
  // 성명 / 수험번호 칸
  const mm = 7200 / 25.4, c = (t, w, bf = 3, cp = 14) => ({ paras: [{ align: 'CENTER', runs: t ? [{ t, cp }] : [] }], bf, h: 1900, _w: Math.round(w * mm) });
  const k = o.form === 'miro4' ? 0.78 : 1, cells = [c('성명', 16 * k), c('', 40 * k), c('', 6 * k, 5), c('수험번호', 22 * k), ...Array.from({ length: 9 }, (_, i) => c(i === 5 ? '–' : '', 6.5 * k))];
  head.push({ align: 'CENTER', runs: [{ grid: { widths: cells.map(x => x._w), bf: 5, pad: [100, 60], mt: 0, mb: 200, rows: [cells] } }] });
  head.push({ full: bw => [{ grid: { widths: [bw], bf: 4, pad: [0, 0], rows: [[{ paras: [{}], h: 300 }]] } }] });
  const notice = (o.notice && o.notice.length ? o.notice : MIRO_NOTICE).concat(nMc + nSa ? [`선다형 ( ${nMc} )문항, 서답형 ( ${nSa} )문항.`] : []);
  const body = [{ box: [{ align: 'PLAIN', runs: [{ t: '※ 시험 시 유의 사항', cp: 14 }] }, ...notice.map(t => ({ align: 'NOTE', runs: [{ t: '○ ' + t, cp: 13 }] }))] }, { runs: [] }];
  return { head, body };
}
/* 문제 아래 작은 줄: 문제 코드 · 출처 · 난이도 (시험지 만들기 '포함할 항목') */
const DIFF_TXT = ['', '1(하)', '2(하)', '3(하)', '4(중)', '5(중)', '6(중상)', '7(상)', '8(상)', '9(상)'];
function qMeta(q, o) {
  const L = [];
  if (o.codes !== false && q.code) L.push(q.code);
  if (o.showSrc) { const s = [q.year, q.school, q.source, q.book_page ? q.book_page + '쪽' : '', q.source_q ? q.source_q + '번' : ''].filter(Boolean).join(' '); if (s) L.push(s); }
  if (o.showDiff && q.level) L.push('난이도 ' + (DIFF_TXT[q.level] || q.level));
  return L.length ? L.join(' · ') : null;
}
const todayTxt = () => { const d = new Date(); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
async function buildHwpx(qs, opts = {}) {
  const images = {}, paras = [], QR = [];   // QR = 문제마다 [첫 문단, 끝 문단] (paras 번호)
  // 양식: miro(A3) · miro4(같은 모양 A4) · plain(예전 간단)
  const miro = opts.form === 'miro' || opts.form === 'miro4', a4 = opts.form === 'miro4', cols = miro ? 2 : opts.cols || 1;
  const colChars = miro ? (a4 ? 25 : 31) : cols === 2 ? 19 : 41, figMax = miro ? (a4 ? 78 : 115) : cols === 2 ? 80 : 160;
  let head = null;
  if (miro) {
    const nSa = qs.filter(q => (q.kind || (q.typed?.choices?.length ? 'mc' : 'sa')) !== 'mc').length;
    const m = miroHead(opts.showDate ? { ...opts, sub: `${opts.sub || opts.title || ''}   (출제일 ${todayTxt()})` } : opts, qs.length - nSa, nSa); head = m.head; paras.push(...m.body);
  } else if (opts.title) { paras.push({ align: 'CENTER', runs: [{ t: opts.title, title: true }] }); if (opts.showDate) paras.push({ align: 'RIGHT', runs: [{ t: '출제일 ' + todayTxt(), code: true }] }); if (opts.sub) paras.push({ align: 'CENTER', runs: [{ t: opts.sub, code: true }] }); paras.push({ runs: [] }); }
  for (let i = 0; i < (opts.solOnly ? 0 : qs.length); i++) {
    const q = qs[i], t = q.typed || { stem: '', choices: [] }, key = `q${i}`;
    for (let k = 0; k < (t.figs || []).length; k++) { const u = figUrl(t.figs[k]); if (!u) continue; const fb = await figBytes(u); if (fb) images[`${key}f${k + 1}`] = fb; }
    const figKey = n => { const f = t.figs?.[n - 1]; return images[`${key}f${n}`] ? { img: `${key}f${n}`, w_mm: Math.min(figMax, f.w_mm || 40), h_mm: (f.h_mm || 30) * Math.min(1, figMax / (f.w_mm || 40)) } : null; };
    // 타이핑이 없는 문제(예전 자르기 문제)는 원본 그림을 통째로 넣어요
    const qStart = paras.length; QR.push([qStart]);
    if (!q.typed && q.img) { const fb = await figBytes(q.img); if (fb) { images[`${key}img`] = fb; const w = Math.min(figMax, q.w_mm || 80); paras.push({ runs: [{ t: (opts.startNo || 1) + i + '. ', b: true }] }, { runs: [{ img: `${key}img`, w_mm: w, h_mm: (q.h_mm || 40) * w / (q.w_mm || 80) }] }); } }
    else paras.push(...Hwpx.questionParas(t, { num: opts.noNum ? null : (opts.startNo || 1) + i, code: qMeta(q, opts), withAnswer: !!opts.withAnswer, figKey, colChars, pts: opts.showPts && opts.points ? opts.points[q.id] || null : null }));
    for (let k = qStart; k < paras.length - 1; k++) paras[k] = { ...paras[k], keep: true }; QR[QR.length - 1].push(paras.length - 1);   // 한 문제는 한 단에 같이(마지막 문단 빼고 '다음 문단과 함께')
    for (let g = 0; g < (miro ? (a4 ? 2 : 3) : 1); g++) paras.push({ runs: [] });   // 양식은 문제 사이를 넉넉히
  }
  if (opts.quick && !opts.solOnly && qs.length) {   // 빠른 정답: 번호·정답 표
    paras.push({ pageBreak: true, align: 'CENTER', runs: [{ t: '빠른 정답', title: true }] }, { runs: [] });
    const per = 5, rows = [];
    for (let i = 0; i < qs.length; i += per) rows.push(Array.from({ length: per }, (_, j) => { const q = qs[i + j]; if (!q) return { paras: [{}], h: 900 };
      const a = String(q.answer || q.typed?.answer || '').split('|').map(x => /^[1-7]$/.test(x.trim()) ? CIRC[+x.trim() - 1] : x).join(', ');
      return { paras: [{ align: 'CENTER', runs: [{ t: `${(opts.startNo || 1) + i + j}. `, b: true }, { t: a || '-' }] }], h: 900 }; }));
    paras.push({ full: (bw, cw) => [{ grid: { widths: Array(per).fill(Math.floor((cw - 200) / per)), bf: 3, pad: [100, 80], rows } }] }, { runs: [] });
  }
  if (opts.answerSheet || opts.solOnly) {
    paras.push({ pageBreak: !opts.solOnly, align: 'CENTER', runs: [{ t: '정답과 해설', title: true }] }, { runs: [] });
    qs.forEach((q, i) => { const t = q.typed || {};
      paras.push({ runs: [{ t: `${(opts.startNo || 1) + i}. `, b: true }, { t: `정답 ${q.answer || t.answer || ''}` }, ...(q.code ? [{ t: `  [${q.code}]`, code: true }] : [])] });
      if (t.explain) String(t.explain).split('\n').forEach(ln => paras.push({ runs: Hwpx.lineRuns(ln, () => null) }));
    });
  }
  const make = () => Hwpx.build({ cols, title: opts.title || '', paras, images, ...(miro ? { head, paper: a4 ? 'A4F' : 'A3', scale: a4 ? 0.95 : 1.1, headScale: a4 ? 0.72 : 1, colGap: a4 ? 6 : 8, footer: { copy: opts.copyright || '' } } : {}) });
  if (cols !== 2 || QR.length < 2 || opts.solOnly) return make();
  return fitColumns(make, paras, QR, head ? head.length : 0);
}
/* 한 문제(번호·발문·그림·보기·선지)는 반드시 한 단에(정서진 12-13). 문단마다 '다음 문단과 함께'도 켜 두지만,
   미리보기·한글 모두 확실하게 하려고 실제로 배치해 보고(rhwp) 단·쪽을 넘어가는 문제 앞에 '단 나누기'를 넣어 다음 단으로 통째로 옮겨요.
   한 단보다 긴 문제(이미 단 맨 위에서 시작)는 어쩔 수 없이 넘어가요. */
async function fitColumns(make, paras, QR, nHead) {
  let bytes = await make();
  let R; try { R = await rhwpLoad(); } catch (e) { console.warn('단 맞추기 못 함', e); return bytes; }
  const done = new Set();
  for (let round = 0; round < QR.length + 2; round++) {
    let d; try { d = new R.HwpDocument(bytes); } catch (e) { console.warn(e); return bytes; }
    const pw = (() => { try { const m = d.renderPageSvg(0).match(/<svg[^>]*\swidth="([\d.]+)/); return m ? +m[1] : 0; } catch { return 0; } })();
    const at = (pi, off) => { try { const r = JSON.parse(d.getCursorRect(0, pi, off)); return { page: r.pageIndex, col: pw && r.x > pw / 2 ? 1 : 0, y: r.y }; } catch { return null; } };
    const plen = pi => { try { return +d.getParagraphLength(0, pi) || 0; } catch { return 0; } };
    let fix = -1;
    for (const [s, e] of QR) {
      if (done.has(s)) continue;
      const a = at(nHead + s, 0); let e2 = e; while (e2 > s && !(paras[e2].runs || []).length && !paras[e2].choiceGrid && !paras[e2].choiceTab && !paras[e2].box) e2--;
      const b = at(nHead + e2, Math.max(0, plen(nHead + e2) - 1));
      if (!a || !b) continue;
      if (a.page === b.page && a.col === b.col) continue;
      const p0 = s > 0 ? at(nHead + s - 1, 0) : null;
      if (p0 && (p0.page !== a.page || p0.col !== a.col)) continue;   // 이미 단 맨 위에서 시작했는데도 길어서 넘어가는 문제
      fix = s; break;
    }
    try { d.free?.(); } catch {}
    if (fix < 0) break;
    done.add(fix);
    if (paras[fix].colBreak || paras[fix].pageBreak) continue;
    paras[fix] = { ...paras[fix], colBreak: true };
    bytes = await make();
  }
  return bytes;
}

/* 문제 하나 → 문제 파일(본문·보기·그림)과 해설 파일(정답·해설)을 따로 (정서진 12-12) */
const buildProblemHwpx = q => buildHwpx([q], { withAnswer: false });
const buildSolHwpx = q => buildHwpx([q], { solOnly: true, startNo: 1 });

/* ---------- rhwp(한글 뷰어, MIT)로 그리기 ---------- */
let RHWP = null;
async function rhwpLoad() {
  if (RHWP) return RHWP;
  const m = await import('./vendor/rhwp.js');
  await m.default({ module_or_path: new URL('vendor/rhwp_bg.wasm', location.href) });
  return RHWP = m;
}
async function hwpxSvgs(bytes, maxPages = 20) {
  const R = await rhwpLoad(); const d = new R.HwpDocument(bytes); const n = Math.min(maxPages, d.pageCount()); const out = [];
  for (let i = 0; i < n; i++) out.push(eqFontFix(d.renderPageSvg(i)));
  try { d.free?.(); } catch {}
  return out;
}
/* 한글 뷰어는 수식 글자를 'HancomEQN' 글꼴의 사용자 정의 영역(PUA) 글자로 그려요. 이 글꼴은 한컴오피스에만 있어서
   다른 PC에서는 □로 보여요(실제 한글 파일은 한컴오피스가 제 글꼴로 그려서 괜찮아요). 미리보기에서는 보통 글자로 바꿔 그려요. */
const EQ_PUA = (() => {
  const m = new Map(), put = (cp, ch, it) => m.set(cp, [ch, it]);
  for (let i = 0; i < 26; i++) { put(0xE000 + i, String.fromCharCode(65 + i), 1); put(0xE0E5 + i, String.fromCharCode(97 + i), 1); }
  for (let i = 1; i <= 9; i++) put(0xE033 + i, String(i), 0);
  put(0xE03D, '0', 0);
  for (let i = 0; i < 24; i++) { const g = i + (i > 16 ? 1 : 0); put(0xE085 + i, String.fromCharCode(0x391 + g), 1); put(0xE09D + i, String.fromCharCode(0x3B1 + g), 1); }   // 그리스 글자(ΔH, α …)
  for (const [cp, ch] of [[0xE046, '−'], [0xE047, '='], [0xE048, '+'], [0xE04F, ':'], [0xE052, ','], [0xE055, '&lt;'], [0xE056, '&gt;']]) put(cp, ch, 0);
  return m;
})();
function eqFontFix(svg) {
  return String(svg).replace(/<text([^>]*?)font-family="HancomEQN"([^>]*)>([^<]*)<\/text>/g, (all, a, b, txt) => {
    let it = false, hit = false;
    const t = [...txt].map(ch => { const cp = ch.codePointAt(0), e = EQ_PUA.get(cp);
      if (e) { hit = true; if (e[1]) it = true; return e[0]; }
      if (cp >= 0x1D6E2 && cp <= 0x1D6FA) { hit = it = true; return String.fromCharCode(0x391 + cp - 0x1D6E2); }   // 수학용 기울인 그리스 대문자
      if (cp >= 0x1D6FC && cp <= 0x1D714) { hit = it = true; return String.fromCharCode(0x3B1 + cp - 0x1D6FC); }   // 소문자
      return ch; }).join('');
    if (!hit && !/[A-Za-z0-9]/.test(txt)) return all;
    return `<text${a}font-family="'Times New Roman','Noto Serif','Batang',serif"${it ? ' font-style="italic"' : ''}${b}>${t}</text>`;
  });
}
/* HWP(옛 한글) → HWPX 바꾸기 */
async function hwpToHwpx(bytes) { const R = await rhwpLoad(); const d = new R.HwpDocument(bytes); const x = d.exportHwpx(); try { d.free?.(); } catch {} return x; }
/* SVG 한 쪽 → PNG(빈 여백 잘라 냄) */
async function svgToPng(svg, scale = 2) {
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode();
  const c = document.createElement('canvas'); c.width = im.naturalWidth * scale; c.height = im.naturalHeight * scale;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data; let L = c.width, R = 0, T = c.height, B = 0;
  for (let y = 0; y < c.height; y += 2) for (let xx = 0; xx < c.width; xx += 2) { const i = (y * c.width + xx) * 4; if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) { if (xx < L) L = xx; if (xx > R) R = xx; if (y < T) T = y; if (y > B) B = y; } }
  if (R <= L || B <= T) return null;
  const pad = 12 * scale, o = document.createElement('canvas'); o.width = Math.min(c.width, R - L + pad * 2); o.height = Math.min(c.height, B - T + pad * 2);
  const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, o.width, o.height); ox.drawImage(c, Math.max(0, L - pad), Math.max(0, T - pad), o.width, o.height, 0, 0, o.width, o.height);
  const pxPerMm = im.naturalWidth * scale / 210;
  let url = o.toDataURL('image/webp', .85); if (!url.startsWith('data:image/webp')) url = o.toDataURL('image/jpeg', .85);
  return { url, w_mm: Math.round(o.width / pxPerMm * 10) / 10, h_mm: Math.round(o.height / pxPerMm * 10) / 10 };
}
/* 한글 모양 미리보기: A4 한 쪽을 통째로 작게 보이지 않게 글이 있는 곳만 잘라 가로에 맞추고, 확대·축소 버튼을 둬요 */
let HWP_ZOOM = +localStorage.getItem('5cience-bank-hwpzoom') || 1;
function svgFitContent(svg) {
  const vb = svg.viewBox?.baseVal, R = svg.getBoundingClientRect(); if (!vb || !vb.width || !R.width) return;
  const k = vb.width / R.width; let L = Infinity, T = Infinity, Rr = -Infinity, B = -Infinity;
  for (const n of svg.querySelectorAll('text,path,line,polyline,polygon,image,rect,circle,ellipse')) {
    const r = n.getBoundingClientRect(); if (!r.width && !r.height) continue;
    if (r.width > R.width * .9 && r.height > R.height * .9) continue;   // 쪽 바탕
    if (n.tagName === 'rect' && /#fff|white/i.test(n.getAttribute('fill') || '') && !n.getAttribute('stroke')) continue;
    L = Math.min(L, r.left); T = Math.min(T, r.top); Rr = Math.max(Rr, r.right); B = Math.max(B, r.bottom);
  }
  if (!(Rr > L && B > T)) return;
  const pad = 8 * k, x = vb.x + (L - R.left) * k - pad, y = vb.y + (T - R.top) * k - pad, w = (Rr - L) * k + pad * 2, h = (B - T) * k + pad * 2;
  svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`); svg.removeAttribute('width'); svg.removeAttribute('height');
}
async function hwpxPreviewInto(el, bytes) {
  el.innerHTML = '<p class="empty">한글 모양으로 그리는 중…</p>';
  try {
    const svgs = await hwpxSvgs(bytes, 6);
    el.innerHTML = `<div class="bar zoombar"><span class="cap dim">한글 모양(글 있는 곳만)</span><span class="sp"></span><button type="button" class="btn sm" data-z="-">−</button><button type="button" class="btn sm" data-z="1">맞춤</button><button type="button" class="btn sm" data-z="+">+</button></div>`
      + svgs.map(s => `<div class="hwpprev"><div class="hwpz">${s}</div></div>`).join('');
    const apply = () => { el.querySelectorAll('.hwpz').forEach(z => { z.style.width = Math.round(HWP_ZOOM * 100) + '%'; }); localStorage.setItem('5cience-bank-hwpzoom', HWP_ZOOM); };
    el.querySelectorAll('.hwpz svg').forEach(svgFitContent); apply();
    el.querySelector('.zoombar').onclick = e => { const b = e.target.closest('[data-z]'); if (!b) return; const z = b.dataset.z;
      HWP_ZOOM = z === '1' ? 1 : Math.min(3, Math.max(.5, Math.round((HWP_ZOOM + (z === '+' ? .25 : -.25)) * 100) / 100)); apply(); };
  }
  catch (e) { el.innerHTML = `<p class="msg bad">한글 미리보기를 못 그렸어요: ${esc(e.message || e)}</p>`; }
}
