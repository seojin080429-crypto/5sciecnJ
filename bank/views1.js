// 화면 1: 홈 · PDF로 문제 올리기 · 확인 기다리는 문제 · 문제 확인/고치기 · 기존 한글 문제 옮기기
'use strict';
const Q_COLS = 'id, code, category, origin_id, variant_no, subject, units, difficulty, kind, answer, w_mm, h_mm, source, source_q, source_kind, book_page, year, school, feature, status, review, created_at, updated_at, created_by, dup, dup_ok, shared, tags';
const catTag = c => `<span class="tag ${esc(c)}">${esc(CAT[c] || c)}</span>`;
const revTag = r => r?.pending ? `<span class="tag" title="${esc(r.pending.error || '')}">${(r.pending.tries || 0) >= 3 ? '타이핑 실패 · 다시 타이핑' : '타이핑 기다림'}</span>` : !r || r.level === 'none' ? '' : r.level === 'red' ? '<span class="tag red">검수 빨강</span>' : r.level === 'yellow' ? '<span class="tag yellow">검수 노랑</span>' : '<span class="tag ok">검수 통과</span>';

/* ---------- 저장 공통 ---------- */
/* 문제 저장: 새 문제면 insert(코드는 서버가 붙임), done이면 한글 파일도 만들어 저장 */
/* ---------- 중복 문제 검사 (정서진 12-13) ----------
   본문+선지 글자에서 한글·영문·숫자만 남겨 3글자 조각으로 나누고, 겹치는 비율(Dice)이 85% 넘으면 '중복 의심'.
   변형 문제(원본-변형, 같은 원본의 변형끼리)는 일부러 비슷하니 빼요. 글자가 너무 적은 문제(그림만 있는 문제)도 빼요. */
const DUP_MIN = 0.85, DUP_LEN = 25;
const dupNorm = t => String(t || '').toLowerCase().replace(/\[\[그림\d+\]\]/g, '').replace(/[^0-9a-z가-힣]/g, '').slice(0, 1500);
function dupRow(q) { const n = dupNorm(q.body_text), g = new Set(); for (let i = 0; i + 3 <= n.length; i++) g.add(n.slice(i, i + 3)); return { id: q.id, code: q.code, origin_id: q.origin_id || null, dup_ok: !!q.dup_ok, dup: q.dup || null, n, g }; }
const dupRelated = (a, b) => a.id === b.id || a.origin_id === b.id || b.origin_id === a.id || (!!a.origin_id && a.origin_id === b.origin_id);
function dupSim(a, b) { if (!a.g.size || !b.g.size) return 0; const r = Math.min(a.n.length, b.n.length) / Math.max(a.n.length, b.n.length); if (r < 0.6) return 0;
  const [x, y] = a.g.size < b.g.size ? [a.g, b.g] : [b.g, a.g]; let c = 0; for (const k of x) if (y.has(k)) c++; return 2 * c / (a.g.size + b.g.size); }
function dupFind(me, rows) { if (me.n.length < DUP_LEN) return null; const out = [];
  for (const o of rows) { if (o.n.length < DUP_LEN || dupRelated(me, o)) continue; const s = dupSim(me, o); if (s >= DUP_MIN) out.push({ id: o.id, code: o.code, sim: Math.round(s * 100) }); }
  return out.length ? out.sort((a, b) => b.sim - a.sim).slice(0, 5) : null; }
let DUP_IDX = null;
async function dupIndex(force) {
  if (DUP_IDX && !force && Date.now() - DUP_IDX.at < 10 * 60e3) return DUP_IDX;
  const L = await fetchAll(() => sb.from('bank_questions').select('id, code, origin_id, body_text, dup, dup_ok').order('created_at'));
  DUP_IDX = { at: Date.now(), rows: L.map(dupRow) }; return DUP_IDX;
}
/* 저장할 때 이 문제 하나를 검사해서 dup 칸에 적어요(실패해도 저장은 그대로) */
async function dupCheckOne(q) {
  try { const idx = await dupIndex(); const me = dupRow(q); idx.rows = idx.rows.filter(x => x.id !== q.id); idx.rows.push(me);
    const d = q.dup_ok ? null : dupFind(me, idx.rows);
    if (JSON.stringify(d) !== JSON.stringify(q.dup || null)) { const u = await sb.from('bank_questions').update({ dup: d }).eq('id', q.id); if (!u.error) q.dup = d; }
  } catch (e) { console.warn('중복 검사 실패', e); }
  return q;
}
/* 전체 검사: 조각 일부를 뽑아 후보끼리만 비교해요(문제가 많아도 빨라요) */
async function dupScanAll(onStep = () => {}) {
  const idx = await dupIndex(true), rows = idx.rows.filter(r => r.n.length >= DUP_LEN), by = new Map();
  const pick = k => { let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0; return (h & 7) === 0; };
  rows.forEach((r, i) => { for (const k of r.g) if (pick(k)) { if (!by.has(k)) by.set(k, []); by.get(k).push(i); } });
  let changed = 0, found = 0;
  for (let i = 0; i < rows.length; i++) { const me = rows[i]; if (i % 200 === 0) { onStep(`${i}/${rows.length}`); await new Promise(r => setTimeout(r)); }
    const cnt = new Map(); for (const k of me.g) { const L = by.get(k); if (L && L.length < 400) for (const j of L) if (j !== i) cnt.set(j, (cnt.get(j) || 0) + 1); }
    const cand = [...cnt].filter(([, c]) => c >= 3).map(([j]) => rows[j]);
    const d = me.dup_ok ? null : dupFind(me, cand); if (d) found++;
    if (JSON.stringify(d) !== JSON.stringify(me.dup || null)) { const u = await sb.from('bank_questions').update({ dup: d }).eq('id', me.id); if (!u.error) { me.dup = d; changed++; } }
  }
  return { total: rows.length, found, changed };
}
const dupTag = q => q && q.dup?.length && !q.dup_ok ? `<span class="tag red" title="이미 있는 문제와 거의 같아요: ${esc(q.dup.map(d => `${d.code} ${d.sim}%`).join(', '))}">중복 의심</span>` : '';

async function saveQuestion(row, { done = false, id = null } = {}) {
  if (row.typed) row.body_text = [row.typed.stem, ...(row.typed.choice_table?.head || []), ...(row.typed.choices || [])].join(' ').replace(/\[\[그림\d+\]\]/g, ' ').replace(/\s+/g, ' ').slice(0, 4000);
  if (hasDataImg(row)) {   // 그림은 Drive에만, DB엔 주소만
    const cur = id ? (await sb.from('bank_questions').select('code, subject').eq('id', id).single()).data : null;
    await offloadRow(row, { code: cur?.code, subject: cur?.subject });
  }
  const r = id ? await sb.from('bank_questions').update(row).eq('id', id).select('*').single() : await sb.from('bank_questions').insert(row).select('*').single();
  if (r.error) throw r.error;
  const q = r.data;
  if (row.body_text != null) await dupCheckOne(q);
  if (done) await writeHwpx(q);
  return q;
}
async function writeHwpx(q) {
  const bytes = await buildProblemHwpx(q);   // 서버 사본은 문제 파일. 해설 파일은 Drive에 올릴 때 따로 만들어요
  let img = null;
  if (!q.img || q.category === 'variant' || (!q.source_q && q.typed)) {   // 원본 그림이 없는 문제는 한글 모양 그림을 저장해서 목록·오답노트에 써요
    try { const svgs = await hwpxSvgs(bytes, 1); const png = svgs[0] && await svgToPng(svgs[0]); if (png) img = png; } catch (e) { console.warn('미리보기 그림 실패', e); }
  }
  if (img) img.url = await offloadImg(img.url, `${q.code || q.id}_문제`, q.subject);
  // 한글 파일도 Drive에만: DB엔 주소(hwpx_url)만 두고 hwpx 칸은 비워요
  const hwpx_url = await putFile({ data: b64.fromBytes(bytes), mime: 'application/hwp+zip', name: q.code || q.id, subject: q.subject, type: '한글' });
  const f = await sb.from('bank_files').upsert({ question_id: q.id, hwpx: null, hwpx_url, size: bytes.length, updated_at: new Date().toISOString(), updated_by: ME.id, drive_synced_at: null }, { onConflict: 'question_id' });
  if (f.error) throw f.error;
  if (img) await sb.from('bank_questions').update({ img: img.url, w_mm: img.w_mm, h_mm: img.h_mm }).eq('id', q.id);
  if (ME.teacher) driveSyncQuiet();
  return bytes;
}

/* 구분·과목을 바꾸면 서버가 코드를 새로 붙여요(DB 060, 변형 코드도 따라 바뀜).
   확인 끝난 문제와 그 변형의 한글 파일을 다시 만들어 Drive 파일 이름·폴더도 새 코드로 맞춰요 */
async function rewriteAfterRecode(ids) {
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    const [a, b] = await Promise.all([sb.from('bank_questions').select('*').in('id', part), sb.from('bank_questions').select('*').in('origin_id', part)]);
    for (const q of [...(a.data || []), ...(b.data || [])]) if (q.status === 'done') { try { await writeHwpx(q); } catch (e) { console.warn('한글 파일 다시 만들기 실패', q.code, e); } }
  }
}

/* ---------- Drive 동기화 (선생님 PC) ---------- */
/* Drive 폴더(정서진 12-13): 'DB 파일/문제 DB/<과목>/한글'에 문제(<코드>.hwpx)와 해설(<코드>_해설.hwpx)을 나란히, 원본 그림(JPG)은 '…/<과목>/그림'.
   시험지는 'DB 파일/시험지 DB/<과목>/한글/<시험지 이름>.hwpx'. 파일 종류(한글·그림)별로 한 번 더 나눠요. 구분(자체·사설·변형)은 문제 코드(T·P·V)로 알 수 있어요. */
const DRIVE_ROOT = 'DB 파일';
const drivePath = (kind, q) => [DRIVE_ROOT, '문제 DB', q.subject || '과목 없음', kind === '그림' ? '그림' : '한글'];
const paperPath = p => [DRIVE_ROOT, '시험지 DB', p.subject || '과목 없음', '한글'];
/* 예전(0.2.6까지) '5CIENCE 문제은행/<구분>/<과목>'에 올린 파일을 새 폴더로 한 번 옮겨요 */
const LAYOUT_KEY = '5cience-bank-drive-layout';
/* 0.2.11: 이미 올린 문제도 문제 파일·해설 파일로 나눠 다시 만들어요(한글/문제, 한글/해설). 그림은 그림 폴더로 옮겨요. 0.2.24: 〈보기〉 테두리 상자 모양으로 한 번 더 다시 만들어요. */
/* 0.2.38: 'DB 파일/문제 DB/<과목>'으로 한 번 더 옮겨요(파일을 다시 만들며 옮겨서 예전 폴더는 비어요) */
async function driveRelayout() {
  if (localStorage.getItem(LAYOUT_KEY) === '5') return;
  const L = await sb.from('bank_files').select('question_id, drive_file_id, sol_drive_file_id, img_file_id, sol_file_id').not('drive_file_id', 'is', null).limit(5000);
  if (L.error) return;
  let bad = 0;
  for (const f of L.data) {
    const r = await sb.from('bank_questions').select('*').eq('id', f.question_id).maybeSingle(); const q = r.data; if (!q?.code) continue;
    try {
      const prob = b64.fromBytes(await buildProblemHwpx(q)), sol = b64.fromBytes(await buildSolHwpx(q));
      const fid = await invoke('drive_put', { jwt: await jwt(), path: drivePath('한글', q), name: `${q.code}.hwpx`, mime: 'application/hwp+zip', data: prob, fileId: f.drive_file_id });
      const sfid = await invoke('drive_put', { jwt: await jwt(), path: drivePath('한글', q), name: `${q.code}_해설.hwpx`, mime: 'application/hwp+zip', data: sol, fileId: f.sol_drive_file_id || null });
      for (const col of ['img_file_id', 'sol_file_id']) if (f[col]) await invoke('drive_move', { jwt: await jwt(), path: drivePath('그림', q), fileId: f[col] });
      await sb.from('bank_files').update({ drive_file_id: fid, sol_drive_file_id: sfid }).eq('question_id', q.id);
    } catch (e) { bad++; console.warn('Drive 다시 만들기 실패', q.code, e); }
  }
  if (!bad) localStorage.setItem(LAYOUT_KEY, '5');
}
/* 시험지(출제한 문제지)를 'DB 파일/시험지 DB/<과목>/<이름>.hwpx'로 올려요. 다른 PC에서 출제한 것도 선생님 PC가 만들어 올려요 */
async function drivePapers() {
  const L = await sb.from('bank_papers').select('*').is('drive_synced_at', null).limit(20);
  if (L.error) return;
  for (const p of L.data) {
    try {
      const qs = await pwFull(p.items || []); if (!qs.length) continue;
      const bytes = await buildHwpx(qs, pwOptsOf(p.title, p.opts || {}, p.points || {}));
      const name = `${String(p.title).replace(/[\\/:*?"<>|]/g, ' ').trim() || '시험지'}.hwpx`;
      const fid = await invoke('drive_put', { jwt: await jwt(), path: paperPath(p), name, mime: 'application/hwp+zip', data: b64.fromBytes(bytes), fileId: p.drive_file_id || null });
      await sb.from('bank_papers').update({ drive_file_id: fid, drive_synced_at: new Date().toISOString() }).eq('id', p.id).eq('updated_at', p.updated_at);
    } catch (e) { console.warn('시험지 Drive 올리기 실패', p.title, e); }
  }
}
let SYNCING = false, SYNC_AGAIN = false;
async function driveSyncQuiet() {
  if (!DESK || !ME?.teacher) return;
  if (SYNCING) { SYNC_AGAIN = true; return; }   // 올리는 중에 새로 확인 끝난 문제는 끝나고 한 번 더 돌아 올려요
  SYNCING = true; SYNC_AGAIN = false;
  try {
    const st = await invoke('drive_status', { jwt: await jwt() }).catch(() => null);
    if (!st || !st.connected) return;
    await driveRelayout().catch(e => console.warn(e));
    await drivePapers().catch(e => console.warn('시험지 올리기 실패', e));
    const todo = await sb.from('bank_files').select('question_id, drive_file_id, sol_drive_file_id, img_file_id, sol_file_id').is('drive_synced_at', null).limit(200);
    if (todo.error || !todo.data.length) return;
    const ids = todo.data.map(x => x.question_id);
    const qs = await sb.from('bank_questions').select('id, code, category, subject').in('id', ids);
    const byId = new Map((qs.data || []).map(q => [q.id, q]));
    for (const f of todo.data) {
      const q = byId.get(f.question_id); if (!q?.code) continue;
      const one = await sb.from('bank_files').select('hwpx, hwpx_url, updated_at').eq('question_id', q.id).single(); if (one.error) continue;
      if (!one.data.hwpx && one.data.hwpx_url) { try { one.data.hwpx = dataUrlParts(await asDataUrl(one.data.hwpx_url))?.data || null; } catch (e) { console.warn('한글 파일 받기 실패', q.code, e); } }
      if (!one.data.hwpx) continue;
      const path = drivePath('한글', q), spath = drivePath('한글', q), ipath = drivePath('그림', q);
      try {
        const full = await sb.from('bank_questions').select('*').eq('id', q.id).single();
        const sol = full.data ? b64.fromBytes(await buildSolHwpx(full.data)) : null;
        const fid = await invoke('drive_put', { jwt: await jwt(), path, name: `${q.code}.hwpx`, mime: 'application/hwp+zip', data: one.data.hwpx, fileId: f.drive_file_id || null });
        const sfid = sol ? await invoke('drive_put', { jwt: await jwt(), path: spath, name: `${q.code}_해설.hwpx`, mime: 'application/hwp+zip', data: sol, fileId: f.sol_drive_file_id || null }) : f.sol_drive_file_id || null;
        // 원본 문제·해설 그림도 Drive로 올리고, DB에는 가벼운 미리보기(webp)만 남겨요.
        const im = await sb.from('bank_questions').select('img, sol_img').eq('id', q.id).single();
        const up = {}, qUp = {};
        for (const [col, fcol, label] of [['img', 'img_file_id', '문제'], ['sol_img', 'sol_file_id', '해설']]) {
          const url = im.data?.[col], p = dataUrlParts(url);
          if (!p || (f[fcol] && !/^image\/png$/.test(p.mime))) continue;   // 이미 올렸고 미리보기로 바뀐 그림은 건너뛰어요
          // Drive에는 JPG로 올려요(원본 PNG는 크기가 커서). 실패하면 그대로.
          let data = p.data, mime = p.mime;
          if (mime === 'image/png') { try { data = (await urlToCanvas(url)).toDataURL('image/jpeg', 0.92).split(',')[1]; mime = 'image/jpeg'; } catch {} }
          const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
          up[fcol] = await invoke('drive_put', { jwt: await jwt(), path: ipath, name: `${q.code}_${label}.${ext}`, mime, data, fileId: f[fcol] || null });
          // (예전엔 여기서 DB에 webp 미리보기를 다시 넣었어요. 이제 그림은 Drive 주소만 둬요)
        }
        // 구분·과목이 바뀐 문제는 이미 올린 파일도 지금 폴더로 옮겨요(같은 폴더면 그대로)
        for (const [id, pth] of [[f.drive_file_id, path], [f.sol_drive_file_id, spath], [f.img_file_id, ipath], [f.sol_file_id, ipath]]) if (id) await invoke('drive_move', { jwt: await jwt(), path: pth, fileId: id }).catch(e => console.warn('Drive 옮기기 실패', e));
        if (Object.keys(qUp).length) await sb.from('bank_questions').update(qUp).eq('id', q.id);
        // Drive에 올라가면 서버 한글 사본(hwpx)은 지워요: 문제 파일은 Drive에만 둬요.
        await sb.from('bank_files').update({ drive_file_id: fid, sol_drive_file_id: sfid, drive_synced_at: new Date().toISOString(), hwpx: null, ...up }).eq('question_id', q.id).eq('updated_at', one.data.updated_at);
      } catch (e) { console.warn('Drive 올리기 실패', q.code, e); }
    }
  } finally { SYNCING = false; if (SYNC_AGAIN) setTimeout(driveSyncQuiet, 500); }
}

/* ---------- 홈 ---------- */
VIEWS.home = async main => {
  const ok = live();
  const [all, drafts, recent, shared] = await Promise.all([
    sb.from('bank_questions').select('category, status').limit(20000),
    sb.from('bank_questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    sb.from('bank_questions').select(Q_COLS).order('created_at', { ascending: false }).limit(6),
    sb.from('bank_questions').select('id', { count: 'exact', head: true }).not('shared', 'is', null),
  ]);
  await aiDetect();
  if (!ok()) return;
  const rows = all.data || [], cnt = c => rows.filter(r => r.category === c).length;
  const tools = AI_TOOLS || [];
  main.innerHTML = `<div class="wrap">${head('5CIENCE', `${ME.name || ''} 님, 안녕하세요`, 'PDF를 올리면 AI가 한글로 타이핑하고 두 AI가 검수해요. 확인한 문제는 한글 파일로 저장되고 코드로 찾을 수 있어요.')}
    ${shared?.count ? `<a class="card" href="#review" style="display:flex;gap:12px;align-items:center;margin-bottom:16px;border-color:var(--qb-color-yellow, #d9a400);text-decoration:none"><b>공통 검수 ${shared.count}문제</b><span class="dim">애매해서 같이 보기로 한 문제가 있어요. 눌러서 같이 검수해 주세요.</span></a>` : ''}
    <div class="grid g4">
      <div class="card stat"><b>${rows.length}</b><span>전체 문제</span></div>
      <div class="card stat"><b>${cnt('own')}</b><span>선생님 자체</span></div>
      <div class="card stat"><b>${cnt('private')}</b><span>사설 (학원 안에서만)</span></div>
      <div class="card stat"><b>${cnt('variant')}</b><span>사설 변형</span></div>
    </div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><h3>할 일</h3>
        ${JOBS.map((j, i) => `<p>${i + 1}. ${esc(j.title)} · AI 타이핑 ${jobDone(j)}/${j.items.length} ${jobState(j)} · <a href="#add">보기</a></p>`).join('')}
        <p>${drafts.count ? `<a href="#review">확인 기다리는 문제 <b>${drafts.count}</b>개</a>` : '확인 기다리는 문제가 없어요.'}</p>
        <div class="bar" style="margin-top:12px"><a class="btn solid" href="#add">PDF로 문제 올리기</a><a class="btn" href="#import">기존 한글 문제 옮기기</a><a class="btn" href="#search">문제 찾기</a></div></div>
      <div class="card"><h3>이 PC의 AI 프로그램</h3>
        ${DESK ? ['gemini', 'codex', 'claude'].map(id => { const t = tools.find(x => x.id === id); return `<p><span class="dot ${t?.found ? 'on' : 'off'}"></span> ${AI_NAME[id]} <small class="dim">${t?.found ? esc(t.version || '설치됨') : '없음'} · ${id === 'gemini' ? '타이핑' : '검수'}</small></p>`; }).join('') : '<p class="dim">설치형 프로그램에서만 AI를 쓸 수 있어요.</p>'}
        <a class="btn sm" href="#settings">설정</a></div>
    </div>
    <div class="card"><div class="bar"><h3 style="margin:0">최근 넣은 문제</h3><span class="sp"></span><a href="#search">모두 보기</a></div>
      <table class="tbl" style="margin-top:8px"><tbody>${(recent.data || []).map(q => qRow(q)).join('') || '<tr><td class="empty">아직 문제가 없어요.</td></tr>'}</tbody></table></div></div>`;
  main.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#q/' + tr.dataset.id);
};
const qRow = q => `<tr class="click" data-id="${q.id}"><td class="qcode">${esc(q.code || '')}</td><td>${catTag(q.category)} ${q.status === 'draft' ? '<span class="tag">확인 전</span>' : ''} ${revTag(q.review)} ${dupTag(q)}</td><td>${esc(q.subject || '')}</td><td class="dim">${esc(unitsText(q))}</td><td class="dim">${esc(q.source || '')}${q.source_q ? ` ${q.source_q}번` : ''}</td><td class="dim">${fmtDate(q.created_at)}</td></tr>`;

/* ---------- PDF로 문제 올리기 ---------- */
/* PDF 작업 목록: 작업마다 {id, title, items, running}. 여러 작업이 뒤에서 함께 돌고, AI는 모든 작업을 합쳐 동시에 2문제까지 해요. */
const JOBS = []; let JOB_SEQ = 0;
const jobDone = j => j.items.filter(x => x.st === 'done').length;
const JOB_OPEN = new Set();
const SLOT = { n: 0, q: [] };
async function slotTake() { if (SLOT.n < 2) { SLOT.n++; return; } await new Promise(r => SLOT.q.push(r)); }
function slotGive() { const r = SLOT.q.shift(); if (r) r(); else SLOT.n--; }
/* 작업 창(탭): 크롬 탭처럼 여러 작업을 열어 두고 오가요(정서진 12-12). 다른 메뉴에 갔다 와도 그대로예요.
   프로그램을 껐다 켜면 작업 창은 살리지 않아요(정서진: '안 살림'). */
const WORKS = []; let WORK_ON = null, WORK_SEQ = 0;
VIEWS.add = async main => {
  if (!WORKS.length) newWork();
  main.innerHTML = `<div class="wrap wide">${head('문제 넣기', 'PDF로 문제 올리기', '시험지·내신 문제집 PDF(또는 사진)를 열면 문항 번호로 문제 칸을 자동으로 잡아요. 해설 PDF도 같이 열면 정답·해설까지 타이핑해요.')}
    <div class="wtabs" id="wtabs" role="tablist" aria-label="작업 창"></div><div id="wkhost"></div></div>`;
  showWork(WORK_ON);
  $('#wtabs').addEventListener('click', async e => {
    if (e.target.closest('#wadd')) { showWork(newWork().id); return; }
    const t = e.target.closest('[data-w]'); if (!t) return; const w = WORKS.find(x => x.id === +t.dataset.w); if (!w) return;
    if (e.target.closest('.x')) {
      if (w.busy() && !await dialog({ title: '작업 창을 닫을까요?', text: `${w.kind === 'hwp' ? '저장하지 않은 문제가 사라져요.' : '열어 둔 파일과 칸이 사라져요.'}${w.jobIds.some(id => JOBS.find(j => j.id === id)?.running) ? ' 이미 시작한 타이핑은 뒤에서 계속돼요.' : ''}`, ok: '닫기', danger: true })) return;
      w.close(); WORKS.splice(WORKS.indexOf(w), 1); if (!WORKS.length) newWork();
      showWork(WORK_ON === w.id ? WORKS[Math.max(0, WORKS.length - 1)].id : WORK_ON); return; }
    showWork(w.id);
  });
};
function newWork() { const w = makeWork(++WORK_SEQ); WORKS.push(w); WORK_ON = w.id; return w; }
function showWork(id) {
  const host = $('#wkhost'); if (!host) return; WORK_ON = id;
  const w = WORKS.find(x => x.id === id); host.replaceChildren(w.el); drawTabs(); drawJob();
  // 머리글도 작업 종류에 맞춰요
  const hw = w.kind === 'hwp', h1 = document.querySelector('.head h1'), ld = document.querySelector('.head .lead');
  if (h1) h1.textContent = hw ? '기존 한글 문제 옮기기' : 'PDF로 문제 올리기';
  if (ld) ld.textContent = hw ? '한글 파일(HWP·HWPX)을 고르면 문항 번호로 문제를 나누고, 수식·그림까지 그대로 옮겨요. 문제마다 확인·고친 뒤 저장해요.' : '시험지·내신 문제집 PDF(또는 사진)를 열면 문항 번호로 문제 칸을 자동으로 잡아요. 해설 PDF도 같이 열면 정답·해설까지 타이핑해요.';
}
function drawTabs() {
  const el = $('#wtabs'); if (!el) return;
  el.innerHTML = WORKS.map((w, i) => { const st = w.status();
    return `<div class="wtab${w.id === WORK_ON ? ' on' : ''}" data-w="${w.id}" role="tab" aria-selected="${w.id === WORK_ON}" tabindex="0"><span class="t">작업 ${i + 1} · ${esc(w.title())}</span>${st ? `<span class="st${st.run ? ' run' : ''}">${esc(st.t)}</span>` : ''}<button type="button" class="x" aria-label="작업 ${i + 1} 닫기" title="작업 창 닫기">×</button></div>`; }).join('')
    + `<button type="button" class="wadd" id="wadd" title="새 작업 창 열기" aria-label="새 작업 창 열기">+</button>`;
}
function makeWork(wid) {
  const root = document.createElement('div'); root.className = 'work';
  // 이 작업 창 안에서만 찾아요(다른 작업 창·화면의 같은 id와 섞이지 않게)
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const work = { id: wid, el: root, jobIds: [] };
  root.innerHTML = `
    <div class="cut"><div class="pages" id="pages"><div class="drop"><h3>시험지·해설 파일을 고르세요</h3><p class="dim">PDF·사진 여러 개 가능</p><button class="btn solid" id="pick">PC에서 파일 고르기</button> <button class="btn" id="tohwp">한글 파일이면 여기</button></div></div>
    <div class="side"><div class="card" style="padding:16px">
      <div class="bar"><div class="seg" id="mode"><button data-m="q" class="on">문제 칸</button><button data-m="s">해설 칸</button></div><span class="sp"></span><button class="btn sm" id="pick2">다른 파일</button></div>
      <p class="cap dim" id="wbtip" style="margin:8px 0" hidden>문제집은 001·002 같은 번호로 칸을 잡아요. 해설판의 파란 글씨(정답 ✓·○×·해설)는 문제 그림에서 지우고 정답·해설로 옮겨요. 소제목은 단원, 하·중·상은 난이도로 넣어요.</p>
      <p class="cap dim" style="margin:8px 0">빈 곳을 끌면 새 칸, 칸을 끌면 옮기기, 모서리로 크기 조절, Delete로 지우기. 해설 칸은 같은 번호 문제에 붙어요.</p>
      <div class="bar"><button class="btn sm" id="auto">번호로 칸 다시 찾기</button><button class="btn sm" id="clr">칸 모두 지우기</button><button class="btn sm" id="aibox" title="칸을 고르면 그 쪽만, 아니면 모든 쪽">AI로 칸 찾기</button><button class="btn sm danger" id="aistop" hidden>취소</button></div>
    </div>
    <form class="card" style="padding:16px" id="meta" novalidate><div class="grid" style="gap:10px">
      <div class="f"><span>구분</span><div class="seg" id="cat"><button type="button" data-c="private" class="on">사설</button><button type="button" data-c="own">선생님 자체</button></div></div>
      <div class="f"><span>출처 종류</span><div class="seg" id="sk"><button type="button" data-k="exam" class="on">시험지</button><button type="button" data-k="workbook">내신 문제집</button></div></div>
      <label class="f">과목<select name="subject">${subjOptions('')}</select></label>
      <div class="grid g2" style="gap:10px"><label class="f">연도<input name="year" type="number" min="1990" max="2100" value="${new Date().getFullYear()}"></label><label class="f">학교 <small class="faint">선택</small><input name="school" autocomplete="off"></label></div>
      <div class="grid g2" style="gap:10px"><label class="f" id="srcl" style="grid-column:1/-1"><span id="srct">출처 이름</span><input name="source" placeholder="예: 2026 1학기 중간 ○○고" autocomplete="off"></label>
        <label class="f" id="pgl" hidden>쪽 <small class="faint">선택</small><input name="book_page" placeholder="예: 24-27" autocomplete="off" maxlength="40"></label></div>
    </div></form>
    <div class="card" style="padding:16px"><h3>칸 <small class="dim" id="cnt"></small></h3><div class="rows" id="rows"></div>
      <div class="bar" style="margin-top:12px"><button class="btn solid" id="go">AI로 타이핑 시작</button><button class="btn" id="noai" title="AI 없이 문제 그림만 저장">그림만 저장</button></div>
      <p class="msg" id="msg"></p></div>
    <div class="card" style="padding:16px" hidden><h3>작업 목록 <small class="dim cap">뒤에서 계속돼요</small></h3><div class="jobs" id="jobs"></div></div>
    </div></div>`;
  const pagesEl = $('#pages'), msg = $('#msg'), meta = $('#meta');
  let cat = 'private', sk = 'exam';
  $('#sk').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; sk = b.dataset.k; $$('#sk button').forEach(x => x.classList.toggle('on', x === b));
    const wb = sk === 'workbook'; $('#pgl').hidden = !wb; $('#srcl').style.gridColumn = wb ? '' : '1/-1'; $('#srct').textContent = wb ? '문제집 이름' : '출처 이름';
    meta.source.placeholder = wb ? '예: ○○ 내신 문제집 화학Ⅰ' : '예: 2026 1학기 중간 ○○고'; $('#wbtip').hidden = !wb;
    if (C.S.pages.length) { const n = C.auto('q', { wb }); msg.className = 'msg'; msg.textContent = n ? `${wb ? '문제집 번호(001…)' : '시험지 번호'}로 칸 ${n}개를 다시 찾았어요.` : '번호를 찾지 못했어요. "AI로 칸 찾기"를 눌러 보세요.'; } };
  const C = cutter(pagesEl, drawRows);
  $('#cat').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; $$('#cat button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#mode').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; C.setMode(b.dataset.m); $$('#mode button').forEach(x => x.classList.toggle('on', x === b)); };
  async function openFiles(files) {
    pagesEl.innerHTML = '<div class="card"><p class="empty">파일을 여는 중…</p></div>';
    try {
      const keep = C.S.pages, keepBoxes = C.S.boxes;
      const np = []; for (const f of files) np.push(...await bankPagesFrom(f));
      const sol = files.every(f => /해설|답지|정답|풀이/.test(f.name));
      C.S.pages = [...keep, ...np];
      pagesEl.innerHTML = C.S.pages.map((P, i) => `<div class="pg" data-p="${i}" style="aspect-ratio:${P.wMm}/${P.hMm}"><div class="ov"></div><span class="pn">${i + 1}쪽</span></div>`).join('');
      C.S.pages.forEach((P, i) => pagesEl.querySelector(`[data-p="${i}"]`).prepend(P.canvas));
      C.S.boxes = keepBoxes;
      // 새로 연 쪽에서만 번호 찾기
      const off = keep.length, found = bankDetect(np, sol ? 's' : 'q', { wb: sk === 'workbook' && !sol }).map(b => ({ ...b, p: b.p + off, id: ++C.S.seq }));
      C.S.boxes.push(...found);
      if (!meta.source.value) meta.source.value = files[0].name.replace(/\.[^.]+$/, '').replace(/[_ ]?(해설|답지|정답|풀이)$/, '');
      msg.className = 'msg'; msg.textContent = found.length ? `${sol ? '해설' : '문제'} 칸 ${found.length}개를 찾았어요. 칸이 맞는지 확인해 주세요.` : (np.some(P => P.items.length) ? '문항 번호를 찾지 못했어요. 칸을 직접 그려 주세요.' : '스캔·사진이라 칸을 직접 그려야 해요.');
      if (sol) { C.setMode('s'); $$('#mode button').forEach(x => x.classList.toggle('on', x.dataset.m === 's')); }
      C.redraw();
    } catch (e) { toast('파일을 열지 못했어요: ' + e.message, 5000); }
  }
  $('#pick').onclick = async () => { const f = await pickFiles('pdf'); if (f.length) openFiles(f); };
  // 이 빈 작업 창을 한글 옮기기 창으로 바꿔요
  $('#tohwp').onclick = () => { const i = WORKS.indexOf(work); if (i < 0) return; const w = makeHwpWork(work.id); WORKS[i] = w; work.close(); showWork(w.id); w.open(); };
  $('#pick2').onclick = async () => { const f = await pickFiles('pdf'); if (f.length) openFiles(f); };
  $('#auto').onclick = () => { if (!C.S.pages.length) return; const n = C.auto(undefined, { wb: sk === 'workbook' && C.S.mode === 'q' }); msg.textContent = n ? `칸 ${n}개를 찾았어요.` : '번호를 찾지 못했어요. "AI로 칸 찾기"를 눌러 보세요.'; };
  // AI가 쪽 그림을 보고 문제 칸을 잡아요(글자를 못 읽는 PDF·칸이 엉킨 문제집). 고른 칸의 쪽, 없으면 모든 쪽.
  $('#aibox').onclick = async () => {
    if (!C.S.pages.length) return;
    if (!DESK) return toast('설치형 프로그램에서만 돼요.');
    await aiDetect(); if (!aiBoxTool()) return alertBox('AI 프로그램이 없어요', '설정에서 Gemini·Claude·Codex 중 하나를 설치하고 로그인해 주세요.');
    const selB = C.S.boxes.find(b => b.id === C.S.sel), pages = selB ? [selB.p] : C.S.pages.map((_, i) => i);
    const b = $('#aibox'), st = $('#aistop'); b.disabled = true; work._ai(true); let k = 0, got = 0, stopped = false, stopIt;
    // 취소: 지금 쪽을 기다리지 않고 바로 멈춰요. 이미 찾은 쪽의 칸은 그대로 남겨요
    const stopP = new Promise(r => { stopIt = r; });
    st.hidden = false; st.disabled = false; st.onclick = () => { stopped = true; st.disabled = true; stopIt(null); };
    try {
      for (const p of pages) { if (stopped) break; b.textContent = `AI가 칸 찾는 중… ${++k}/${pages.length}쪽`;
        const found = await Promise.race([aiFindBoxes(C.S.pages[p], p, sk === 'workbook').catch(e => { if (stopped) return null; throw e; }), stopP]);
        if (stopped || !found) break;
        if (!found.length) continue;
        C.S.boxes = C.S.boxes.filter(x => !(x.p === p && x.kind === 'q')).concat(found.map(x => ({ ...x, kind: 'q', id: ++C.S.seq }))); got += found.length; C.redraw(); }
      msg.className = 'msg'; msg.textContent = stopped ? `취소했어요. ${k - 1}쪽까지 찾은 칸 ${got}개는 남겨 뒀어요.` : got ? `AI가 칸 ${got}개를 잡았어요. 맞는지 확인해 주세요.` : 'AI가 칸을 찾지 못했어요. 칸을 직접 그려 주세요.';
    } catch (e) { toast(String(e.message || e), 6000); }
    b.disabled = false; b.textContent = 'AI로 칸 찾기'; st.hidden = true; work._ai(false);
  };
  $('#clr').onclick = () => C.clear();
  function drawRows() {
    drawTabs();
    const qg = C.groups('q'), sg = C.groups('s');
    $('#cnt').textContent = qg.size ? `문제 ${qg.size}개${sg.size ? ` · 해설 ${sg.size}개` : ''}` : '';
    $('#rows').innerHTML = [...C.S.boxes].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'q' ? -1 : 1) || a.n - b.n).map(b => `<div class="r${b.id === C.S.sel ? ' on' : ''}" data-id="${b.id}"><span class="tag ${b.kind === 's' ? 'variant' : 'private'}">${b.kind === 's' ? '해설' : '문제'}</span><input type="number" min="1" max="200" value="${b.n}" aria-label="번호"> 번 ${b.passage ? '<small class="dim">공통 지문</small> ' : ''}${b.kind === 'q' && sg.has(b.n) ? '<small class="dim">해설 있음</small>' : ''}<button class="x" aria-label="지우기">×</button></div>`).join('') || '<p class="dim cap">파일을 열면 칸 목록이 나와요.</p>';
  }
  $('#rows').addEventListener('click', e => { const r = e.target.closest('.r'); if (!r) return; const id = +r.dataset.id; if (e.target.closest('.x')) return C.remove(id); if (e.target.tagName !== 'INPUT') C.select(id); });
  $('#rows').addEventListener('change', e => { const r = e.target.closest('.r'); if (!r) return; const b = C.S.boxes.find(x => x.id === +r.dataset.id); const n = Math.max(1, Math.round(+e.target.value) || 1); if (b.nb && n !== b.n) b.nb = null; b.n = n; C.redraw(); });

  async function collect() {
    const subject = meta.subject.value, source = meta.source.value.trim();
    msg.className = 'msg bad';
    if (!C.S.boxes.some(b => b.kind === 'q')) { msg.textContent = '문제 칸이 없어요.'; return null; }
    if (!subject) { meta.subject.focus(); msg.textContent = '과목을 골라 주세요.'; return null; }
    if (!source) { meta.source.focus(); msg.textContent = sk === 'workbook' ? '문제집 이름을 적어 주세요.' : '출처 이름을 적어 주세요.'; return null; }
    const page = sk === 'workbook' ? meta.book_page.value.trim() || null : null;
    let exq = sb.from('bank_questions').select('source_q').eq('source', source);
    if (page) exq = exq.eq('book_page', page);   // 문제집은 단원마다 번호가 다시 시작할 수 있어 쪽까지 같을 때만 겹침으로 봐요
    const ex = await exq;
    const have = new Set((ex.data || []).map(x => x.source_q));
    const qg = C.groups('q'), sg = C.groups('s');
    const dup = [...qg.keys()].filter(n => have.has(n));
    if (dup.length && !await dialog({ title: '이미 있는 번호', text: `'${source}${page ? ' ' + page + '쪽' : ''}'에 ${dup.join(', ')}번이 이미 있어요. 그 번호는 건너뛸까요?`, ok: '건너뛰기' })) return null;
    msg.className = 'msg';
    return { subject, source, cat, sk, page, year: +meta.year.value || null, school: meta.school.value.trim() || null, list: [...qg.keys()].filter(n => !have.has(n)).map(n => ({ n, q: qg.get(n), s: sg.get(n) || null })), pages: C.S.pages };
  }
  $('#noai').onclick = async () => {
    const m = await collect(); if (!m) return;
    let k = 0;
    for (const it of m.list) { msg.textContent = `저장 중… ${++k}/${m.list.length}`;
      const { im, sim } = await itemImages(m, it), hint = boxHint(it);
      await saveQuestion({ ...(hint.level ? { difficulty: hint.level } : {}), subject: m.subject, category: m.cat, year: m.year, school: m.school, source: m.source, source_kind: m.sk, book_page: m.page, source_q: it.n, img: im.url, w_mm: im.w, h_mm: im.h, sol_img: sim?.url || null, sol_w_mm: sim?.w || null, sol_h_mm: sim?.h || null, body_text: it.q.map(b => bankTextIn(m.pages[b.p], b)).join(' '), status: 'draft', kind: 'mc' }); }
    msg.className = 'msg good'; msg.textContent = `${m.list.length}문제를 저장했어요(확인 전). AI 타이핑은 문제 화면에서 다시 할 수 있어요.`; refreshBadge();
  };
  $('#go').onclick = async () => {
    await aiDetect(true);
    if (!['gemini', 'codex', 'claude'].some(aiHas)) return alertBox('AI 프로그램이 없어요', '이 PC에 Gemini·Codex·Claude 중 하나 이상이 설치·로그인되어 있어야 해요. 설정 화면에서 버튼으로 설치할 수 있어요. 지금은 "그림만 저장"을 쓸 수 있어요.');
    const run = JOBS.map((j, i) => ({ j, i })).filter(x => x.j.running);
    const m = await collect(); if (!m) return;
    if (run.length && !await dialog({ title: '작업이 진행 중이에요', text: `${run.map(x => `${x.i + 1}번(${x.j.title})`).join(', ')} 작업은 뒤에서 계속하고, ${JOBS.length + 1}번 작업(${m.source})을 이어서 시작할까요?`, ok: `${JOBS.length + 1}번 시작` })) return;
    runTyping(m); work.jobIds.push(JOB_SEQ);
    // 다음 PDF를 바로 열 수 있게 화면을 비워요(작업은 아래 목록에서 계속 볼 수 있어요)
    C.S.pages = []; C.S.boxes = []; C.S.sel = null; meta.source.value = ''; meta.book_page.value = '';
    pagesEl.innerHTML = `<div class="drop"><h3>${JOBS.length}번 작업을 시작했어요</h3><p class="dim">작업은 오른쪽 '작업 목록'에서 볼 수 있어요. 다른 화면으로 가도 뒤에서 계속돼요. 다음 PDF를 열어도 돼요.</p><button class="btn solid" id="pick3">다음 파일 고르기</button></div>`;
    $('#pick3').onclick = async () => { const f = await pickFiles('pdf'); if (f.length) openFiles(f); };
    drawRows(); msg.className = 'msg good'; msg.textContent = `${JOBS.length}번 작업(${m.source})을 시작했어요.`;
  };
  $('#jobs').addEventListener('click', e => { const pz = e.target.closest('[data-pause]'), rs = e.target.closest('[data-resume]'); if (pz) return jobPause(+pz.dataset.pause); if (rs) return jobResume(+rs.dataset.resume); const rt = e.target.closest('[data-retry]'); if (rt) return jobRetry(+rt.dataset.retry); const h = e.target.closest('[data-job]'); if (!h || e.target.closest('a')) return; const id = +h.dataset.job; JOB_OPEN.has(id) ? JOB_OPEN.delete(id) : JOB_OPEN.add(id); drawJob(); });
  meta.addEventListener('input', () => drawTabs());
  let aiBusy = false;
  work.title = () => meta.source.value.trim() || (work.jobIds.length ? JOBS.find(j => j.id === work.jobIds.at(-1))?.title : '') || '새 작업';
  work.status = () => {
    if (aiBusy) return { t: 'AI 칸 찾는 중', run: true };
    const j = JOBS.find(j => j.id === work.jobIds.at(-1));
    if (j && (j.running || !C.S.pages.length)) return { t: `타이핑 ${jobDone(j)}/${j.items.length}${j.running ? '' : ' 끝'}`, run: j.running };
    const n = C.groups('q').size; return n ? { t: `칸 ${n}개` } : null;
  };
  work.busy = () => C.S.pages.length > 0 || aiBusy;
  work.close = () => { $('#aistop')?.click(); root.remove(); };
  work._ai = v => { aiBusy = v; drawTabs(); };
  return work;
}
/* 문제 그림(+해설 그림) 만들기. 문제집 해설판은 파란 글씨를 지운 그림 = 문제, 원래 그림 = 해설(정답·해설이 파랗게 있음) */
async function itemImages(m, it) {
  const im = await bankStitch(m.pages, it.q); let sim = it.s ? await bankStitch(m.pages, it.s) : null;
  if (m.sk === 'workbook' && !sim) {
    const sp = bankStripBlue(im.canvas);
    if (sp.n > 150) { const cc = trimWhiteBottom(sp.canvas), k = cc.width / im.w; return { im: { ...im, canvas: cc, url: canvasUrl(cc), h: Math.round(cc.height / k * 10) / 10 }, sim: im, blue: true }; }
  }
  return { im, sim, blue: false };
}
const boxHint = it => ({ level: it.q.find(b => b.level)?.level || null, section: it.q.find(b => b.section)?.section || null });
const jobState = j => j.running ? (j.paused ? '멈추는 중' : '진행 중') : j.paused ? '멈춤' : '끝';
function drawJob() {
  drawTabs();
  const el = $('#jobs'); if (!el) return;
  const card = el.closest('.card'); if (card) card.hidden = !JOBS.length;
  el.innerHTML = JOBS.map((j, i) => { const done = jobDone(j), err = j.items.filter(x => x.st === 'err').length, open = JOB_OPEN.has(j.id), left = j.items.filter(x => x.st === 'wait' || x.st === 'pause').length;
    const ctl = j.running ? `<button type="button" class="btn sm" data-pause="${j.id}"${j.paused ? ' disabled' : ''} title="지금 하는 문제만 끝내고 멈춰요. 저장된 문제는 그대로예요">${j.paused ? '멈추는 중…' : '잠시 멈춤'}</button>` : j.paused ? `<button type="button" class="btn sm solid" data-resume="${j.id}">이어하기 (${left}문제)</button>` : j.items.some(x => x.st === 'err' && x.id) ? `<button type="button" class="btn sm solid" data-retry="${j.id}" title="실패한 문제만 다시 타이핑해요">실패한 ${j.items.filter(x => x.st === 'err' && x.id).length}문제 다시</button>` : '';
    return `<div class="job"><div class="bar" data-job="${j.id}"><span class="dot ${j.running ? '' : j.paused ? '' : err ? 'off' : 'on'}"></span><b>${i + 1}. ${esc(j.title)}</b><span class="dim cap">${done}/${j.items.length}${err ? ` · 실패 ${err}` : ''} · ${jobState(j)}</span><span class="sp"></span>${ctl}<button type="button" class="btn sm">${open ? '접기' : '보기'}</button></div>
      ${open ? `<div class="steps">${j.items.map(x => `<div class="s"><span class="dot ${x.st === 'done' ? 'on' : x.st === 'err' ? 'off' : ''}"></span><b>${x.n}번</b> <span class="dim">${esc(x.msg || '')}</span>${x.id && x.st !== 'wait' && x.st !== 'pause' ? ` <a href="#q/${x.id}">열기</a>` : ''}</div>`).join('')}</div>` : ''}</div>`; }).join('');
}
/* ---------- 타이핑 중 잠자기 막기 (정서진 12-13: 걸어 두고 노트북 닫기) ---------- */
/* 작업이 하나라도 돌면 PC가 잠들지 않게 하고(화면은 꺼져도 돼요), 설정 '덮개 닫아도 계속'이면 덮개를 닫아도 돌아요.
   다 끝나면 원래대로 돌려요. 윈도 덮개 설정 원래 값은 저장해 두었다가, 프로그램이 갑자기 꺼졌으면 다음에 켤 때 되돌려요. */
const AWAKE = { n: 0 }, LID_KEY = '5cience-bank-lid-old';
async function awakeHold() {
  if (!DESK) return () => {};
  if (AWAKE.n++ === 0) {
    try { const note = await invoke('keep_awake', { on: true, lid: PREF.lid !== false }); if (note) toast(note, 7000);
      const old = await invoke('lid_saved'); if (old != null) localStorage.setItem(LID_KEY, String(old)); } catch (e) { console.warn('잠자기 막기 실패', e); }
  }
  let done = false;
  return async () => { if (done) return; done = true;
    if (--AWAKE.n === 0) { try { const note = await invoke('keep_awake', { on: false, lid: false }); if (note) toast(note, 7000); else localStorage.removeItem(LID_KEY); } catch (e) { console.warn(e); } } };
}
async function lidRestoreOnBoot() {
  const v = localStorage.getItem(LID_KEY); if (!DESK || v == null || AWAKE.n) return;
  try { await invoke('lid_restore', { old: +v }); localStorage.removeItem(LID_KEY); } catch (e) { console.warn('덮개 설정 되돌리기 실패', e); }
}

/* ---------- 끊겨도 이어서 타이핑 ---------- */
/* 타이핑을 시작하면 먼저 모든 문제를 '확인 전'으로 저장해 두고(review.pending), 한 문제씩 타이핑해 채워요.
   PC가 꺼지거나 프로그램이 닫혀 중간에 멈추면, 다음에 이 PC에서 켤 때 남은 문제를 저장된 그림으로 이어서 타이핑해요.
   (같은 계정을 두 PC에서 쓰면 서로 겹치지 않게, 시작한 PC에서만 이어서 해요.) */
const PC_KEY = '5cience-bank-pc';
const PC_ID = (() => { let v = localStorage.getItem(PC_KEY); if (!v) { v = Math.random().toString(36).slice(2, 10); try { localStorage.setItem(PC_KEY, v); } catch {} } return v; })();
const TRY_MAX = 3;
function newJob(title, list) {
  const job = { id: ++JOB_SEQ, title, running: true, items: list.map(n => ({ n, st: 'wait', msg: '기다리는 중' })) };
  JOBS.push(job); JOB_OPEN.clear(); JOB_OPEN.add(job.id); drawJob(); return job;
}
const doneMsg = (q, r) => `${q.code}${q.dup?.length && !q.dup_ok ? ` · 중복 의심(${q.dup[0].code})` : ''} · ${r.review.level === 'red' ? '빨강 확인 필요' : r.review.level === 'yellow' ? '노랑 확인' : r.review.level === 'ok' ? '검수 통과' : '검수 못 함'}`;
/* 실패한 문제만 다시(12-13: Codex 승인 설정 때문에 실패한 문제들) */
function jobRetry(id) { const j = JOBS.find(x => x.id === id); if (!j || j.running) return;
  const L = j.items.filter(x => x.st === 'err' && x.id); if (!L.length) return;
  L.forEach(x => { x.st = 'wait'; x.msg = '다시 기다림'; }); j.paused = false; drawJob(); typeQueue(j); }
async function pendFail(id, pend, e) {
  const p = { ...pend, tries: (pend.tries || 0) + 1, error: String(e.message || e).slice(0, 200) };
  await sb.from('bank_questions').update({ review: { level: 'none', pending: p } }).eq('id', id);
  return p.tries < TRY_MAX ? ' (다음에 켜면 다시 해요)' : '';
}
/* 잠시 멈춤(정서진 12-13: 600문제 같은 큰 작업은 중간에 끊을 수 있어야): 지금 하는 문제(최대 2개)만 끝내고 멈춰요.
   멈춘 문제는 이 PC에 적어 두어(localStorage), 프로그램을 다시 켜도 저절로 시작하지 않고 '이어하기'를 누를 때까지 기다려요. */
const PAUSE_KEY = '5cience-bank-paused';
const pausedIds = () => { try { return new Set(JSON.parse(localStorage.getItem(PAUSE_KEY)) || []); } catch { return new Set(); } };
function setPaused(ids, on) { const S = pausedIds(); for (const id of ids) on ? S.add(id) : S.delete(id); try { localStorage.setItem(PAUSE_KEY, JSON.stringify([...S])); } catch {} }
const openIds = job => job.items.filter(x => x.id && (x.st === 'wait' || x.st === 'pause')).map(x => x.id);
function jobPause(id) {
  const job = JOBS.find(j => j.id === id); if (!job || !job.running) return;
  job.paused = true; setPaused(openIds(job), true); drawJob();
  toast('지금 하는 문제만 끝내고 멈춰요. 나중에 작업 목록의 \'이어하기\'를 누르면 남은 문제부터 해요.', 6000);
}
function jobResume(id) {
  const job = JOBS.find(j => j.id === id); if (!job || job.running) return;
  setPaused(openIds(job), false);
  for (const x of job.items) if (x.st === 'pause') { x.st = 'wait'; x.msg = '기다리는 중'; }
  typeQueue(job);
}
async function runTyping(m) {
  const job = newJob(m.source + (m.page ? ` ${m.page}쪽` : ''), m.list.map(it => it.n));
  const release = await awakeHold();
  try {
    // 1단계: 모든 문제를 먼저 저장(이어하기 준비). 그림은 그때그때 만들고 버려요(메모리 아끼기)
    for (let j = 0; j < m.list.length; j++) { const it = m.list[j], row = job.items[j];
      row.msg = '저장 중(이어하기 준비)'; drawJob();
      try { const { im, sim, blue } = await itemImages(m, it), hint = boxHint(it);
        const q = await saveQuestion({ subject: m.subject, category: m.cat, year: m.year, school: m.school, source: m.source, source_kind: m.sk, book_page: m.page, source_q: it.n, img: im.url, w_mm: im.w, h_mm: im.h, sol_img: sim?.url || null, sol_w_mm: sim?.w || null, sol_h_mm: sim?.h || null,
          body_text: it.q.map(b => bankTextIn(m.pages[b.p], b)).join(' ').slice(0, 4000), status: 'draft', kind: 'mc', ...(hint.level ? { difficulty: hint.level } : {}),
          review: { level: 'none', pending: { pc: PC_ID, wb: m.sk === 'workbook', blue, hint, tries: 0, at: new Date().toISOString() } } });
        row.id = q.id; row.code = q.code; row.msg = '기다리는 중';
      } catch (e) { row.st = 'err'; row.msg = '저장 실패: ' + (e.message || e); }
      drawJob();
    }
    m.pages = null;   // PDF 쪽 그림은 이제 필요 없어요(타이핑은 저장된 문제 그림으로 해요)
    refreshBadge();
    job.running = false;
    if (job.paused) { setPaused(openIds(job), true); for (const x of job.items) if (x.st === 'wait') { x.st = 'pause'; x.msg = '멈춤'; } drawJob(); return; }
    // 2단계: 타이핑 (잠자기 막기는 이어서 유지해요 — 맥에서 암호를 두 번 묻지 않게)
    await typeQueue(job);
  } finally { job.running = false; drawJob(); release(); }
}
/* 저장해 둔 문제(그림)를 하나씩 타이핑해 채워요. 모든 작업을 합쳐 동시에 2문제씩 (AI 프로그램이 너무 많이 돌지 않게) */
async function typeQueue(job) {
  job.running = true; job.paused = false; drawJob();
  const release = await awakeHold();
  try {
    await Promise.all(job.items.map(async row => {
      if (!row.id || row.st !== 'wait') return;
      await slotTake();
      if (job.paused) { slotGive(); row.st = 'pause'; row.msg = '멈춤'; drawJob(); return; }
      let pend = { pc: PC_ID, tries: 0 };
      try {
        row.st = 'run'; row.msg = '문제 그림 여는 중'; drawJob();
        const qr = await sb.from('bank_questions').select('id, code, subject, img, sol_img, w_mm, review, typed').eq('id', row.id).single();
        if (qr.error) throw qr.error; const q = qr.data;
        if (q.typed) { row.st = 'done'; row.msg = `${q.code} · 이미 타이핑됨`; return; }
        if (!q.img) throw new Error('문제 그림이 없어요');
        pend = q.review?.pending || pend;
        const qc = await urlToCanvas(q.img), sc = q.sol_img ? await urlToCanvas(q.sol_img) : null;
        const r = await aiTypeOne({ qCanvas: qc, sCanvas: sc, pxmm: qc.width / (q.w_mm || 100), subject: q.subject, wb: !!pend.wb, blue: !!pend.blue, hint: pend.hint || null, onStep: t => { row.msg = t; drawJob(); } });
        row.msg = '저장 중'; drawJob();
        const nq = await saveQuestion({ typed: r.typed, review: r.review, units: r.meta.units, difficulty: r.meta.difficulty, feature: r.meta.feature, kind: r.meta.kind, answer: r.typed.answer || '' }, { id: q.id });
        row.st = 'done'; row.msg = doneMsg(nq, r);
      } catch (e) { row.st = 'err'; let more = ''; try { more = await pendFail(row.id, pend, e); } catch {} row.msg = '실패: ' + (e.message || e) + more; }
      finally { slotGive(); }
      drawJob(); refreshBadge();
    }));
  } finally { job.running = false; drawJob(); release(); }
  const n = JOBS.indexOf(job) + 1;
  if (job.paused) toast(`${n}번 작업(${job.title})을 멈췄어요: ${jobDone(job)}/${job.items.length}문제 끝. 남은 문제는 '이어하기'로 해요.`, 6000);
  else toast(`${n}번 작업(${job.title}) 타이핑 끝: ${jobDone(job)}/${job.items.length}문제. '확인 기다리는 문제'에서 확인해 주세요.`, 6000);
}
/* 프로그램을 켤 때 한 번: 이 PC에서 하다 멈춘 타이핑을 이어서 해요('잠시 멈춤'한 것은 이어하기 버튼만 보여 줘요) */
let RESUMED = false;
async function resumeTyping() {
  if (RESUMED || !DESK || !ME) return; RESUMED = true;
  await lidRestoreOnBoot();
  const r = await sb.from('bank_questions').select('id, code, source, book_page, source_q, review').eq('status', 'draft').eq('created_by', ME.id).is('typed', null).not('review', 'is', null).order('created_at').limit(3000);
  if (r.error) { console.warn('이어하기 확인 실패', r.error); return; }
  const L = (r.data || []).filter(q => q.review?.pending?.pc === PC_ID && ((q.review.pending.tries || 0) < TRY_MAX || /ask a human for approval|approvals_reviewer/i.test(q.review.pending.error || '')));   // Codex 승인 설정 탓에 실패한 문제는 고친 뒤 다시 해요
  const P = pausedIds(); setPaused([...P].filter(id => !L.some(q => q.id === id)), false);   // 이제 없는 문제는 지워요
  if (!L.length) return;
  const groups = new Map(); for (const q of L) { const k = (q.source || '출처 없음') + (q.book_page ? ` ${q.book_page}쪽` : ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
  let run = 0, held = 0;
  for (const [title, qs] of groups) for (const pz of [false, true]) {
    const part = qs.filter(q => P.has(q.id) === pz); if (!part.length) continue;
    const job = newJob((pz ? '멈춘 작업 · ' : '이어서 · ') + title, part.map(q => q.source_q || q.code));
    part.forEach((q, j) => { const row = job.items[j]; row.id = q.id; if (pz) { row.st = 'pause'; row.msg = '멈춤'; } });
    job.running = false;
    if (pz) { job.paused = true; held += part.length; } else run += part.length;
  }
  drawJob();
  if (run) {
    await aiDetect(true);
    if (!['gemini', 'codex', 'claude'].some(aiHas)) { toast(`멈춘 타이핑 ${run}문제가 있지만 AI 프로그램을 찾지 못했어요. 설정을 확인해 주세요.`, 8000);
      for (const j of JOBS) if (!j.running && !j.paused) { j.paused = true; j.items.forEach(x => { if (x.st === 'wait') { x.st = 'pause'; x.msg = '멈춤'; } }); } drawJob(); return; }
    for (const j of [...JOBS]) if (!j.running && !j.paused && j.items.some(x => x.st === 'wait')) typeQueue(j);
  }
  toast(`${run ? `끊겼던 타이핑 ${run}문제를 이어서 해요. ` : ''}${held ? `멈춰 둔 ${held}문제는 작업 목록의 '이어하기'를 누르면 해요. ` : ''}'PDF로 문제 올리기'에서 볼 수 있어요.`, 8000);
}

/* ---------- 확인 기다리는 문제 ---------- */
VIEWS.review = async main => {
  const ok = live();
  const r = await sb.from('bank_questions').select(Q_COLS, { count: 'exact' }).eq('status', 'draft').order('created_at').limit(500);
  if (!ok()) return;
  if (r.error) throw r.error;
  const sh = await sb.from('bank_questions').select(Q_COLS).not('shared', 'is', null).order('created_at').limit(300); if (!ok()) return;
  const S = sh.data || [];   // 공통 검수(정서진 12-13): 맨 위에 따로
  const L = (r.data || []).filter(q => !q.shared), rank = q => ({ red: 0, yellow: 1, none: 2, ok: 3 })[q.review?.level || 'none'] ?? 2;
  L.sort((a, b) => rank(a) - rank(b));
  const okN = L.filter(q => q.review?.level === 'ok').length;
  // 한 번에 500문제까지만 불러와요. '모두 고르기'도 여기 보이는 문제만 골라요
  const more = (r.count || 0) > (r.data || []).length;
  main.innerHTML = `<div class="wrap">${head('문제 넣기', '확인 기다리는 문제', '원본과 AI 타이핑을 나란히 보고 고친 뒤 "확인 끝"을 누르면 한글 파일이 만들어져요. 빨강 = 두 AI가 모두 지적, 노랑 = 하나만 지적.')}
    ${S.length ? `<div class="card" style="border-color:var(--qb-color-yellow, #d9a400)"><h3>공통 검수 <small class="dim">${S.length}문제 · 애매해서 같이 보기로 한 문제예요. 열어서 의견을 남기거나 고쳐 주세요</small></h3>
      <table class="tbl"><thead><tr><th>코드</th><th>상태</th><th>넘긴 사람</th><th>애매한 점</th><th>의견</th></tr></thead><tbody>${S.map(q => `<tr class="click" data-id="${q.id}"><td class="qcode">${esc(q.code || '')}</td><td>${catTag(q.category)} ${q.status === 'draft' ? '<span class="tag">확인 전</span>' : '<span class="tag ok">확인 끝</span>'} ${revTag(q.review)}</td><td>${esc(q.shared.name || '')}<br><span class="faint cap">${fmtDate(q.shared.at)}</span></td><td>${esc(String(q.shared.note || '').slice(0, 80))}</td><td class="dim">${(q.shared.notes || []).length}개</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="card" id="waitbox">${L.length ? `<div class="bar" style="margin-bottom:10px"><button class="btn solid" id="okall"${okN ? '' : ' disabled'}>검수 통과 ${okN}문제 한 번에 확인 끝</button><button class="btn" id="okpick" disabled>고른 문제 확인 끝</button><span class="sp"></span><span class="msg" id="bmsg"></span></div>
      ${more ? `<p class="dim cap" id="morenote" style="margin:0 0 8px">확인 전 문제 ${r.count.toLocaleString()}개 가운데 먼저 넣은 ${r.data.length}개까지만 보여요. 모두 고르기는 이 목록에 보이는 ${L.length}문제만 골라요.</p>` : ''}
      <table class="tbl"><thead><tr><th><input type="checkbox" id="ckall" aria-label="모두 고르기"></th><th>코드</th><th>상태</th><th>과목</th><th>단원</th><th>출처</th><th>넣은 날</th></tr></thead><tbody>${L.map(q => qRow(q).replace('<td class="qcode">', `<td class="ck"><input type="checkbox" data-ck="${q.id}" aria-label="고르기"></td><td class="qcode">`)).join('')}</tbody></table>` : '<p class="empty">확인 기다리는 문제가 없어요.</p>'}</div></div>`;
  main.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = e => { if (e.target.closest('.ck')) return; location.hash = '#q/' + tr.dataset.id; });
  // 목록 카드(#waitbox)에 직접 걸어요. 첫 번째 .card에 걸면 공통 검수 문제가 있을 때 위쪽 공통 검수 카드에 걸려서 고르기가 안 돼요(12-24)
  const box = $('#waitbox', main), cks = $$('[data-ck]', box), ckall = $('#ckall', box); let busy = false;
  const picked = () => cks.filter(c => c.checked).map(c => c.dataset.ck);
  const upd = () => { const n = picked().length, b = $('#okpick', box); if (!b) return;
    ckall.checked = n > 0 && n === cks.length; ckall.indeterminate = n > 0 && n < cks.length;
    b.disabled = busy || !n; b.textContent = n ? `고른 ${n}문제 확인 끝` : '고른 문제 확인 끝'; };
  box.addEventListener('change', e => { if (e.target === ckall) cks.forEach(c => { c.checked = ckall.checked; }); upd(); });
  const batch = async ids => {
    const sel = L.filter(q => ids.includes(q.id)), warn = sel.filter(q => q.review?.level === 'red').length, nosub = sel.filter(q => !q.subject).length, norev = sel.filter(q => (q.review?.level || 'none') === 'none').length;
    if (!await dialog({ title: '한 번에 확인 끝', text: `${sel.length}문제를 확인 끝으로 바꾸고 한글 파일을 만들어요${ME.teacher ? '(Drive에도 올려요)' : ''}.${warn ? ` 빨강 표시가 ${warn}문제 있어요.` : ''}${norev ? ` AI 검수를 안 한 문제가 ${norev}개 있어요.` : ''}${nosub ? ` 과목이 없는 ${nosub}문제는 건너뛰어요.` : ''} 확인 끝으로 바꾸면 '확인 전'으로 되돌리는 버튼은 없어요.`, ok: '확인 끝' })) return;
    busy = true; const bm = $('#bmsg'); $$('#okall,#okpick').forEach(b => { b.disabled = true; }); let k = 0, bad = 0;
    for (const q of sel) { if (!q.subject) continue; bm.className = 'msg'; bm.textContent = `한글 파일 만드는 중… ${++k}/${sel.length - nosub}`;
      try { await saveQuestion({ status: 'done' }, { id: q.id, done: true }); } catch (e) { bad++; console.warn(q.code, e); } }
    refreshBadge(); toast(`${k - bad}문제를 확인 끝으로 바꿨어요${bad ? ` (${bad}문제 실패)` : ''}.`, 5000); route();
  };
  $('#okall')?.addEventListener('click', () => batch(L.filter(q => q.review?.level === 'ok').map(q => q.id)));
  $('#okpick')?.addEventListener('click', () => batch(picked()));
};

/* ---------- 문제 확인·고치기 ---------- */
/* 편집 칸: 수식 코드 대신 결과 모양(H₂)으로 보이고, 누르면 코드로 고쳐요. 저장 형식(한글 수식)은 그대로. */
function rendWrap(el) {
  const d = document.createElement('div'); d.className = 'rend'; d.tabIndex = 0; d.title = '누르면 고칠 수 있어요';
  el.before(d);
  const upd = () => { const v = el.value;
    d.innerHTML = v.trim() ? v.split('\n').map(ln => `<p>${lineHtml(ln, false) || '&nbsp;'}</p>`).join('') : `<span class="ph">${esc(el.dataset.ph || '비어 있어요 · 눌러서 쓰기')}</span>`;
    d.hidden = false; el.hidden = true; };
  const edit = () => { d.hidden = true; el.hidden = false; el.focus(); };
  d.addEventListener('click', e => { e.preventDefault(); edit(); });
  d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); edit(); } });
  el.addEventListener('blur', upd);
  el._rend = upd; upd();
}
/* 검수 결과 글: 수식이면 결과 모양으로 */
const eqView = s => { s = String(s ?? ''); return s.includes('$') ? lineHtml(s, false) : /[_^]\s*\{|\brm\b|TIMES|DEG|\bover\b|sqrt/.test(s) ? `<span class="eq">${eqHtml(s)}</span>` : esc(s); };
const WHERE = w => { w = String(w || ''); const m = w.match(/choice\s*(\d)/i); return m ? `보기 ${CIRC[m[1] - 1] || m[1]}` : ({ stem: '본문', answer: '정답', explain: '해설' })[w.trim().toLowerCase()] || w; };
function reviewHtml(r2, review) {
  const items = (r2.items || []).map(it => {
    const sv = (it.solves || []).length ? `<div class="solves"><b>${it.agree ? (it.rounds?.length ? 'AI끼리 의견을 맞춰 보니 고친 답으로 모였어요 → 고치기를 추천해요' : '다른 AI도 직접 풀어 같은 답이 나왔어요 → 고치기를 추천해요') : it.rounds?.length && it.disputed === 'orig' ? 'AI끼리 의견을 맞춰 보니 원래 정답으로 모였어요 → 원본 해설로 한 번만 확인해 주세요' : it.rounds?.length ? `AI끼리 ${it.rounds.length}번 의견을 맞춰 봤지만 답이 달라요 → 원본 해설로 확인해 주세요` : it.disputed === 'orig' ? '다른 AI는 직접 풀어 보니 원래 정답이 맞다고 했어요 → 원본 해설로 확인해 주세요' : '다른 AI가 직접 푼 답이 서로 달라요 → 원본 해설로 확인해 주세요'}</b>${it.solves.map(x => `<br>${AI_NAME[x.tool] || x.tool}: ${x.error ? `<span class="dim">풀지 못함(${esc(x.error)})</span>` : `정답 <b>${esc(x.answer)}</b>${x.why ? ` <span class="dim">— ${eqView(x.why)}</span>` : ''}`}`).join('')}${(it.rounds || []).map((rd, i) => `<br><span class="dim">${i + 1}번째 조율: ${rd.map(x => `${AI_NAME[x.tool] || x.tool} ${esc(x.answer)}${x.changed ? '(바꿈)' : ''}`).join(' · ')}</span>`).join('')}</div>` : '';
    return `<div class="flag ${it.level}"><b>${esc(WHERE(it.where))}</b> · ${it.by.map(x => AI_NAME[x] || x).join('·')}<br>틀림: ${eqView(it.wrong)}<br>고침: ${eqView(it.right)}${it.why ? `<br><span class="dim">${eqView(it.why)}</span>` : ''}${it.right && it.wrong ? ` <button type="button" class="btn sm" data-fix="${esc(it.where)}" data-w="${esc(it.wrong)}" data-r="${esc(it.right)}">고침 적용</button>` : ''}${review ? ` <button type="button" class="btn sm" data-nofix="${(r2.items || []).indexOf(it)}" title="AI가 잘못 지적했으면 알려 주세요. 이 지적을 지우고, 다음부터 같은 실수를 안 하게 규칙으로 남겨요">틀린 지적</button>` : ''}${sv}</div>`; }).join('');
  // 누가 검수했는지: 지적 수 / 문제 없음 / 실패 / 못 함(로그인·설치)
  const cnt = r2.issuesBy || {}, st = [];
  for (const t of r2.ran || []) { const n = cnt[t] ?? (r2.items || []).filter(x => x.by.includes(t)).length; st.push(`${AI_NAME[t] || t} ${n ? `${n}곳 지적` : '문제 없음'}`); }
  for (const f of r2.failed || []) st.push(`${AI_NAME[f.tool] || f.tool} 실패`);
  for (const k of r2.skipped || []) st.push(`${AI_NAME[k.tool] || k.tool} 못 함(${esc(k.why || '준비 안 됨')})`);
  return items
    + (r2.level === 'ok' ? `<p class="msg good">${(r2.ran || []).map(x => AI_NAME[x]).join('·')} 모두 틀린 곳을 못 찾았어요.</p>` : '')
    + (st.length ? `<p class="cap dim revran">검수: ${st.join(' · ')}</p>` : '')
    + ((r2.failed || []).length ? `<p class="msg bad">${r2.failed.map(f => `${AI_NAME[f.tool]}: ${esc(f.error)}`).join('<br>')}</p>` : '')
    + (!review ? '<p class="dim cap">아직 검수하지 않았어요.</p>' : '');
}
VIEWS.q = async (main, [id]) => {
  const ok = live();
  const r = await sb.from('bank_questions').select('*').eq('id', id).single();
  if (!ok()) return;
  if (r.error) throw r.error;
  const q = r.data, t = q.typed ? JSON.parse(JSON.stringify(q.typed)) : { stem: '', choices: [], answer: q.answer || '', explain: '', figs: [] };
  t.figs = t.figs || [];
  let origin = null; if (q.origin_id) { const o = await sb.from('bank_questions').select('id, code, typed, img').eq('id', q.origin_id).maybeSingle(); origin = o.data; }
  const variants = await sb.from('bank_questions').select('id, code').eq('origin_id', q.id);
  const rv = q.review || null;
  let units = Array.isArray(q.units) ? [...q.units] : [];
  main.innerHTML = `<div class="wrap wide">
    <div class="bar" style="margin-bottom:12px"><a class="btn sm" href="#${q.status === 'draft' ? 'review' : 'search'}">← 목록</a><span class="qcode" style="font-size:var(--qb-text-title)">${esc(q.code || '')}</span>${catTag(q.category)} ${q.status === 'draft' ? '<span class="tag">확인 전</span>' : '<span class="tag ok">확인 끝</span>'} ${revTag(rv)}
      ${origin ? `<span class="dim cap">원본 <a href="#q/${origin.id}" class="qcode">${esc(origin.code)}</a></span>` : ''}${(variants.data || []).length ? `<span class="dim cap">변형 ${(variants.data || []).map(v => `<a href="#q/${v.id}" class="qcode">${esc(v.code)}</a>`).join(' ')}</span>` : ''}
      <span class="sp"></span>${q.shared ? '' : '<button class="btn sm" id="shgo" title="검수가 애매하면 다른 조교·선생님도 같이 보게 넘겨요. 확인 기다리는 문제 맨 위에 보여요">공통 검수로 넘기기</button>'}${q.category !== 'variant' ? `<button class="btn sm" id="mkvar">변형 만들기</button>` : ''}<button class="btn sm" id="dl">문제 한글 파일</button><button class="btn sm" id="dls">해설 한글 파일</button>${isAdmin() ? '<button class="btn sm danger" id="del">삭제</button>' : ''}</div>
    ${q.dup?.length && !q.dup_ok ? `<div class="card" id="dupbox" style="padding:12px 16px;margin-bottom:12px;border-color:var(--qb-color-red)"><div class="bar"><b>중복 의심</b><span class="dim cap">이미 있는 문제와 거의 같아요:</span>${q.dup.map(d => `<a href="#q/${esc(d.id)}" class="qcode">${esc(d.code)}</a> <span class="dim cap">${d.sim}% 같음</span>`).join(' ')}<span class="sp"></span><button type="button" class="btn sm" id="dupok" title="다른 문제가 맞으면 눌러요. 다시 검사해도 표시하지 않아요">중복 아님</button>${isAdmin() ? '<button type="button" class="btn sm danger" id="dupdel">이 문제 지우기</button>' : ''}</div></div>` : ''}
    ${q.shared ? `<div class="card" id="shbox" style="padding:12px 16px;margin-bottom:12px;border-color:var(--qb-color-yellow, #d9a400)"><div class="bar"><b>공통 검수</b><span class="dim cap">${esc(q.shared.name || '')} · ${fmtDate(q.shared.at)}</span><span class="sp"></span><button type="button" class="btn sm solid" id="shend">공통 검수 끝내기</button></div>
      <p style="margin:8px 0">${esc(q.shared.note || '')}</p>${(q.shared.notes || []).map(n => `<p class="cap" style="margin:4px 0"><b>${esc(n.name || '')}</b> <span class="faint">${fmtDate(n.at)}</span> ${esc(n.text)}</p>`).join('')}
      <div class="bar" style="margin-top:8px"><input id="shtxt" placeholder="의견 남기기 (예: 정답 ③이 맞아요, 그림 다시 봐 주세요)" style="flex:1;min-width:200px"><button type="button" class="btn sm" id="shadd">의견 남기기</button></div></div>` : ''}
    <div class="split">
      <div class="pane"><div class="card" style="padding:16px"><div class="bar"><h3 style="margin:0">${q.img && q.source_q ? '원본' : origin ? '원본 문제(변형 전)' : '미리보기'}</h3><span class="sp"></span><div class="seg" id="lv"><button class="on" data-v="orig">원본</button><button data-v="html">타이핑</button><button data-v="hwp">한글 모양</button></div></div>
        <div id="left" style="margin-top:12px"></div></div>
        <div class="card" style="padding:16px"><div class="bar"><h3 style="margin:0">검수</h3><span class="sp"></span><button class="btn sm" id="rerev">다시 검수</button><button class="btn sm" id="retype">다시 타이핑</button></div><div id="flags"></div></div></div>
      <div><form class="card ed" id="ed" novalidate style="padding:16px">
        <h3>타이핑 <small class="dim cap">수식은 $ $ 사이 한글 수식 · 그림은 [[그림1]]</small></h3>
        <label class="f">본문<textarea name="stem" rows="9">${esc(t.stem)}</textarea></label>
        <div id="chs"></div><div class="bar" style="margin-top:6px"><button type="button" class="btn sm" id="addch">보기 더하기</button><button type="button" class="btn sm" id="noch">서술형(보기 없음)</button><span id="ctbar" class="bar"></span></div>
        <div class="grid g2" style="gap:10px;margin-top:10px"><label class="f">정답 <small class="faint">복수 정답 2|4</small><input name="answer" value="${esc(t.answer || q.answer || '')}"></label>
          <label class="f">난이도<select name="difficulty"><option value="">안 정함</option>${[1, 2, 3, 4, 5].map(d => `<option value="${d}"${q.difficulty === d ? ' selected' : ''}>${DIFF[d]}</option>`).join('')}</select></label></div>
        <label class="f" style="margin-top:10px">해설<textarea name="explain" rows="5">${esc(t.explain || '')}</textarea></label>
        <h3 style="margin-top:16px">그림 <small class="dim cap">원본 또는 다시 그린 그림 중 골라요</small></h3><div class="figs" id="figs"></div>
        <h3 style="margin-top:16px">문제 정보</h3>
        <div class="grid g2" style="gap:10px">
          <label class="f">구분<select name="category"${q.category === 'variant' ? ' disabled' : ''}>${['private', 'own', 'variant'].map(c => `<option value="${c}"${q.category === c ? ' selected' : ''}>${CAT[c]}</option>`).join('')}</select></label>
          <label class="f">과목<select name="subject">${subjOptions(q.subject || '')}</select></label>
          <div class="f" style="grid-column:1/-1"><span>단원</span><div class="bar" id="units"></div></div>
          <label class="f">연도<input name="year" type="number" value="${q.year || ''}"></label><label class="f">학교<input name="school" value="${esc(q.school || '')}"></label>
          <label class="f">출처 종류<select name="source_kind"><option value="exam"${q.source_kind !== 'workbook' ? ' selected' : ''}>시험지</option><option value="workbook"${q.source_kind === 'workbook' ? ' selected' : ''}>내신 문제집</option></select></label><label class="f">쪽 <small class="faint">문제집</small><input name="book_page" maxlength="40" value="${esc(q.book_page || '')}"></label>
          <label class="f">출처(시험지·문제집 이름)<input name="source" value="${esc(q.source || '')}"></label><label class="f">출처 번호<input name="source_q" type="number" value="${q.source_q || ''}"></label>
          <label class="f" style="grid-column:1/-1">개념 태그 <small class="faint">쉼표로 나눠요 · 비슷한 문제 고를 때 써요</small><input name="t_concept" list="tl-c" value="${esc(tagsOf(q, '개념').join(', '))}" placeholder="예: 몰 농도 계산, 용액 희석"></label>
          <label class="f" style="grid-column:1/-1">유형 태그 <small class="faint">쉼표로 나눠요</small><input name="t_type" list="tl-t" value="${esc(tagsOf(q, '유형').join(', '))}" placeholder="예: 그래프 해석, 자료 분석"></label>
          <datalist id="tl-c"></datalist><datalist id="tl-t"></datalist>
          <label class="f" style="grid-column:1/-1">문제 특징<input name="feature" value="${esc(q.feature || '')}" placeholder="예: 몰 농도 계산, 그래프 해석"></label>
          <label class="f" style="grid-column:1/-1">메모<input name="memo" value="${esc(q.memo || '')}"></label>
        </div>
        <div class="bar" style="margin-top:16px"><button class="btn solid" id="done">${q.status === 'draft' ? '확인 끝 · 한글 파일 만들기' : '저장 · 한글 파일 다시 만들기'}</button><button type="button" class="btn" id="keep">고친 것만 저장</button><span class="sp"></span><span class="cap dim">${q.updated_at ? '마지막 저장 ' + fmtDate(q.updated_at) : ''}</span></div>
        <p class="msg" id="msg"></p></form></div></div></div>`;
  const ed = $('#ed'), msg = $('#msg');
  /* 보기: 글(한 줄에 하나) 또는 표(열 제목 + 칸). 표일 때도 저장은 '칸 | 칸' 글이라 다른 화면은 그대로 읽어요 (정서진 12-26) */
  const drawCh = () => {
    const T = t.choice_table && t.choices.length ? { head: t.choice_table.head || [], rows: t.choices.map(Hwpx.splitCells) } : null;
    if (T) {
      const n = Math.max(2, T.head.length, ...T.rows.map(r => r.length)), cols = a => Array.from({ length: n }, (_, c) => a[c] || '');
      const inp = (r, c, v) => `<div><input data-r="${r}" data-c="${c}" value="${esc(v)}" data-ph="${r < 0 ? '열 제목' : '빈칸'}" style="width:100%"></div>`;
      $('#chs').innerHTML = `<div class="cht" style="grid-template-columns:28px repeat(${n}, minmax(0, 1fr))"><span></span>${cols(T.head).map((v, c) => inp(-1, c, v)).join('')}${T.rows.map((r, i) => `<span>${CIRC[i] || i + 1}</span>${cols(r).map((v, c) => inp(i, c, v)).join('')}`).join('')}</div>`;
      $('#ctbar').innerHTML = `<button type="button" class="btn sm" data-ct="add"${n < 6 ? '' : ' disabled'}>열 더하기</button><button type="button" class="btn sm" data-ct="cut"${n > 2 ? '' : ' disabled'}>끝 열 빼기</button><button type="button" class="btn sm" data-ct="line">${t.choice_table.line === false ? '테두리 넣기' : '테두리 빼기'}</button><button type="button" class="btn sm" data-ct="off">글로 바꾸기</button>`;
    } else {
      $('#chs').innerHTML = t.choices.map((c, i) => `<div class="row"><span>${CIRC[i] || i + 1}</span><div><input data-ch="${i}" value="${esc(c)}" style="width:100%"></div></div>`).join('');
      $('#ctbar').innerHTML = t.choices.length > 1 ? '<button type="button" class="btn sm" data-ct="on" title="원본의 보기가 표이면 눌러요">표로 바꾸기</button>' : '';
    }
    $$('#chs input').forEach(rendWrap); };
  const ctRead = () => { const R = []; $$('#chs input[data-r]').forEach(x => { const r = +x.dataset.r + 1; (R[r] = R[r] || [])[+x.dataset.c] = x.value; }); t.choice_table.head = R[0].map(x => x.trim()); t.choices = R.slice(1).map(Hwpx.joinCells); };
  $('#ctbar').addEventListener('click', e => { const b = e.target.closest('[data-ct]'); if (!b) return; const a = b.dataset.ct;
    if (a === 'on') {
      const g = Hwpx.guessTable(t.choices) || { head: ['', ''], rows: t.choices.map(c => [c, '']) };
      t.choice_table = { head: g.head, line: true }; t.choices = g.rows.map(Hwpx.joinCells);
      // 본문 끝줄에 열 제목을 이어 써 둔 것(예: 'HCl / NH3')이면 제목으로 옮겨요
      const L = ed.stem.value.trimEnd().split('\n'), h = Hwpx.splitCells(L[L.length - 1].replace(/\s\/\s/g, ' | '));
      if (!g.head.some(Boolean) && L.length > 1 && h.length === g.head.length && h.every(Boolean)) { t.choice_table.head = h; ed.stem.value = L.slice(0, -1).join('\n'); ed.stem._rend?.(); }
    } else if (a === 'off') { const T = Hwpx.choiceTable(t); if (T) t.choices = T.rows.map(r => r.map((c, j) => [T.head[j], c].filter(Boolean).join(' ')).join(', ')); delete t.choice_table; }
    else if (a === 'line') t.choice_table.line = t.choice_table.line === false;
    else {
      const T = Hwpx.choiceTable(t), n = (T ? T.head.length : 2) + (a === 'add' ? 1 : -1); if (n < 2 || n > 6) return;
      const fit = r => Array.from({ length: n }, (_, j) => r[j] || '');
      t.choice_table.head = fit(t.choice_table.head || []); t.choices = t.choices.map(c => Hwpx.joinCells(fit(Hwpx.splitCells(c))));
    }
    drawCh(); drawLeft(); });
  drawCh(); rendWrap(ed.stem); rendWrap(ed.explain);
  const rerend = () => { ed.stem._rend?.(); ed.explain._rend?.(); };
  $('#chs').addEventListener('input', e => { if (e.target.dataset.ch != null) t.choices[+e.target.dataset.ch] = e.target.value; else if (e.target.dataset.r != null) ctRead(); });
  $('#addch').onclick = () => { if (t.choices.length < 7) { t.choices.push(t.choice_table ? Hwpx.joinCells((t.choice_table.head || ['', '']).map(() => '')) : ''); drawCh(); } };
  $('#noch').onclick = () => { t.choices = []; delete t.choice_table; drawCh(); };
  const drawUnits = () => { const ai = t.unit_ai || [], same = ai.length && ai.length === units.length && ai.every(u => units.includes(u));
    $('#units').innerHTML = units.map(u => `<span class="tag">${esc(unitLabel(ed.subject.value, u))}</span>`).join('') + (same ? ` <small class="dim">AI가 고른 단원${t.unit_reason ? ' · ' + esc(t.unit_reason) : ''}</small>` : '') + `<button type="button" class="btn sm" id="pu">단원 고르기</button>`; $('#pu').onclick = async () => { const l = await pickUnits(ed.subject.value, units); if (l) { units = l; drawUnits(); } }; };
  drawUnits();
  ed.subject.onchange = () => { units = units.filter(u => unitsOf(ed.subject.value).some(x => x.name === u)); drawUnits(); };
  // 같은 과목에서 이미 쓴 태그를 골라 쓸 수 있게 (같은 개념을 다르게 적지 않게)
  const fillTags = () => { const L = (typeof QMETA !== 'undefined' && QMETA) || [], subj = ed.subject.value;
    for (const [k, id] of [['개념', 'tl-c'], ['유형', 'tl-t']]) { const seen = new Map(); L.filter(x => x.subject === subj).forEach(x => tagsOf(x, k).forEach(t => seen.has(tagKey(t)) || seen.set(tagKey(t), t)));
      $('#' + id).innerHTML = [...seen.values()].sort((a, b) => a.localeCompare(b, 'ko')).map(t => `<option value="${esc(t)}">`).join(''); } };
  fillTags(); ed.subject.addEventListener('change', fillTags);
  const drawFigs = () => { $('#figs').innerHTML = t.figs.map((f, i) => `<div class="figc" data-i="${i}"><b class="cap">그림 ${i + 1}</b> <small class="dim">${esc(f.desc || '')}</small>
      <div class="two" style="margin-top:6px"><label class="${f.use !== 'gen' ? 'on' : ''}"><img src="${f.orig}" alt="원본"><span><input type="radio" name="fu${i}" value="orig"${f.use !== 'gen' ? ' checked' : ''}> 원본</span></label>
      <label class="${f.use === 'gen' ? 'on' : ''}">${f.gen ? `<img src="${f.gen}" alt="다시 그림">` : `<span class="dim cap" style="padding:20px 0">${f.genError ? esc(f.genError) : '아직 없음'}</span>`}<span><input type="radio" name="fu${i}" value="gen"${f.use === 'gen' ? ' checked' : ''}${f.gen ? '' : ' disabled'}> 다시 그림</span></label></div>
      <div class="bar" style="margin-top:6px"><button type="button" class="btn sm" data-a="redraw">다시 그리기</button><span class="sp"></span><small class="dim">${f.w_mm || ''}mm</small></div></div>`).join('') || '<p class="dim cap">그림이 없어요.</p>'; };
  drawFigs();
  $('#figs').addEventListener('change', e => { const c = e.target.closest('.figc'); if (!c) return; t.figs[+c.dataset.i].use = e.target.value; drawFigs(); });
  $('#figs').addEventListener('click', async e => { const b = e.target.closest('[data-a=redraw]'); if (!b) return; const i = +b.closest('.figc').dataset.i;
    if (!DESK) return alertBox('설치형 프로그램에서만 돼요', '그림 다시 그리기는 PC에 설치한 문제은행 프로그램에서 AI 프로그램으로 해요.');
    await aiDetect(); if (!drawerTool()) return alertBox('AI 프로그램이 없어요', '설정 화면에서 Gemini·Claude·Codex 중 하나를 설치하고 로그인하면 그림을 다시 그릴 수 있어요.');
    b.disabled = true; b.textContent = '그리는 중…'; try { t.figs[i].gen = await redraw(t.figs[i].orig); t.figs[i].use = 'gen'; delete t.figs[i].genError; } catch (err) { t.figs[i].genError = String(err.message || err).slice(0, 200); toast(t.figs[i].genError, 5000); } drawFigs(); });
  const readForm = () => { t.stem = ed.stem.value; t.answer = normAns(ed.answer.value); t.explain = ed.explain.value; t.choices = t.choices.map(c => String(c)); return t; };
  let lv = q.img && q.source_q ? 'orig' : 'html';
  const left = $('#left');
  async function drawLeft() {
    $$('#lv button').forEach(b => b.classList.toggle('on', b.dataset.v === lv));
    if (lv === 'orig') left.innerHTML = origin && !q.img ? typedHtml(origin.typed, { answer: true }) : q.img ? `<img class="orig-img" src="${q.img}" alt="원본 문제">${q.sol_img ? `<p class="cap dim" style="margin:10px 0 4px">원본 해설</p><img class="orig-img" src="${q.sol_img}" alt="원본 해설">` : ''}` : '<p class="dim">원본 그림이 없어요(한글 파일에서 옮긴 문제).</p>';
    else if (lv === 'html') left.innerHTML = typedHtml(readForm(), { answer: true });
    else { const bytes = await buildHwpx([{ ...q, typed: readForm() }], { withAnswer: true }); await hwpxPreviewInto(left, bytes); }
  }
  $('#lv').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { lv = b.dataset.v; drawLeft(); } };
  ed.addEventListener('input', () => { if (lv === 'html') { clearTimeout(ed._t); ed._t = setTimeout(drawLeft, 300); } });
  drawLeft();
  const drawFlags = review => { $('#flags').innerHTML = reviewHtml(review || {}, review); };
  drawFlags(rv);
  // AI에게 피드백하기: 틀린 지적이면 지우고, 사람이 쓴 이유를 규칙으로 남겨 다음 검수·타이핑에 넣어요
  $('#flags').addEventListener('click', async e => { const b = e.target.closest('[data-nofix]'); if (!b) return;
    const rv0 = q.review, it = rv0?.items?.[+b.dataset.nofix]; if (!it) return;
    const by = it.by.map(x => AI_NAME[x] || x).join('·'), what = `${WHERE(it.where)}: '${String(it.wrong || '').slice(0, 60)}' → '${String(it.right || '').slice(0, 60)}'${it.why ? ` (${String(it.why).slice(0, 80)})` : ''}`;
    const f = await dialog({ title: 'AI에게 피드백하기', text: `${by}의 지적 — ${what}`, ok: '지적 지우고 규칙으로 남기기',
      html: `<label class="f" style="margin-top:12px">왜 틀린 지적인가요? <small class="faint">AI가 다음부터 지킬 규칙이 돼요</small><textarea name="rule" rows="4" placeholder="예: 공통 지문 [036~037] 번호는 문항마다 따로 붙이니 없어도 지적하지 마.">${esc(`이런 지적은 하지 마: ${what}. 이유: `)}</textarea></label>
        <label class="f">어디에 쓸까요<select name="scope"><option value="review">검수할 때</option><option value="all">타이핑·검수 둘 다</option><option value="typing">타이핑할 때</option></select></label>
        <label class="chk" style="margin-top:6px"><input type="checkbox" name="only"> 규칙은 남기지 않고 이 지적만 지우기</label>` });
    if (!f) return;
    const rule = String(f.get('rule') || '').trim(), only = f.get('only') === 'on';
    if (!only && rule.length < 4) return toast('이유를 적어 주세요(규칙이 돼요).');
    try {
      if (!only) { const ins = await sb.from('bank_ai_rules').insert({ scope: f.get('scope') || 'review', rule: rule.slice(0, 600), example: { where: it.where, wrong: it.wrong, right: it.right, why: it.why, by: it.by }, question_id: q.id }); if (ins.error) throw ins.error; AI_RULES = null; }
      const items = rv0.items.filter(x => x !== it), level = items.some(x => x.level === 'red') ? 'red' : items.length ? 'yellow' : (rv0.ran || []).length ? 'ok' : 'none';
      const fb = [...(rv0.feedback || []), { ...it, at: new Date().toISOString(), rule: only ? null : rule.slice(0, 600) }];
      q.review = { ...rv0, items, level, feedback: fb };
      const up = await sb.from('bank_questions').update({ review: q.review }).eq('id', q.id); if (up.error) throw up.error;
      drawFlags(q.review); refreshBadge(); toast(only ? '지적을 지웠어요.' : '지적을 지우고 규칙으로 남겼어요. 다음 타이핑·검수부터 모든 PC에서 써요.', 5000);
    } catch (err) { toast('저장하지 못했어요: ' + (err.message || err), 6000); }
  });
  $('#flags').addEventListener('click', e => { const b = e.target.closest('[data-fix]'); if (!b) return; readForm();
    const w = b.dataset.w, rr = b.dataset.r, where = b.dataset.fix;
    const m = where.match(/(\d)/), key = /choice/.test(where) && m ? null : where === 'answer' ? 'answer' : where === 'explain' ? 'explain' : 'stem';
    if (key === null) { const i = +m[1] - 1; if (t.choices[i] != null && t.choices[i].includes(w)) t.choices[i] = t.choices[i].replace(w, rr); else t.choices[i] = rr; drawCh(); }
    else if (key === 'answer') { ed.answer.value = normAns(rr); }
    else if (ed[key].value.includes(w)) { ed[key].value = ed[key].value.replace(w, rr); rerend(); } else return toast('그 글을 찾지 못했어요. 직접 고쳐 주세요.');
    b.disabled = true; b.textContent = '적용함'; drawLeft(); });
  const imgsForAI = async () => { const out = []; if (q.img) out.push({ name: 'img1.png', data: await urlToPngB64(q.img) }); if (q.sol_img) out.push({ name: 'img2.png', data: await urlToPngB64(q.sol_img) }); return out; };
  $('#rerev').onclick = async e => { if (!q.img) return toast('원본 그림이 없어서 검수할 수 없어요.'); await aiDetect(); const b = e.target; b.disabled = true; b.textContent = '검수 중…';
    try { const res = await aiReview({ ...readForm(), _hasSol: !!q.sol_img }, await imgsForAI(), s => { b.textContent = s.length > 24 ? s.slice(0, 24) + '…' : s; }); q.review = res; drawFlags(res); const row = await offloadRow({ typed: readForm() }, { code: q.code, subject: q.subject }); t.figs = row.typed.figs || t.figs; await sb.from('bank_questions').update({ review: res, typed: row.typed }).eq('id', q.id); } catch (err) { toast(String(err.message || err), 5000); }
    b.disabled = false; b.textContent = '다시 검수'; };
  $('#retype').onclick = async e => { if (!q.img) return toast('원본 그림이 없어서 타이핑할 수 없어요.');
    if (t.stem && !await dialog({ title: '다시 타이핑', text: '지금 타이핑한 내용을 AI가 새로 친 것으로 바꿔요.', ok: '다시 타이핑' })) return;
    await aiDetect(); const b = e.target; b.disabled = true;
    try { const qc = await urlToCanvas(q.img), sc = q.sol_img ? await urlToCanvas(q.sol_img) : null;
      const res = await aiTypeOne({ qCanvas: qc, sCanvas: sc, pxmm: qc.width / (q.w_mm || 100), subject: ed.subject.value, onStep: s => { b.textContent = s; } });
      await offloadRow(res, { code: q.code, subject: q.subject });   // 새로 자른 그림도 Drive로
      await sb.from('bank_questions').update({ typed: res.typed, review: res.review, answer: res.typed.answer || q.answer || '', units: units.length ? units : res.meta.units, difficulty: q.difficulty || res.meta.difficulty, feature: q.feature || res.meta.feature, kind: res.meta.kind }).eq('id', q.id);
      route();
    } catch (err) { toast(String(err.message || err), 6000); b.disabled = false; b.textContent = '다시 타이핑'; } };
  const rowOf = () => { readForm(); return { typed: t, answer: t.answer, kind: t.choices.length ? 'mc' : 'sa', difficulty: +ed.difficulty.value || null, category: q.category === 'variant' ? 'variant' : ed.category.value, subject: ed.subject.value || null, units, year: +ed.year.value || null, school: ed.school.value.trim() || null, source: ed.source.value.trim() || null, source_kind: ed.source_kind.value, book_page: ed.book_page.value.trim() || null, source_q: +ed.source_q.value || null, feature: ed.feature.value.trim() || null, memo: ed.memo.value.trim() || null, tags: withTags({ tags: withTags(q, '개념', ed.t_concept.value.split(',')) }, '유형', ed.t_type.value.split(',')) }; };
  // 구분·과목이 바뀌면 코드가 새로 붙어요: 변형·한글 파일도 맞추고 화면을 새 코드로 다시 열어요
  const recoded = async nq => { if (!nq || nq.code === q.code) return false; await rewriteAfterRecode([q.id]); toast(`문제 코드가 ${q.code} → ${nq.code}로 바뀌었어요.`, 5000); return true; };
  $('#keep').onclick = async () => { msg.className = 'msg'; msg.textContent = '저장 중…'; try { const nq = await saveQuestion(rowOf(), { id: q.id }); msg.className = 'msg good'; msg.textContent = '저장했어요.'; if (await recoded(nq)) route(); } catch (e) { msg.className = 'msg bad'; msg.textContent = e.message; } };
  ed.addEventListener('submit', async e => { e.preventDefault(); const row = rowOf();
    msg.className = 'msg bad';
    if (!row.typed.stem.trim()) return msg.textContent = '본문이 비어 있어요.';
    if (!row.subject) return msg.textContent = '과목을 골라 주세요.';
    if (rv?.level === 'red' && q.status === 'draft' && !await dialog({ title: '빨강 표시가 있어요', text: '두 AI가 모두 틀렸다고 한 곳이 있어요. 원본과 비교해 고쳤나요?', ok: '확인했어요' })) return msg.textContent = '';
    msg.className = 'msg'; msg.textContent = '한글 파일 만드는 중…';
    try { const nq = await saveQuestion({ ...row, status: 'done' }, { id: q.id, done: true }); const rc = await recoded(nq); msg.className = 'msg good'; msg.textContent = '저장했어요. 한글 파일도 만들었어요' + (ME.teacher ? ' (Drive에 올리는 중).' : '.'); refreshBadge();
      if (q.status === 'draft') { const nx = await sb.from('bank_questions').select('id').eq('status', 'draft').neq('id', q.id).order('created_at').limit(1); if (nx.data?.[0] && await dialog({ title: '저장했어요', text: '다음 확인할 문제로 갈까요?', ok: '다음 문제' })) return location.hash = '#q/' + nx.data[0].id; }
      if (rc) route();
    } catch (err) { msg.className = 'msg bad'; msg.textContent = '저장하지 못했어요: ' + (err.message || err); } });
  $('#dl').onclick = async () => { if (await saveFile(`${q.code || '문제'}.hwpx`, await buildProblemHwpx({ ...q, typed: readForm() }))) toast('저장했어요.'); };
  $('#dls').onclick = async () => { if (await saveFile(`${q.code || '문제'}_해설.hwpx`, await buildSolHwpx({ ...q, typed: readForm() }))) toast('저장했어요.'); };
  // 공통 검수(정서진 12-13): 넘기기·의견·끝내기. 의견은 서버의 최신 값에 붙여요
  const shSave = async fn => { const cur = await sb.from('bank_questions').select('shared').eq('id', q.id).single(); if (cur.error) return toast(cur.error.message, 5000);
    const v = fn(cur.data.shared); const u = await sb.from('bank_questions').update({ shared: v }).eq('id', q.id); if (u.error) return toast(u.error.message, 5000); q.shared = v; route(); return true; };
  $('#shgo')?.addEventListener('click', async () => { const note = await dialog({ title: '공통 검수로 넘기기', text: '다른 조교·선생님이 확인 기다리는 문제 맨 위에서 이 문제를 보고 같이 검수해요.', input: { label: '무엇이 애매한가요?', area: true, rows: 3, value: '' }, ok: '넘기기' });
    if (note == null) return; if (await shSave(() => ({ by: ME.id, name: ME.name || '', at: new Date().toISOString(), note: String(note).trim().slice(0, 500), notes: [] }))) toast('공통 검수로 넘겼어요.'); });
  $('#shadd')?.addEventListener('click', async () => { const t = $('#shtxt').value.trim(); if (!t) return;
    await shSave(v => ({ ...(v || { by: ME.id, name: ME.name || '', at: new Date().toISOString(), note: '' }), notes: [...((v && v.notes) || []), { by: ME.id, name: ME.name || '', at: new Date().toISOString(), text: t.slice(0, 500) }] })); });
  $('#shend')?.addEventListener('click', async () => { if (!await dialog({ title: '공통 검수 끝내기', text: '같이 검수를 마쳤으면 공통 검수 목록에서 빼요. 남긴 의견도 같이 지워져요.', ok: '끝내기' })) return; if (await shSave(() => null)) toast('공통 검수를 끝냈어요.'); });
  $('#dupok')?.addEventListener('click', async () => { const u = await sb.from('bank_questions').update({ dup: null, dup_ok: true }).eq('id', q.id); if (u.error) return toast(u.error.message, 5000); q.dup = null; q.dup_ok = true; $('#dupbox')?.remove(); if (DUP_IDX) DUP_IDX.rows = DUP_IDX.rows.map(x => x.id === q.id ? { ...x, dup_ok: true, dup: null } : x); toast('중복 아님으로 표시했어요.'); });
  $('#dupdel')?.addEventListener('click', () => $('#del')?.click());
  $('#del')?.addEventListener('click', async () => { if (!await dialog({ title: '문제 삭제', text: `${q.code} 문제를 지울까요? 한글 파일도 같이 지워져요(Drive 파일은 그대로 남아요).`, ok: '삭제', danger: true })) return;
    const d = await sb.from('bank_questions').delete().eq('id', q.id); if (d.error) return toast(d.error.message, 5000); toast('지웠어요.'); location.hash = '#search'; });
  $('#mkvar')?.addEventListener('click', () => makeVariant(q));
};

/* ---------- 기존 한글 문제 옮기기 ---------- */
/* ---------- 기존 한글 문제 옮기기: PDF처럼 작업 창(탭)에서 해요(정서진 12-12) ---------- */
/* 한글 파일들 → 문제 목록. 원본 한글 쪽 그림(rhwp)도 같이 돌려줘요. */
async function readHwpFiles(files, say) {
  const found = [], pages = [];
  for (const f of files) {
    try {
      say(`${f.name} 읽는 중…`);
      let bytes = new Uint8Array(await f.arrayBuffer());
      if (bytes[0] === 0xD0 && bytes[1] === 0xCF) { say(`${f.name}: 옛 한글(HWP)을 HWPX로 바꾸는 중…`); bytes = await hwpToHwpx(bytes); }
      const doc = await Hwpx.read(bytes);
      try { (await hwpxSvgs(bytes, 30)).forEach((svg, i) => pages.push({ file: f.name, n: i + 1, svg })); } catch (e) { console.warn('원본 쪽 그리기 실패', f.name, e); }
      const figs = await Promise.all(doc.figs.map(async fg => { if (!fg.bytes) return null; const ext = (fg.href || '').split('.').pop().toLowerCase(); const mime = ext === 'png' ? 'image/png' : /jpe?g/.test(ext) ? 'image/jpeg' : ext === 'bmp' ? 'image/bmp' : ext === 'gif' ? 'image/gif' : 'image/png';
        let url = `data:${mime};base64,${b64.fromBytes(fg.bytes)}`; if (!/png|jpeg/.test(mime)) { try { url = (await urlToCanvas(url)).toDataURL('image/png'); } catch { return null; } } return { orig: url, gen: null, use: 'orig', w_mm: Math.round(fg.w_mm * 10) / 10, h_mm: Math.round(fg.h_mm * 10) / 10, desc: '' }; }));
      let qs = doc.qs?.length ? doc.qs : Hwpx.splitQuestions(doc.lines);
      if (!qs.length) qs = [{ num: 1, ...Hwpx.splitQuestions(['1. ' + doc.lines.join('\n')])[0] }];
      for (const s of qs) {
        // 그림 번호를 문제마다 1부터 다시 매겨요
        const used = []; const stem = s.stem.replace(/\[\[그림(\d+)\]\]/g, (_, n) => { used.push(+n); return `[[그림${used.length}]]`; });
        let k = used.length; const choices = s.choices.map(c => c.replace(/\[\[그림(\d+)\]\]/g, (_, n) => { used.push(+n); return `[[그림${++k}]]`; }));
        found.push({ file: f.name, head: doc.lines.slice(0, 2).join(' ').slice(0, 200), num: s.num, wm: doc.watermark, typed: { stem, choices, ...(s.choice_table ? { choice_table: s.choice_table } : {}), answer: s.answer || '', explain: s.explain || '', figs: used.map(n => figs[n - 1]).filter(Boolean) }, on: true });
      }
    } catch (e) { found.push({ file: f.name, error: e.message || String(e) }); }
  }
  return { found, pages };
}
function makeHwpWork(wid) {
  const root = document.createElement('div'); root.className = 'work';
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const work = { id: wid, el: root, jobIds: [], kind: 'hwp' };
  let L = [], P = [], files = [], cat = 'own', sk = 'exam', view = 'typed', saving = null, sel = null, stopReq = false;
  root.innerHTML = `
    <div class="cut"><div class="pages" id="left"><div class="drop"><h3>한글 파일을 고르세요</h3><p class="dim">HWP·HWPX 여러 개 가능 · 문항 번호로 문제를 나누고 수식·그림까지 그대로 옮겨요 · 파일 하나에 문제 하나여도 돼요</p><button class="btn solid" id="pick">한글 파일 고르기</button></div></div>
    <div class="side"><div class="card" style="padding:16px">
      <div class="bar"><div class="seg" id="view"><button data-v="typed" class="on">옮길 모양</button><button data-v="orig">원본 한글</button></div><span class="sp"></span><button class="btn sm" id="pick2">다른 파일</button></div>
      <p class="cap dim" style="margin:8px 0 0">왼쪽에서 문제마다 확인하고, 틀린 곳은 '고치기'로 바로 고쳐요. 정답·단원은 저장한 뒤 문제 화면에서 넣어요.</p></div>
    <form class="card" style="padding:16px" id="meta" novalidate><div class="grid" style="gap:10px">
      <div class="f"><span>구분</span><div class="seg" id="cat"><button type="button" data-c="own" class="on">선생님 자체</button><button type="button" data-c="private">사설</button></div></div>
      <p class="cap msg bad" id="wmnote" hidden>파일 안에 사설 자료 출처 표시(무단 배포 안내 같은 문구)가 있어서 구분을 '사설'로 골라 두었어요. 그 문구는 문제에서 빼고 저장해요.</p>
      <div class="f"><span>출처 종류</span><div class="seg" id="sk"><button type="button" data-k="exam" class="on">시험지</button><button type="button" data-k="workbook">내신 문제집</button></div></div>
      <label class="f">과목<select name="subject">${subjOptions('')}</select></label>
      <div class="grid g2" style="gap:10px"><label class="f">연도<input name="year" type="number" min="1990" max="2100" value="${new Date().getFullYear()}"></label>
        <label class="f">상태<select name="status"><option value="draft">확인 기다림</option><option value="done">바로 확인 끝</option></select></label></div>
      <label class="chk"><input type="checkbox" id="redraw"${PREF.redraw ? ' checked' : ''}> 저장할 때 그림을 AI로 다시 그리기 <small class="faint">사진 같은 그림·작은 기호는 원본</small></label>
      <p class="cap dim" style="margin:0">출처는 파일 이름, 출처 번호는 문항 번호로 넣어요.</p>
    </div></form>
    <div class="card" style="padding:16px"><h3>문제 <small class="dim" id="cnt"></small></h3><div class="rows" id="rows"></div>
      <div class="bar" style="margin-top:12px"><button class="btn solid" id="save" disabled>고른 문제 저장</button><button class="btn" id="hstop" hidden title="지금 저장하는 문제까지만 하고 멈춰요. 다시 '저장'을 누르면 남은 문제부터 해요">잠시 멈춤</button></div><p class="msg" id="msg"></p></div>
    </div></div>`;
  const left = $('#left'), msg = $('#msg'), meta = $('#meta');
  const good = () => L.filter(x => !x.error), pickN = () => good().filter(x => x.on && !x.code).length;
  const short = t => String(t || '').replace(/\$[^$]*\$/g, '[수식]').replace(/\[\[그림\d+\]\]/g, '[그림]').replace(/\s+/g, ' ').trim().slice(0, 28);
  function drawRows() {
    drawTabs();
    const g = good(); $('#cnt').textContent = g.length ? `${g.length}개${g.some(x => x.code) ? ` · 저장 ${g.filter(x => x.code).length}` : ''}` : '';
    $('#rows').innerHTML = L.map((x, i) => x.error ? `<div class="r"><span class="msg bad">${esc(x.file)}: ${esc(x.error)}</span></div>`
      : `<div class="r${i === sel ? ' on' : ''}" data-i="${i}"><input type="checkbox" data-c="${i}" ${x.on ? 'checked' : ''} ${x.code ? 'disabled' : ''} aria-label="${x.num}번 고르기"><b style="min-width:34px">${x.num}번</b><span class="dim" style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${x.code ? `<span class="qcode">${esc(x.code)}</span>` : esc(short(x.typed.stem))}</span></div>`).join('');
    const n = pickN(); const b = $('#save'); b.disabled = !n || !!saving; b.textContent = saving ? saving : `고른 ${n}문제 저장`;
    const hs = $('#hstop'); hs.hidden = !saving || saving === '단원 찾는 중'; hs.disabled = stopReq; hs.textContent = stopReq ? '멈추는 중…' : '잠시 멈춤';
  }
  function card(x, i) {
    if (x.error) return '';
    return `<div class="card qcard${i === sel ? ' on' : ''}" data-q="${i}" style="padding:16px"><div class="bar"><label class="chk"><input type="checkbox" data-c="${i}" ${x.on ? 'checked' : ''} ${x.code ? 'disabled' : ''}> <b>${x.num}번</b></label><span class="dim cap">${esc(x.file)}</span><span class="sp"></span>
      ${x.code ? `<a class="btn sm" href="#q/${x.id}">${esc(x.code)} 열기</a>` : `<button type="button" class="btn sm" data-ed="${i}">${x.edit ? '고치기 끝' : '고치기'}</button>`}</div>
      <div class="qunits cap" data-u="${i}" style="margin-top:6px">${unitTags(x)}</div>
      ${x.edit ? `<label class="f" style="margin-top:8px">문제 <small class="faint">수식은 $…$, 그림은 [[그림1]]</small><textarea data-stem="${i}" rows="${Math.min(14, x.typed.stem.split('\n').length + 2)}">${esc(x.typed.stem)}</textarea></label>
        <label class="f">선지 <small class="faint">한 줄에 하나</small><textarea data-ch="${i}" rows="${Math.max(2, x.typed.choices.length + 1)}">${esc(x.typed.choices.join('\n'))}</textarea></label>` : ''}
      <div style="margin-top:8px">${typedHtml(x.typed, { num: x.num, answer: true })}</div></div>`;
  }
  const unitTags = x => (x.units || []).length ? `<span class="dim">단원</span> ${x.units.map(u => `<span class="tag">${esc(unitLabel(meta.subject.value, u))}</span>`).join(' ')} <small class="faint">${esc(x.unitSrc || '')}</small>` : `<span class="faint">${unitBusy ? 'AI가 단원 찾는 중…' : '단원 없음(저장 뒤 문제 화면에서 넣어요)'}</span>`;
  const drawUnits = () => good().forEach(x => { const i = L.indexOf(x), e = root.querySelector(`.qunits[data-u="${i}"]`); if (e) e.innerHTML = unitTags(x); });
  /* 단원 자동 넣기: 파일 이름(예: '변화와 다양성_산화와 환원')으로 먼저, 그다음 AI가 문제마다(25개씩 한 번에) */
  let unitBusy = null, unitStep = '', unitRun = 0;
  function autoUnits(fromName) {
    if (fromName) {
      const vote = {};
      for (const x of good()) { const g = guessUnitFromText(x.file.replace(/\.(hwpx?)$/i, '') + ' ' + (x.head || '')); x.guess = g; if (g) vote[g.subject] = (vote[g.subject] || 0) + 1; }
      const top = Object.entries(vote).sort((a, b) => b[1] - a[1])[0];
      if (top && !meta.subject.value) meta.subject.value = top[0];
    }
    const subj = meta.subject.value, names = unitsOf(subj).map(u => u.name);
    for (const x of good()) { if (x.code) continue; x.units = x.guess && x.guess.subject === subj && x.guess.unit ? [x.guess.unit] : []; x.unitSrc = x.units.length ? '파일 이름으로' : ''; }
    drawUnits();
    if (!subj || !DESK) return;
    const my = ++unitRun;
    unitBusy = (async () => {
      await aiDetect();
      const byFile = {}; for (const x of good()) if (!x.code) (byFile[x.file] = byFile[x.file] || []).push(x);
      let done = 0, total = good().filter(x => !x.code).length;
      for (const [, xs] of Object.entries(byFile)) {
        const qs = xs.map(x => ({ n: x.num, text: (x.typed.stem + ' ' + x.typed.choices.join(' / ')).replace(/\[\[그림\d+\]\]/g, '[그림]').replace(/\s+/g, ' ').slice(0, 400) }));
        const got = await aiUnitsBatch(subj, qs, k => { unitStep = `단원 ${done + k}/${total}`; drawTabs(); });
        if (my !== unitRun) return;
        for (const x of xs) if (got[x.num]?.length) { x.units = got[x.num].filter(u => names.includes(u)); x.unitSrc = 'AI가 고름'; }
        done += xs.length; drawUnits();
      }
    })().catch(e => console.warn(e)).finally(() => { if (my === unitRun) { unitBusy = null; unitStep = ''; drawUnits(); drawTabs(); } });
  }
  function drawLeft() {
    if (!L.length) return;
    if (view === 'orig') { left.innerHTML = P.length ? P.map(p => `<div class="pg hwpg"><img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(p.svg)}" alt="${esc(p.file)} ${p.n}쪽" style="width:100%;display:block;border-radius:var(--qb-radius-sm)"><span class="pn">${esc(p.file)} · ${p.n}쪽</span></div>`).join('') : '<div class="card"><p class="empty">원본 쪽을 그리지 못했어요.</p></div>'; return; }
    left.innerHTML = L.map(card).join('') || '<div class="card"><p class="empty">문제를 찾지 못했어요.</p></div>';
  }
  async function openFiles(fs) {
    files = fs; sel = null; left.innerHTML = '<div class="card"><p class="empty" id="ld">파일을 여는 중…</p></div>';
    const r = await readHwpFiles(fs, t => { const e = left.querySelector('#ld'); if (e) e.textContent = t; });
    L = r.found; P = r.pages;
    // 같은 파일을 다시 열면 이미 저장한 문제(출처 = 파일 이름, 같은 번호)는 저장된 것으로 표시하고 건너뛰어요(정서진 12-13)
    let skipped = 0;
    try { const names = [...new Set(good().map(x => srcOf(x)))];
      const ex = names.length ? await sb.from('bank_questions').select('id, code, source, source_q').in('source', names).limit(5000) : { data: [] };
      const have = new Map((ex.data || []).map(q => [q.source + '#' + q.source_q, q]));
      for (const x of good()) { const q = have.get(srcOf(x) + '#' + x.num); if (q) { x.code = q.code; x.id = q.id; x.on = false; skipped++; } }
    } catch (e) { console.warn('이미 저장한 문제 확인 실패', e); }
    if (good().some(x => x.wm)) { cat = 'private'; $$('#cat button').forEach(b => b.classList.toggle('on', b.dataset.c === cat)); }
    $('#wmnote').hidden = !good().some(x => x.wm);
    msg.className = 'msg'; msg.textContent = `${good().length}문제를 찾았어요.${skipped ? ` 이 중 ${skipped}문제는 이미 저장돼 있어서 건너뛰고 남은 ${good().length - skipped}문제만 저장해요.` : ''} 왼쪽에서 확인해 주세요.`;
    drawLeft(); drawRows(); autoUnits(true);
  }
  meta.subject.addEventListener('change', () => { for (const x of good()) delete x.guess; autoUnits(false); });
  const pick = async () => { if (saving) return; const f = await pickFiles('hwp'); if (f.length) openFiles(f); };
  $('#pick').onclick = pick; $('#pick2').onclick = pick;
  $('#hstop').onclick = () => { stopReq = true; drawRows(); };
  $('#view').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; view = b.dataset.v; $$('#view button').forEach(x => x.classList.toggle('on', x === b)); drawLeft(); };
  $('#cat').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; $$('#cat button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#sk').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; sk = b.dataset.k; $$('#sk button').forEach(x => x.classList.toggle('on', x === b)); };
  root.addEventListener('change', e => { const c = e.target.dataset.c; if (c == null || e.target.closest('#cat')) return; L[+c].on = e.target.checked; $$(`[data-c="${c}"]`).forEach(x => { x.checked = e.target.checked; }); drawRows(); });
  root.addEventListener('input', e => {
    const s = e.target.dataset.stem, c = e.target.dataset.ch, i = s ?? c; if (i == null) return; const x = L[+i];
    if (s != null) x.typed.stem = e.target.value; else x.typed.choices = e.target.value.split('\n').map(t => t.replace(/^\s*[①②③④⑤]\s*/, '').trim()).filter(Boolean);
    const box = e.target.closest('.qcard').lastElementChild; box.innerHTML = typedHtml(x.typed, { num: x.num, answer: true });
  });
  root.addEventListener('click', e => {
    const ed = e.target.closest('[data-ed]'); if (ed) { const x = L[+ed.dataset.ed]; x.edit = !x.edit; const c = ed.closest('.qcard'); c.outerHTML = card(x, +ed.dataset.ed); drawRows(); return; }
    const r = e.target.closest('#rows .r[data-i]'); if (r && e.target.tagName !== 'INPUT') { sel = +r.dataset.i; if (view !== 'typed') { view = 'typed'; $$('#view button').forEach(x => x.classList.toggle('on', x.dataset.v === 'typed')); drawLeft(); }
      $$('.qcard').forEach(c => c.classList.toggle('on', +c.dataset.q === sel)); $(`.qcard[data-q="${sel}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); drawRows(); }
  });
  $('#save').onclick = async () => {
    if (!meta.subject.value) { msg.className = 'msg bad'; meta.subject.focus(); return msg.textContent = '과목을 골라 주세요.'; }
    if (unitBusy) { msg.className = 'msg'; msg.textContent = 'AI가 단원을 다 찾을 때까지 기다리는 중…'; saving = '단원 찾는 중'; drawRows(); await unitBusy; saving = null; }
    const pick = good().filter(x => x.on && !x.code); let n = 0;
    const okUnits = unitsOf(meta.subject.value).map(u => u.name);
    // 그림 다시 그리기(정서진 12-12: 한글 옮기기도 기본). 두 개씩 미리 그려 두고, 저장은 번호 순서대로 해요.
    const draw = $('#redraw').checked && DESK && drawerTool();
    if ($('#redraw').checked && !draw && good().some(x => x.typed.figs.length)) toast(DESK ? '그림을 그릴 AI 프로그램이 없어서 원본 그림으로 저장해요. 설정에서 설치할 수 있어요.' : '그림 다시 그리기는 설치형 프로그램에서만 돼요. 원본 그림으로 저장해요.', 6000);
    let drawn = 0; const nFig = draw ? pick.reduce((a, x) => a + x.typed.figs.filter(bigFig).length, 0) : 0;
    stopReq = false; const release = await awakeHold();
    const drawOne = async x => { if (!draw) return;
      for (const f of x.typed.figs) { if (!bigFig(f) || f.gen || stopReq) continue;
        await slotTake(); if (stopReq) { slotGive(); continue; } try { f.gen = await redraw(f.orig); f.use = 'gen'; delete f.genError; } catch (e) { f.genError = String(e.message || e).slice(0, 200); } finally { slotGive(); }
        drawn++; } };
    const pre = pick.map(x => drawOne(x));
    try {
    for (const [k, x] of pick.entries()) { if (stopReq) break; ++n; saving = `저장 중… ${n}/${pick.length}`; drawRows(); msg.className = 'msg';
      msg.textContent = draw && nFig ? `그림 다시 그리는 중 ${drawn}/${nFig} · 저장 ${n - 1}/${pick.length}` : saving;
      const tick = draw && nFig ? setInterval(() => { msg.textContent = `그림 다시 그리는 중 ${drawn}/${nFig} · 저장 ${n - 1}/${pick.length}`; }, 1000) : null;
      await pre[k]; if (tick) clearInterval(tick);
      try {
        const q = await saveQuestion({ category: cat, subject: meta.subject.value, year: +meta.year.value || null, source: srcOf(x), source_kind: sk, source_q: x.num, typed: x.typed, units: (x.units || []).filter(u => okUnits.includes(u)), ...(x.typed.answer ? { answer: x.typed.answer } : {}), kind: x.typed.choices.length ? 'mc' : 'sa', status: meta.status.value, body_text: x.typed.stem.slice(0, 4000) }, { done: meta.status.value === 'done' });
        x.code = q.code; x.id = q.id; x.edit = false;
      } catch (err) { saving = null; drawLeft(); drawRows(); msg.className = 'msg bad'; msg.textContent = `${x.file} ${x.num}번에서 멈췄어요: ${err.message}`; return; } }
    } finally { release(); }
    if (stopReq) { await Promise.allSettled(pre); stopReq = false; saving = null; drawLeft(); drawRows(); const left = pickN();
      msg.className = 'msg good'; msg.textContent = `${n}문제를 저장하고 멈췄어요. 남은 ${left}문제는 '고른 ${left}문제 저장'을 누르면 이어서 해요. 창을 닫았거나 프로그램을 껐다면 같은 파일을 다시 열면 저장한 문제는 건너뛰어요.`; refreshBadge(); return; }
    saving = null; drawLeft(); drawRows(); const fg = pick.flatMap(x => x.typed.figs), ng = fg.filter(f => f.use === 'gen').length;
    msg.className = 'msg good'; msg.textContent = `${pick.length}문제를 저장했어요.${draw && fg.length ? ` 그림 ${ng}개는 다시 그렸고 ${fg.length - ng}개는 원본이에요.` : ''}`; refreshBadge();
  };
  // 아주 작은 그림(원자 기호 같은 글자 크기 그림)은 그대로 둬요
  const srcOf = x => x.file.replace(/\.(hwpx?)$/i, '');
  const bigFig = f => f && f.orig && ((f.w_mm || 0) >= 12 || (f.h_mm || 0) >= 12);
  work.title = () => files.length ? files[0].name.replace(/\.(hwpx?)$/i, '') + (files.length > 1 ? ` 외 ${files.length - 1}` : '') : '한글 옮기기';
  work.status = () => saving ? { t: saving.replace('저장 중… ', '저장 '), run: true } : unitBusy ? { t: unitStep || '단원 찾는 중', run: true } : good().length ? { t: `한글 ${good().length}문제${good().some(x => x.code) ? ` · 저장 ${good().filter(x => x.code).length}` : ''}` } : null;
  work.busy = () => !!saving || good().some(x => !x.code);
  work.close = () => root.remove();
  work.open = pick;
  return work;
}
VIEWS.import = async main => {
  // 열려 있는 빈 한글 작업 창이 있으면 그걸, 없으면 새로 열어요
  let w = WORKS.find(x => x.kind === 'hwp' && !x.busy() && x.status() == null);
  if (!w) { w = makeHwpWork(++WORK_SEQ); WORKS.push(w); }
  WORK_ON = w.id; return VIEWS.add(main);
};
