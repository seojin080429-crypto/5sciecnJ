// 문제 보여 주기(HTML 미리보기)·한글 파일 만들기·한글 뷰어(rhwp)로 그리기
'use strict';
/* 한글 수식 스크립트 → 읽기 쉬운 HTML (화면 미리보기용, 정확한 모양은 '한글 미리보기'에서) */
function eqHtml(s) {
  let t = esc(String(s).trim());
  t = t.replace(/\b(rm|it|bold|RM|IT)\s+/g, '');
  const grp = '\\{([^{}]*)\\}';
  for (let i = 0; i < 3; i++) t = t.replace(new RegExp(grp + '\\s*over\\s*' + grp, 'g'), '<span style="display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;font-size:.85em;line-height:1.1"><span style="border-bottom:1px solid currentColor;padding:0 2px">$1</span><span>$2</span></span>');
  t = t.replace(/sqrt\s*\{([^{}]*)\}/g, '√<span style="border-top:1px solid currentColor">$1</span>');
  t = t.replace(/\^\s*\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/_\s*\{([^{}]*)\}/g, '<sub>$1</sub>').replace(/\^\s*(\S)/g, '<sup>$1</sup>').replace(/_\s*(\S)/g, '<sub>$1</sub>');
  const sym = { TIMES: '×', times: '×', cdot: '·', '-&gt;': '→', EXARROW: '⇄', LRARROW: '⇔', DEG: '°', deg: '°', '\\+-': '±', alpha: 'α', beta: 'β', gamma: 'γ', DELTA: 'Δ', Delta: 'Δ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', omega: 'ω', rho: 'ρ', LEFT: '', RIGHT: '', '~': ' ', '`': ' ' };
  for (const [k, v] of Object.entries(sym)) t = t.replace(new RegExp((/^\w/.test(k) ? '\\b' : '') + k + (/\w$/.test(k) ? '\\b' : ''), 'g'), v);
  return t.replace(/[{}]/g, '').replace(/\s+/g, ' ');
}
const figUrl = f => f ? (f.use === 'gen' && f.gen ? f.gen : f.orig) : null;
function lineHtml(line, figs) {
  return esc(line).replace(/\$([^$]+)\$/g, (_, e) => `<span class="eq">${eqHtml(e.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"))}</span>`)
    .replace(/\[\[그림\s*(\d+)\]\]/g, (_, n) => { const f = figs?.[n - 1], u = figUrl(f); return u ? `<img class="fig" src="${u}" style="width:${Math.round((f.w_mm || 40) * 3.2)}px;max-width:100%" alt="그림 ${n}">` : `<span class="fig miss">그림 ${n} 없음</span>`; });
}
const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];
function typedHtml(t, opt = {}) {
  if (!t) return '<p class="dim">타이핑한 내용이 없어요.</p>';
  const figs = t.figs || [];
  let h = String(t.stem || '').split('\n').map((ln, i) => `<p>${i === 0 && opt.num ? `<b>${opt.num}.</b> ` : ''}${lineHtml(ln, figs)}</p>`).join('');
  const ch = (t.choices || []);
  if (ch.length) { const long = ch.some(c => String(c).replace(/\$[^$]*\$/g, 'xx').length > 12); h += `<ol class="ch${long ? ' col' : ''}">${ch.map((c, i) => `<li>${CIRC[i] || i + 1} ${lineHtml(String(c), figs)}</li>`).join('')}</ol>`; }
  if (opt.answer) { h += `<p style="margin-top:10px"><b>정답</b> ${esc(t.answer || '')}</p>`; if (t.explain) h += String(t.explain).split('\n').map(ln => `<p class="dim">${lineHtml(ln, figs)}</p>`).join(''); }
  return `<div class="qv">${h}</div>`;
}

/* 그림 data URL → HWPX에 넣을 PNG 바이트 */
async function figBytes(url) {
  const p = dataUrlParts(url); if (!p) return null;
  if (/png|jpe?g/.test(p.mime)) return { bytes: b64.toBytes(p.data), ext: p.mime.includes('png') ? 'png' : 'jpg' };
  const c = await urlToCanvas(url); return { bytes: b64.toBytes(c.toDataURL('image/png').split(',')[1]), ext: 'png' };
}
/* 문제 여러 개 → 한글 문서(문단+그림). opts: {title, cols, withAnswer, answerSheet, codes, startNo} */
async function buildHwpx(qs, opts = {}) {
  const images = {}, paras = [];
  if (opts.title) { paras.push({ align: 'CENTER', runs: [{ t: opts.title, title: true }] }); if (opts.sub) paras.push({ align: 'CENTER', runs: [{ t: opts.sub, code: true }] }); paras.push({ runs: [] }); }
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i], t = q.typed || { stem: '', choices: [] }, key = `q${i}`;
    for (let k = 0; k < (t.figs || []).length; k++) { const u = figUrl(t.figs[k]); if (!u) continue; const fb = await figBytes(u); if (fb) images[`${key}f${k + 1}`] = fb; }
    const figKey = n => { const f = t.figs?.[n - 1]; return images[`${key}f${n}`] ? { img: `${key}f${n}`, w_mm: Math.min(opts.cols === 2 ? 80 : 160, f.w_mm || 40), h_mm: (f.h_mm || 30) * Math.min(1, (opts.cols === 2 ? 80 : 160) / (f.w_mm || 40)) } : null; };
    // 타이핑이 없는 문제(예전 자르기 문제)는 원본 그림을 통째로 넣어요
    if (!q.typed && q.img) { const fb = await figBytes(q.img); if (fb) { images[`${key}img`] = fb; const w = Math.min(opts.cols === 2 ? 80 : 160, q.w_mm || 80); paras.push({ runs: [{ t: (opts.startNo || 1) + i + '. ', b: true }] }, { runs: [{ img: `${key}img`, w_mm: w, h_mm: (q.h_mm || 40) * w / (q.w_mm || 80) }] }); } }
    else paras.push(...Hwpx.questionParas(t, { num: opts.noNum ? null : (opts.startNo || 1) + i, code: opts.codes === false ? null : q.code, withAnswer: !!opts.withAnswer, figKey }));
    paras.push({ runs: [] });
  }
  if (opts.answerSheet) {
    paras.push({ pageBreak: true, align: 'CENTER', runs: [{ t: '정답과 해설', title: true }] }, { runs: [] });
    qs.forEach((q, i) => { const t = q.typed || {};
      paras.push({ runs: [{ t: `${(opts.startNo || 1) + i}. `, b: true }, { t: `정답 ${q.answer || t.answer || ''}` }, ...(q.code ? [{ t: `  [${q.code}]`, code: true }] : [])] });
      if (t.explain) String(t.explain).split('\n').forEach(ln => paras.push({ runs: Hwpx.lineRuns(ln, () => null) }));
    });
  }
  return Hwpx.build({ cols: opts.cols || 1, title: opts.title || '', paras, images });
}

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
  for (let i = 0; i < n; i++) out.push(d.renderPageSvg(i));
  try { d.free?.(); } catch {}
  return out;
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
async function hwpxPreviewInto(el, bytes) {
  el.innerHTML = '<p class="empty">한글 모양으로 그리는 중…</p>';
  try { const svgs = await hwpxSvgs(bytes, 6); el.innerHTML = svgs.map(s => `<div class="hwpprev">${s}</div>`).join(''); }
  catch (e) { el.innerHTML = `<p class="msg bad">한글 미리보기를 못 그렸어요: ${esc(e.message || e)}</p>`; }
}
