// 화면 2: 문제 찾기 · 시험지 만들기 · 변형 문제 · 오답노트 · 교재 작업용 꺼내기 · 설정
'use strict';
/* ---------- 시험지에 담은 문제 (이 PC에 저장) ---------- */
const PAPER_KEY = '5cience-bank-paper';
const PAPER = Object.assign({ title: '', cols: 2, items: [], answerSheet: true, codes: true, startNo: 1, form: 'miro', sub: '', period: 4, area: '과학탐구 영역', subj: '', copyright: '이 모의고사에 관한 저작권은 5CIENCE 과학 연구소에 있습니다.' }, (() => { try { return JSON.parse(localStorage.getItem(PAPER_KEY)) || {}; } catch { return {}; } })());
const paperSave = () => { try { localStorage.setItem(PAPER_KEY, JSON.stringify(PAPER)); } catch {} drawNav(curKey()); };
const inPaper = id => PAPER.items.includes(id);
const paperToggle = id => { const i = PAPER.items.indexOf(id); if (i >= 0) PAPER.items.splice(i, 1); else PAPER.items.push(id); paperSave(); };

/* ---------- 오답률 (반별 성적에서 이 문제를 쓴 시험지) ---------- */
let RATE = null;
async function wrongRates(force) {
  if (RATE && !force) return RATE;
  RATE = new Map();
  try {
    const tt = await sb.from('tests').select('id, answers, bank_items').not('bank_items', 'is', null).limit(2000);
    const tests = (tt.data || []).filter(t => Array.isArray(t.bank_items) && t.bank_items.length); if (!tests.length) return RATE;
    const rr = await fetchAll(() => sb.from('rounds').select('id, test_id').in('test_id', tests.map(t => t.id)));
    const byT = new Map(tests.map(t => [t.id, t])), byR = new Map(rr.map(r => [r.id, byT.get(r.test_id)]));
    for (let i = 0; i < rr.length; i += 150) {
      const res = await fetchAll(() => sb.from('results').select('round_id, answers, absent').in('round_id', rr.slice(i, i + 150).map(r => r.id)));
      for (const x of res) { if (x.absent) continue; const t = byR.get(x.round_id); if (!t) continue;
        t.bank_items.forEach((qid, k) => { if (!qid) return; const s = RATE.get(qid) || { n: 0, wrong: 0 }; s.n++; if (!isRight(t.answers?.[k], x.answers?.[k])) s.wrong++; RATE.set(qid, s); }); }
    }
  } catch (e) { console.warn('오답률 계산 실패', e); }
  return RATE;
}
function isRight(key, a) { key = String(key ?? '').replace(/\s/g, ''); a = String(a ?? '').replace(/\s/g, ''); if (!key) return true; if (!a) return false; return key.split('|').some(k => k === a || k.split(',').sort().join(',') === a.split(',').sort().join(',')); }
const rateTxt = id => { const s = RATE?.get(id); return s && s.n >= 3 ? `오답률 ${Math.round(s.wrong / s.n * 100)}%` : ''; };

/* ---------- 문제 찾기 ---------- */
const SF = { q: '', dup: '', cat: '', sk: '', subject: '', unit: '', diff: '', kind: '', status: 'done', year: '', school: '', page: 0 };
let QMETA = null;
const QSEL = new Set();   // 출처 한꺼번에 바꾸기용으로 고른 문제
async function loadMeta(force) {
  if (QMETA && !force) return QMETA;
  QMETA = await fetchAll(() => sb.from('bank_questions').select(Q_COLS + ', body_text, memo').order('created_at', { ascending: false }));
  return QMETA;
}
const IMG_CACHE = new Map();
async function loadImgs(ids) { const need = ids.filter(id => !IMG_CACHE.has(id)); for (let i = 0; i < need.length; i += 20) { const r = await sb.from('bank_questions').select('id, img').in('id', need.slice(i, i + 20)); (r.data || []).forEach(x => IMG_CACHE.set(x.id, x.img)); } }
function filterQs(L) {
  const words = SF.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return L.filter(q => (!SF.dup || (q.dup?.length && !q.dup_ok)) && (!SF.cat || q.category === SF.cat) && (!SF.subject || q.subject === SF.subject) && (!SF.unit || (q.units || []).includes(SF.unit)) && (!SF.diff || String(q.difficulty) === SF.diff)
    && (!SF.sk || (q.source_kind || 'exam') === SF.sk) && (!SF.kind || q.kind === SF.kind) && (!SF.status || q.status === SF.status) && (!SF.year || String(q.year) === SF.year) && (!SF.school || (q.school || '').includes(SF.school))
    && words.every(w => [q.code, q.body_text, q.feature, q.source, q.book_page, q.school, q.memo, ...(q.units || [])].join(' ').toLowerCase().includes(w)));
}
VIEWS.search = async main => {
  const ok = live();
  const [L] = await Promise.all([loadMeta(true), wrongRates()]);
  if (!ok()) return;
  const years = [...new Set(L.map(q => q.year).filter(Boolean))].sort((a, b) => b - a);
  main.innerHTML = `<div class="wrap wide">${head('문제 쓰기', '문제 찾기', '코드·글자·단원·난이도로 찾고, 시험지에 담아요. 사설 문제는 학원 안에서만 써요.')}
    <form class="card" id="sf" style="padding:16px" novalidate><div class="grid g4" style="gap:10px">
      <label class="f" style="grid-column:span 2">찾기<input type="search" name="q" value="${esc(SF.q)}" placeholder="코드, 본문 글자, 특징, 출처"></label>
      <label class="f">구분<select name="cat"><option value="">모두</option>${Object.entries(CAT).map(([k, v]) => `<option value="${k}"${SF.cat === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="f">상태<select name="status"><option value="">모두</option><option value="done"${SF.status === 'done' ? ' selected' : ''}>확인 끝</option><option value="draft"${SF.status === 'draft' ? ' selected' : ''}>확인 전</option></select></label>
      <label class="f">과목<select name="subject">${subjOptions(SF.subject, '모두')}</select></label>
      <label class="f">단원<select name="unit"><option value="">모두</option>${unitOptions(SF.subject, [SF.unit])}</select></label>
      <label class="f">난이도<select name="diff"><option value="">모두</option>${[1, 2, 3, 4, 5].map(d => `<option value="${d}"${SF.diff === String(d) ? ' selected' : ''}>${DIFF[d]}</option>`).join('')}</select></label>
      <label class="f">형식<select name="kind"><option value="">모두</option><option value="mc"${SF.kind === 'mc' ? ' selected' : ''}>객관식</option><option value="sa"${SF.kind === 'sa' ? ' selected' : ''}>서술형</option></select></label>
      <label class="f">연도<select name="year"><option value="">모두</option>${years.map(y => `<option${SF.year === String(y) ? ' selected' : ''}>${y}</option>`).join('')}</select></label>
      <label class="f">학교<input name="school" value="${esc(SF.school)}"></label>
      <label class="f">중복<select name="dup"><option value="">모두</option><option value="1"${SF.dup ? ' selected' : ''}>중복 의심만</option></select></label>
      <label class="f">출처 종류<select name="sk"><option value="">모두</option><option value="exam"${SF.sk === 'exam' ? ' selected' : ''}>시험지</option><option value="workbook"${SF.sk === 'workbook' ? ' selected' : ''}>내신 문제집</option></select></label>
    </div></form>
    <div class="bar" style="margin:16px 0 8px"><b id="cnt"></b><span class="sp"></span><button class="btn sm" id="dupscan" title="이미 있는 모든 문제끼리 거의 같은 문제가 있는지 찾아요">전체 중복 검사</button><button class="btn sm" id="selall">찾은 문제 모두 고르기</button><button class="btn sm" id="srcedit" disabled>고른 문제 출처 바꾸기 (<span id="selc">0</span>)</button><button class="btn sm" id="addall">이 쪽 모두 담기</button><a class="btn sm solid" href="#paper">시험지 만들기 (<span id="pc">${PAPER.items.length}</span>)</a></div>
    <div class="qlist" id="ql"></div><div class="bar" style="justify-content:center;margin-top:16px" id="pager"></div></div>`;
  const sf = $('#sf');
  sf.addEventListener('input', e => { const n = e.target.name; if (!n) return; SF[n] = e.target.value; if (n === 'subject') { SF.unit = ''; sf.unit.innerHTML = `<option value="">모두</option>${unitOptions(SF.subject)}`; } SF.page = 0; clearTimeout(sf._t); sf._t = setTimeout(draw, 200); });
  sf.addEventListener('submit', e => e.preventDefault());
  const PER = 30;
  async function draw() {
    if (!ok()) return;
    const R = filterQs(L), pages = Math.ceil(R.length / PER), cur = R.slice(SF.page * PER, SF.page * PER + PER);
    $('#cnt').textContent = `${R.length}문제`;
    await loadImgs(cur.map(q => q.id)); if (!ok()) return;
    $('#ql').innerHTML = cur.map(q => `<div class="qc${inPaper(q.id) ? ' on' : ''}" data-id="${q.id}"><div class="top"><label class="chk" title="출처 한꺼번에 바꾸기용으로 고르기"><input type="checkbox" data-sel${QSEL.has(q.id) ? ' checked' : ''} aria-label="${esc(q.code)} 고르기"></label><span class="qcode">${esc(q.code)}</span>${catTag(q.category)}${dupTag(q)}${q.status === 'draft' ? '<span class="tag">확인 전</span>' : ''}${q.kind === 'sa' ? '<span class="tag">서술형</span>' : ''}${q.source_kind === 'workbook' ? '<span class="tag">문제집</span>' : ''}</div>
      <div class="body">${IMG_CACHE.get(q.id) ? `<img class="orig" src="${IMG_CACHE.get(q.id)}" alt="${esc(q.code)}" loading="lazy">` : `<p>${esc((q.body_text || '').slice(0, 200))}</p>`}</div>
      <div class="meta"><span>${esc(q.subject || '')}</span><span>${esc(unitsText(q))}</span>${q.difficulty ? `<span>난이도 ${DIFF_S[q.difficulty]}</span>` : ''}${rateTxt(q.id) ? `<span>${rateTxt(q.id)}</span>` : ''}${q.year ? `<span>${q.year}</span>` : ''}${q.school ? `<span>${esc(q.school)}</span>` : ''}${q.source_kind === 'workbook' && q.source ? `<span>${esc(q.source)}${q.book_page ? ' ' + esc(q.book_page) + '쪽' : ''}</span>` : ''}${q.feature ? `<span>${esc(q.feature)}</span>` : ''}</div>
      <div class="acts"><button class="btn sm ${inPaper(q.id) ? '' : 'solid'}" data-a="pick">${inPaper(q.id) ? '빼기' : '담기'}</button><a class="btn sm" href="#q/${q.id}">열기</a></div></div>`).join('') || '<p class="empty">찾는 문제가 없어요.</p>';
    $('#pager').innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button class="btn sm ${i === SF.page ? 'solid' : ''}" data-p="${i}">${i + 1}</button>`).join('') : '';
    selCount();
    $('#selall').onclick = () => { const all = R.every(q => QSEL.has(q.id)); R.forEach(q => all ? QSEL.delete(q.id) : QSEL.add(q.id)); draw(); };
    $('#dupscan').onclick = async () => { const b = $('#dupscan'); b.disabled = true;
      try { const r = await dupScanAll(t => { b.textContent = `검사 중 ${t}`; }); await loadMeta(true); L.splice(0, L.length, ...QMETA); SF.dup = r.found ? '1' : ''; $('#sf').dup.value = SF.dup; SF.page = 0;
        toast(r.found ? `${r.total}문제 중 중복 의심 ${r.found}문제를 찾았어요. '중복 의심만'으로 보여 줘요.` : `${r.total}문제를 검사했는데 중복 의심 문제가 없어요.`, 7000); }
      catch (e) { toast('중복 검사를 못 했어요: ' + (e.message || e), 6000); }
      finally { b.disabled = false; b.textContent = '전체 중복 검사'; } draw(); };
    $('#addall').onclick = () => { cur.forEach(q => { if (!inPaper(q.id)) PAPER.items.push(q.id); }); paperSave(); draw(); $('#pc').textContent = PAPER.items.length; };
  }
  const selCount = () => { $('#selc').textContent = QSEL.size; $('#srcedit').disabled = !QSEL.size; $('#selall').textContent = filterQs(L).every(q => QSEL.has(q.id)) && QSEL.size ? '고른 것 모두 풀기' : '찾은 문제 모두 고르기'; };
  $('#ql').addEventListener('change', e => { const c = e.target.closest('[data-sel]'); if (!c) return; const id = c.closest('.qc').dataset.id; c.checked ? QSEL.add(id) : QSEL.delete(id); selCount(); });
  $('#srcedit').onclick = async () => { const n = await editSources(L.filter(q => QSEL.has(q.id))); if (n) { QSEL.clear(); VIEWS.search(main); } };
  $('#ql').addEventListener('click', e => { const b = e.target.closest('[data-a=pick]'); if (!b) return; paperToggle(b.closest('.qc').dataset.id); $('#pc').textContent = PAPER.items.length; draw(); });
  $('#pager').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { SF.page = +b.dataset.p; draw(); $('#main').scrollTop = 0; } });
  draw();
};

/* ---------- 출처 한꺼번에 바꾸기 (정서진 12-12) ----------
   비운 칸은 그대로 둬요. 구분(자체↔사설)을 바꾸면 코드도 새로 붙어요(DB 060, 정서진 12-12 결정 변경).
   확인 끝난 문제(+변형)는 한글 파일을 다시 만들어 Drive 이름·폴더를 맞춰요. 변형 문제의 구분은 바꾸지 않아요. */
async function editSources(qs) {
  if (!qs.length) return 0;
  const vars = qs.filter(q => q.category === 'variant').length;
  const f = await dialog({ title: `${qs.length}문제 출처 바꾸기`, ok: '바꾸기', html: `<p class="dim">비워 둔 칸은 그대로 둬요.</p><div class="grid g2" style="gap:10px;margin-top:10px">
    <label class="f">출처 종류<select name="source_kind"><option value="">그대로</option><option value="exam">시험지</option><option value="workbook">내신 문제집</option></select></label>
    <label class="f">구분<select name="category"><option value="">그대로</option><option value="own">${CAT.own}</option><option value="private">${CAT.private}</option></select></label>
    <label class="f" style="grid-column:span 2">출처(시험지·문제집 이름)<input name="source" maxlength="120" autocomplete="off"></label>
    <label class="f">쪽(문제집)<input name="book_page" maxlength="40" autocomplete="off"></label>
    <label class="f">연도<input name="year" type="number" min="1990" max="2100"></label>
    <label class="f" style="grid-column:span 2">학교<input name="school" maxlength="60" autocomplete="off"></label></div>
    ${vars ? `<p class="dim" style="margin-top:8px">변형 문제 ${vars}개는 구분을 바꾸지 않아요(출처만 바꿔요).</p>` : ''}
    <p class="dim" style="margin-top:8px">구분을 바꾸면 문제 코드도 새로 붙어요(예: CH-T-26-0003 → CH-P-26-0012). 변형 문제 코드도 따라 바뀌고, 오답노트·시험지 연결은 그대로예요. 사설로 바꾼 문제는 오답노트처럼 학원 밖으로 나가는 자료에 안 들어가요.</p>` });
  if (!f) return 0;
  const v = k => String(f.get(k) || '').trim();
  const up = {};
  if (v('source_kind')) { up.source_kind = v('source_kind'); if (up.source_kind === 'exam') up.book_page = null; }
  if (v('source')) up.source = v('source');
  if (v('book_page')) up.book_page = v('book_page');
  if (v('year')) up.year = +v('year') || null;
  if (v('school')) up.school = v('school');
  const cat = v('category');
  if (!Object.keys(up).length && !cat) { toast('바꿀 칸이 없어요.'); return 0; }
  let n = 0, bad = 0, redo = [];
  const ids = qs.map(q => q.id);
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    if (Object.keys(up).length) { const r = await sb.from('bank_questions').update(up).in('id', part); if (r.error) { bad += part.length; continue; } }
    if (cat) {
      const move = qs.filter(q => part.includes(q.id) && q.category !== 'variant' && q.category !== cat);
      if (move.length) { const r = await sb.from('bank_questions').update({ category: cat }).in('id', move.map(q => q.id)); if (r.error) bad += move.length; else redo.push(...move.map(q => q.id)); }
    }
    n += part.length;
  }
  // 구분이 바뀐 '확인 끝' 문제: 한글 파일을 다시 만들면 Drive에 올릴 때 새 구분 폴더로 옮겨져요
  if (redo.length) await rewriteAfterRecode(redo);
  toast((bad ? `${n - bad}문제 바꿨고 ${bad}문제는 못 바꿨어요.` : `${n}문제 출처를 바꿨어요.`) + (redo.length ? ` 구분이 바뀐 ${redo.length}문제는 코드도 새로 붙었어요.` : ''), 5000);
  return n;
}

/* ---------- 시험지 만들기 ---------- */
VIEWS.paper = async main => {
  const ok = live();
  const r = PAPER.items.length ? await sb.from('bank_questions').select('*').in('id', PAPER.items) : { data: [] };
  if (!ok()) return;
  const byId = new Map((r.data || []).map(q => [q.id, q]));
  PAPER.items = PAPER.items.filter(id => byId.has(id)); paperSave();
  const items = () => PAPER.items.map(id => byId.get(id));
  main.innerHTML = `<div class="wrap">${head('문제 쓰기', '시험지 만들기', '담은 문제를 순서대로 한 한글 파일로 합쳐요. 기본은 선생님 시험지 양식(Miro 모의고사 모양: 2단, 교시·영역 제목, 성명·수험번호, 유의 사항, 쪽 번호)이고 A3·A4 둘 다 돼요.')}
    <form class="card" id="pf" novalidate><div class="grid g4" style="gap:10px">
      <label class="f" style="grid-column:span 2">시험지 이름<input name="title" value="${esc(PAPER.title)}" placeholder="예: 화학 3월 단원평가"></label>
      <label class="f">양식<select name="form"><option value="miro"${PAPER.form === 'miro' ? ' selected' : ''}>선생님 시험지 A3</option><option value="miro4"${PAPER.form === 'miro4' ? ' selected' : ''}>선생님 시험지 A4</option><option value="plain"${PAPER.form === 'plain' ? ' selected' : ''}>간단(예전 모양)</option></select></label>
      <label class="f">시작 번호<input name="startNo" type="number" min="1" value="${PAPER.startNo || 1}"></label>
      <label class="f mi" style="grid-column:span 2">위 제목 <small class="faint">비우면 시험지 이름</small><input name="sub" value="${esc(PAPER.sub || '')}" placeholder="예: 화학(상) 1,2단원 내신 대비 MIRO 모의고사 _ 기본편 1회차"></label>
      <label class="f mi">교시<input name="period" type="number" min="1" max="9" value="${PAPER.period || 4}"></label>
      <label class="f mi">과목 <small class="faint">괄호 안</small><input name="subj" value="${esc(PAPER.subj || '')}" placeholder="예: (내신 화학)"></label>
      <label class="f mi" style="grid-column:span 2">영역 제목<input name="area" value="${esc(PAPER.area || '과학탐구 영역')}"></label>
      <label class="f mi" style="grid-column:span 2">쪽 아래 글<input name="copyright" value="${esc(PAPER.copyright || '')}"></label>
      <label class="f pl">단<select name="cols"><option value="2"${PAPER.cols === 2 ? ' selected' : ''}>2단</option><option value="1"${PAPER.cols === 1 ? ' selected' : ''}>1단</option></select></label>
    </div><div class="bar" style="margin-top:10px"><label class="chk"><input type="checkbox" name="answerSheet"${PAPER.answerSheet ? ' checked' : ''}> 맨 뒤에 정답·해설</label><label class="chk"><input type="checkbox" name="codes"${PAPER.codes ? ' checked' : ''}> 문제 코드 찍기</label></div>
    <div class="bar" style="margin-top:14px"><button class="btn solid" data-a="save">한글 파일로 저장</button><button type="button" class="btn" data-a="prev">한글 모양 미리보기</button><button type="button" class="btn" data-a="reg">시험지·정답에 등록</button><span class="sp"></span><button type="button" class="btn sm danger" data-a="clear">모두 빼기</button></div>
    <p class="msg" id="pm"></p></form>
    <details class="card" id="auto"${PAPER.items.length ? '' : ' open'}><summary><h3 style="display:inline">자동으로 문제 고르기 <small class="dim">단원·난이도·형식별 문항 수를 정하면 문제은행에서 골라 담아요</small></h3></summary>
      <form id="af" novalidate style="margin-top:12px"><div class="grid g4" style="gap:10px">
        <label class="f">과목<select name="subject">${subjOptions(PAPER.auto?.subject || '', '과목 고르기')}</select></label>
        <label class="f">형식<select name="kind"><option value="">객관식·서술형 모두</option><option value="mc">객관식만</option><option value="sa">서술형만</option></select></label>
        <label class="f">순서<select name="order"><option value="unit">단원 순서</option><option value="diff">쉬운 문제부터</option><option value="mix">섞기</option></select></label>
        <label class="f">단원 상관없이 더 (문항)<input name="any" type="number" min="0" max="200" value="0"></label>
      </div>
      <div class="f" style="margin-top:12px"><span>단원별 문항 수 <small class="faint">( ) 안은 쓸 수 있는 문제 수</small></span><div id="aunits" class="grid g3" style="gap:6px 14px;margin-top:6px"><p class="dim">과목을 고르면 단원이 나와요.</p></div></div>
      <div class="f" style="margin-top:12px"><span>난이도별 문항 수 <small class="faint">비우면 상관없이. 모자라면 가까운 난이도로 채워요</small></span><div class="bar" style="margin-top:6px">${[1, 2, 3, 4, 5].map(d => `<label class="chk">${esc(DIFF[d])} <input name="d${d}" type="number" min="0" max="200" style="width:64px"></label>`).join('')}</div></div>
      <div class="bar" style="margin-top:12px">${Object.entries(CAT).map(([k, v]) => `<label class="chk"><input type="checkbox" name="cat_${k}" checked> ${esc(v)}</label>`).join('')}<label class="chk"><input type="checkbox" name="nodup" checked> 중복 의심 문제 빼기</label><label class="chk"><input type="checkbox" name="saLast" checked> 서술형은 맨 뒤로</label></div>
      <div class="bar" style="margin-top:12px"><button type="button" class="btn solid" data-af="add">골라서 담기 (<span id="atot">0</span>문항)</button><button type="button" class="btn" data-af="replace">비우고 새로 담기</button><span class="msg" id="am"></span></div></form></details>
    <div class="card"><div class="bar"><h3 style="margin:0">담은 문제 <small class="dim" id="pn"></small></h3><span class="sp"></span><label class="chk"><input type="checkbox" id="showPts"${PAPER.showPts ? ' checked' : ''}> 시험지에 배점 찍기</label><button type="button" class="btn sm" id="ptsEven">배점 고르게(100점)</button></div><div class="paper-list" id="pl" style="margin-top:10px"></div></div><div id="prev"></div></div>`;
  const pf = $('#pf'), pm = $('#pm');
  const formVis = () => { const m = pf.form.value !== 'plain'; pf.querySelectorAll('.mi').forEach(e => { e.hidden = !m; }); pf.querySelectorAll('.pl').forEach(e => { e.hidden = m; }); };
  formVis(); pf.form.addEventListener('change', formVis);
  const read = () => { PAPER.form = pf.form.value; PAPER.sub = pf.sub.value.trim(); PAPER.period = Math.max(1, +pf.period.value || 4); PAPER.subj = pf.subj.value.trim(); PAPER.area = pf.area.value.trim() || '과학탐구 영역'; PAPER.copyright = pf.copyright.value.trim();
    PAPER.title = pf.title.value.trim(); PAPER.cols = +pf.cols.value; PAPER.startNo = Math.max(1, +pf.startNo.value || 1); PAPER.answerSheet = pf.answerSheet.checked; PAPER.codes = pf.codes.checked; paperSave(); };
  pf.addEventListener('change', read);
  function drawList() {
    const L = items(), priv = L.filter(q => q.category === 'private').length;
    const sum = L.reduce((t, q) => t + (+PAPER.points?.[q.id] || 0), 0), setN = L.filter(q => PAPER.points?.[q.id] != null && PAPER.points[q.id] !== '').length;
    $('#pn').textContent = `${L.length}문제${priv ? ` · 사설 ${priv}문제(학원 안에서만)` : ''}${setN ? ` · 배점 합 ${Math.round(sum * 10) / 10}점${setN < L.length ? ` (${L.length - setN}문제 자동)` : ''}` : ''}`;
    $('#pl').innerHTML = L.map((q, i) => `<div class="it" data-id="${q.id}"><span class="no">${(PAPER.startNo || 1) + i}</span><div><div class="bar"><span class="qcode">${esc(q.code)}</span>${catTag(q.category)}<small class="dim">${esc(q.subject || '')} · ${esc((q.units || []).join(', '))}${q.answer ? ` · 정답 ${esc(q.answer)}` : ''}${q.difficulty ? ` · 난이도 ${q.difficulty}` : ''}</small><span class="sp"></span><label class="chk" title="배점">배점 <input type="number" data-pts min="0" max="100" step="0.1" value="${PAPER.points?.[q.id] ?? ''}" placeholder="자동" style="width:72px"></label></div><div style="margin-top:6px">${q.typed ? typedHtml(q.typed) : q.img ? `<img class="orig-img" src="${q.img}" style="max-width:420px">` : ''}</div></div>
      <div class="bar" style="flex-direction:column"><button class="btn sm" data-m="-1" ${i ? '' : 'disabled'}>위로</button><button class="btn sm" data-m="1" ${i < L.length - 1 ? '' : 'disabled'}>아래로</button><button class="btn sm danger" data-m="x">빼기</button></div></div>`).join('') || '<p class="empty">담은 문제가 없어요. <a href="#search">문제 찾기</a>에서 담아 주세요.</p>';
  }
  drawList();
  $('#pl').addEventListener('change', e => { const inp = e.target.closest('[data-pts]'); if (!inp) return; const id = inp.closest('.it').dataset.id; PAPER.points = PAPER.points || {};
    if (inp.value === '') delete PAPER.points[id]; else PAPER.points[id] = Math.max(0, Math.round(+inp.value * 10) / 10); paperSave(); drawList(); });
  $('#ptsEven').onclick = () => { const L = items(); if (!L.length) return; const n = L.length, base = Math.floor(1000 / n) / 10; PAPER.points = {}; L.forEach((q, i) => { PAPER.points[q.id] = i < n - 1 ? base : Math.round((100 - base * (n - 1)) * 10) / 10; }); paperSave(); drawList(); };
  $('#showPts').onchange = e => { PAPER.showPts = e.target.checked; paperSave(); };
  /* 자동으로 문제 고르기 (정서진 12-13: 시험지를 더 자세하게) */
  const af = $('#af'); let POOL = null;
  const afTotal = () => { const n = [...af.querySelectorAll('[data-unit]')].reduce((t, x) => t + (+x.value || 0), 0) + (+af.any.value || 0); $('#atot').textContent = n; return n; };
  async function afUnits() { const subj = af.subject.value; PAPER.auto = { ...(PAPER.auto || {}), subject: subj }; paperSave(); const box = $('#aunits');
    if (!subj) { box.innerHTML = '<p class="dim">과목을 고르면 단원이 나와요.</p>'; POOL = null; return afTotal(); }
    box.innerHTML = '<p class="dim">문제 수 세는 중…</p>';
    POOL = (await fetchAll(() => sb.from('bank_questions').select(Q_COLS).eq('status', 'done').eq('subject', subj))) || [];
    const saved = PAPER.auto?.units || {};
    box.innerHTML = unitsOf(subj).map(u => { const c = POOL.filter(q => (q.units || []).includes(u.name)).length; return `<label class="chk" style="justify-content:space-between"><span>${esc(unitLabel(subj, u.name))} <small class="faint">(${c})</small></span><input type="number" data-unit="${esc(u.name)}" min="0" max="${c}" value="${saved[u.name] || ''}" placeholder="0" style="width:64px"${c ? '' : ' disabled'}></label>`; }).join('') || '<p class="dim">이 과목은 단원이 없어요. \'단원 상관없이\'에 문항 수를 적어 주세요.</p>';
    afTotal(); }
  af.subject.addEventListener('change', afUnits); af.addEventListener('input', afTotal);
  if (af.subject.value) afUnits();
  af.addEventListener('click', async e => { const a = e.target.closest('[data-af]')?.dataset.af; if (!a) return; const am = $('#am'); am.className = 'msg';
    if (!af.subject.value || !POOL) return toast('과목을 먼저 골라 주세요.');
    const need = [...af.querySelectorAll('[data-unit]')].map(x => [x.dataset.unit, +x.value || 0]).filter(([, n]) => n > 0), any = +af.any.value || 0;
    if (!need.length && !any) return toast('단원별 문항 수나 \'단원 상관없이\' 문항 수를 적어 주세요.');
    PAPER.auto.units = Object.fromEntries(need); paperSave();
    const cats = Object.keys(CAT).filter(k => af['cat_' + k].checked), kind = af.kind.value;
    const taken = new Set(a === 'replace' ? [] : PAPER.items);
    const pool = POOL.filter(q => !taken.has(q.id) && cats.includes(q.category) && (!kind || q.kind === kind) && !(af.nodup.checked && q.dup?.length && !q.dup_ok));
    const dq = [1, 2, 3, 4, 5].map(d => +af['d' + d].value || 0), useD = dq.some(Boolean);
    const shuf = L => { for (let i = L.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [L[i], L[j]] = [L[j], L[i]]; } return L; };
    // 난이도 칸이 있으면 남은 몫이 큰 난이도부터, 모자라면 가까운 난이도로
    const score = q => { if (!useD) return 0; const d = q.difficulty || 3; if (dq[d - 1] > 0) return -100 - dq[d - 1]; let best = 9; dq.forEach((n, i) => { if (n > 0) best = Math.min(best, Math.abs(i + 1 - d)); }); return best; };
    const picked = [], short = [], used = new Set();
    const take = (list, n, label) => { const c = shuf(list.filter(q => !used.has(q.id))); let got = 0;
      while (got < n) { c.sort((x, y) => score(x) - score(y)); const q = c.shift(); if (!q) break; used.add(q.id); picked.push(q); got++; if (useD && q.difficulty && dq[q.difficulty - 1] > 0) dq[q.difficulty - 1]--; }
      if (got < n) short.push(`${label} ${n - got}문항`); };
    for (const [u, n] of need) take(pool.filter(q => (q.units || []).includes(u)), n, unitLabel(af.subject.value, u));
    if (any) take(pool, any, '단원 상관없이');
    if (!picked.length) { am.className = 'msg bad'; am.textContent = '조건에 맞는 문제가 없어요.'; return; }
    const uo = unitsOf(af.subject.value).map(u => u.name), ui = q => Math.min(...(q.units || []).map(u => uo.indexOf(u)).filter(i => i >= 0), 999);
    if (af.order.value === 'unit') picked.sort((x, y) => ui(x) - ui(y) || (x.difficulty || 3) - (y.difficulty || 3));
    else if (af.order.value === 'diff') picked.sort((x, y) => (x.difficulty || 3) - (y.difficulty || 3) || ui(x) - ui(y));
    else shuf(picked);
    if (af.saLast.checked) picked.sort((x, y) => (x.kind === 'sa') - (y.kind === 'sa'));
    if (a === 'replace') { if (PAPER.items.length && !await dialog({ title: '비우고 새로 담기', text: `담은 ${PAPER.items.length}문제를 빼고 새로 ${picked.length}문제를 담을까요?`, ok: '새로 담기' })) return; PAPER.items = []; PAPER.points = {}; }
    am.textContent = '문제 불러오는 중…'; const ids = picked.map(q => q.id);
    for (let i = 0; i < ids.length; i += 50) { const r = await sb.from('bank_questions').select('*').in('id', ids.slice(i, i + 50)); if (r.error) { am.className = 'msg bad'; am.textContent = r.error.message; return; } (r.data || []).forEach(q => byId.set(q.id, q)); }
    ids.forEach(id => { if (byId.has(id)) PAPER.items.push(id); }); paperSave(); drawList();
    am.className = short.length ? 'msg bad' : 'msg good'; am.textContent = `${picked.length}문제를 담았어요.` + (short.length ? ` 문제가 모자라요: ${short.join(', ')}` : '');
  });
  $('#pl').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; const id = b.closest('.it').dataset.id, i = PAPER.items.indexOf(id);
    if (b.dataset.m === 'x') PAPER.items.splice(i, 1); else { const j = i + +b.dataset.m; [PAPER.items[i], PAPER.items[j]] = [PAPER.items[j], PAPER.items[i]]; } paperSave(); drawList(); });
  const make = () => buildHwpx(items(), { title: PAPER.title || '시험지', cols: PAPER.cols, answerSheet: PAPER.answerSheet, codes: PAPER.codes, startNo: PAPER.startNo, form: PAPER.form, sub: PAPER.sub || PAPER.title, period: PAPER.period, area: PAPER.area, subj: PAPER.subj, copyright: PAPER.copyright, points: PAPER.points || {}, showPts: !!PAPER.showPts });
  pf.addEventListener('click', async e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; e.preventDefault(); read();
    const L = items(); if (!L.length && a !== 'clear') return toast('담은 문제가 없어요.');
    if (a === 'save') { if (L.some(q => q.category === 'private') && !await dialog({ title: '사설 문제가 들어 있어요', text: '사설 문제는 학원 안에서만 써요. 학원 밖으로 나가는 자료라면 변형 문제로 바꿔 주세요.', ok: '학원 안에서 써요' })) return;
      pm.textContent = '한글 파일 만드는 중…'; try { const bytes = await make(); if (await saveFile(`${PAPER.title || '시험지'}.hwpx`, bytes)) { pm.className = 'msg good'; pm.textContent = '저장했어요.'; } else pm.textContent = ''; } catch (err) { pm.className = 'msg bad'; pm.textContent = err.message; } }
    if (a === 'prev') hwpxPreviewInto($('#prev'), await make());
    if (a === 'clear' && await dialog({ title: '모두 빼기', text: '담은 문제를 모두 뺄까요?', ok: '빼기', danger: true })) { PAPER.items = []; paperSave(); drawList(); }
    if (a === 'reg') registerTest(L);
  });
};
async function registerTest(items) {
  const title = PAPER.title || await dialog({ title: '시험지 이름', input: { label: '시험지·정답에 등록할 이름' }, ok: '다음' });
  if (!title || !String(title).trim()) return;
  const noAns = items.map((q, i) => q.answer ? 0 : i + 1).filter(Boolean);
  if (!await dialog({ title: '시험지·정답에 등록', text: `'${title}' ${items.length}문항을 운영실 '시험지·정답'에 등록할까요? 정답·단원이 같이 들어가서 반별 성적·OMR 채점·오답노트에 바로 쓸 수 있어요.${noAns.length ? `\n정답이 없는 문항: ${noAns.join(', ')}번` : ''}`, ok: '등록' })) return;
  const maxC = Math.max(5, ...items.flatMap(q => q.kind === 'mc' ? String(q.answer || '').split('|').map(Number).filter(Boolean) : []));
  const n = items.length, P = PAPER.points || {}, fixed = items.filter(q => P[q.id] != null && P[q.id] !== ''), rest = n - fixed.length, left = Math.max(0, 100 - fixed.reduce((t, q) => t + +P[q.id], 0));
  // 배점을 적은 문제는 그 점수, 안 적은 문제는 100점에서 남은 점수를 고르게(모두 비우면 예전처럼 100점 균등)
  const base = rest ? Math.floor(left * 10 / rest) / 10 : 0; let k = 0;
  const pts = items.map(q => P[q.id] != null && P[q.id] !== '' ? +P[q.id] : (++k < rest ? base : Math.round((left - base * (rest - 1)) * 10) / 10));
  const row = { title: String(title).trim(), subject: items[0].subject || null, choices: Math.min(9, maxC), answers: items.map(q => String(q.answer || '')), points: pts, units: items.map(q => { const u = q.units || []; return u.length > 1 ? u : u[0] || ''; }), bank_items: items.map(q => q.id) };
  const r = await sb.from('tests').insert(row).select('id').single();
  if (r.error) return alertBox('등록하지 못했어요', r.error.message);
  alertBox('등록했어요', `'${row.title}'를 운영실 시험지·정답에 등록했어요.`);
}

/* ---------- 변형 문제 ---------- */
VIEWS.variant = async main => {
  const ok = live();
  const L = await loadMeta(true); await wrongRates(); if (!ok()) return;
  const src = L.filter(q => q.category !== 'variant' && q.status === 'done');
  const varCount = new Map(); L.filter(q => q.origin_id).forEach(q => varCount.set(q.origin_id, (varCount.get(q.origin_id) || 0) + 1));
  const rate = q => { const s = RATE.get(q.id); return s && s.n >= 3 ? s.wrong / s.n : -1; };
  src.sort((a, b) => rate(b) - rate(a));
  main.innerHTML = `<div class="wrap">${head('문제 쓰기', '변형 문제 만들기', '사설 문제를 AI가 숫자·상황을 바꾼 변형 문제로 만들어요. 변형은 원본 코드 뒤에 -V1, -V2가 붙고 학원 밖 자료(오답노트 등)에 쓸 수 있어요. 오답률 높은 문제가 위에 있어요.')}
    <div class="card"><input type="search" id="vq" placeholder="코드·글자로 찾기" style="width:100%"><table class="tbl" style="margin-top:10px"><thead><tr><th>코드</th><th>과목·단원</th><th>오답률</th><th>변형</th><th></th></tr></thead><tbody id="vt"></tbody></table></div></div>`;
  const draw = () => { const w = $('#vq').value.trim().toLowerCase();
    $('#vt').innerHTML = src.filter(q => !w || [q.code, q.body_text, q.feature, q.source].join(' ').toLowerCase().includes(w)).slice(0, 100).map(q => `<tr data-id="${q.id}"><td><a class="qcode" href="#q/${q.id}">${esc(q.code)}</a> ${catTag(q.category)}</td><td class="dim">${esc(q.subject || '')} · ${esc((q.units || []).join(', '))}</td><td>${rateTxt(q.id) || '-'}</td><td>${varCount.get(q.id) || 0}개</td><td><button class="btn sm solid" data-a="mk">변형 만들기</button></td></tr>`).join('') || '<tr><td class="empty" colspan="5">확인 끝난 문제가 없어요.</td></tr>'; };
  $('#vq').oninput = draw; draw();
  $('#vt').addEventListener('click', async e => { const b = e.target.closest('[data-a=mk]'); if (!b) return; const r = await sb.from('bank_questions').select('*').eq('id', b.closest('tr').dataset.id).single(); if (r.data) makeVariant(r.data); });
};
function variantCheckPrompt(t) {
  return `너는 고등학교 과학 선생님이야. 아래는 AI가 만든 새 문제야. 직접 풀어 보고 문제·정답·해설이 맞는지 검사해.
- 정답이 하나로 정해지는지, 숫자·단위·화학식이 맞는지, 보기 중 정답이 아닌 것이 정말 틀렸는지, 해설이 맞는지.
- 수식은 $ $ 안 한글 수식 문법(분수 {a} over {b}, 첨자 ^{ } _{ }, rm 바로 선 글자)이야.
${SCOPE}
문제(JSON):
${JSON.stringify({ stem: t.stem, choices: t.choices, answer: t.answer, explain: t.explain }, null, 1)}
아래 JSON 하나만 답해. 문제없으면 issues 는 [].
{"my_answer":"내가 푼 정답","issues":[{"where":"stem|choice1~choice5|answer|explain","wrong":"문제 있는 부분","right":"고친 글","why":"이유"}]}`;
}
async function makeVariant(q) {
  if (!DESK) return toast('설치형 프로그램에서만 할 수 있어요.');
  await aiDetect();
  const tools = ['gemini', 'codex', 'claude'].filter(aiHas);
  if (!tools.length) return alertBox('AI 프로그램이 없어요', '설정에서 AI 프로그램을 확인해 주세요.');
  const fd = await dialog({ title: `${q.code} 변형 만들기`, html: `<label class="f" style="margin-top:8px">만드는 AI<select name="tool">${tools.map(t => `<option value="${t}">${AI_NAME[t]}</option>`).join('')}</select></label>
    <label class="f" style="margin-top:10px">요청 <small class="faint">선택</small><textarea name="how" rows="3" placeholder="예: 숫자만 바꿔 줘 / 난이도를 조금 올려 줘 / 보기 ㄱㄴㄷ 내용을 바꿔 줘"></textarea></label>
    <label class="f" style="margin-top:10px">몇 개<select name="n"><option>1</option><option>2</option><option>3</option></select></label>`, ok: '만들기' });
  if (!fd) return;
  const tool = fd.get('tool'), how = String(fd.get('how') || '').trim(), n = +fd.get('n') || 1;
  const veil = document.createElement('div'); veil.className = 'veil'; veil.innerHTML = '<div class="modal"><h3>변형 문제 만드는 중</h3><p id="vs">AI에게 보내는 중…</p></div>'; document.body.appendChild(veil);
  const say = t => { const e = veil.querySelector('#vs'); if (e) e.textContent = t; };
  let lastId = null;
  try {
    const images = q.img ? [{ name: 'img1.png', data: await urlToPngB64(q.img) }] : [];
    for (let k = 0; k < n; k++) {
      say(`${k + 1}/${n} · ${AI_NAME[tool]}가 만드는 중…`);
      const prompt = variantPrompt(q, { subject: q.subject, units: q.units, how }) + (images.length ? '\n(참고: img1.png 는 원본 문제 그림이야.)' : '') + (k ? `\n이번이 ${k + 1}번째 변형이야. 앞의 변형과 다르게 만들어.` : '');
      const j = aiJson(await aiRun(tool, prompt, images));
      const t = cleanTyped(j, { typist: tool });
      // 원본 그림 중 변형에서 쓰는 것만 옮겨요
      const figs = q.typed?.figs || []; const used = [];
      t.stem = t.stem.replace(/\[\[그림(\d+)\]\]/g, (_, m) => { const f = figs[m - 1]; if (!f) return ''; used.push(f); return `[[그림${used.length}]]`; });
      t.figs = used;
      say(`${k + 1}/${n} · 다른 AI가 풀어 보며 검사하는 중…`);
      const checkers = tools.filter(x => x !== tool).slice(0, 2);
      const res = await Promise.all(checkers.map(async tool2 => { try { const r = aiJson(await aiRun(tool2, variantCheckPrompt(t), [])); const issues = Array.isArray(r.issues) ? r.issues : []; if (r.my_answer && t.answer && !sameAns(r.my_answer, t.answer)) issues.push({ where: 'answer', wrong: t.answer, right: String(r.my_answer), why: `${AI_NAME[tool2]}가 푼 답이 달라요` }); return { tool: tool2, ok: true, issues }; } catch (e) { return { tool: tool2, ok: false, error: String(e.message || e) }; } }));
      const review = mergeReview(res);
      const row = await saveQuestion({ category: 'variant', origin_id: q.id, subject: q.subject, units: q.units || [], difficulty: Math.min(5, Math.max(1, +j.difficulty || q.difficulty || 3)), kind: t.choices.length ? 'mc' : 'sa', answer: t.answer, typed: t, review, feature: String(j.feature || '').slice(0, 200), year: new Date().getFullYear(), source: `${q.code} 변형`, status: 'draft', body_text: t.stem.slice(0, 4000) });
      lastId = row.id;
    }
    veil.remove(); refreshBadge();
    toast(`변형 ${n}개를 만들었어요. 확인해 주세요.`, 5000);
    if (lastId) location.hash = '#q/' + lastId;
  } catch (e) { veil.remove(); alertBox('변형을 만들지 못했어요', String(e.message || e)); }
}

/* ---------- 오답노트 ---------- */
const NOTE_BASE = 'https://5cience-report.up.railway.app/?n=';
VIEWS.wrong = async (main, [roundId]) => {
  const ok = live();
  if (!roundId) {
    const tt = await sb.from('tests').select('id, title, bank_items').not('bank_items', 'is', null).limit(1000);
    const tests = (tt.data || []).filter(t => (t.bank_items || []).length), tIds = tests.map(t => t.id);
    const rr = tIds.length ? await sb.from('rounds').select('id, class_id, test_id, round_no, held_on').in('test_id', tIds).order('held_on', { ascending: false }).limit(200) : { data: [] };
    const cl = await sb.from('classes').select('id, name');
    if (!ok()) return;
    const tName = new Map(tests.map(t => [t.id, t.title])), cName = new Map((cl.data || []).map(c => [c.id, c.name]));
    main.innerHTML = `<div class="wrap">${head('문제 쓰기', '오답노트', '문제은행에서 만든 시험지(시험지·정답에 등록한 것)로 본 시험이면, 학생마다 틀린 문제의 변형·비슷한 문제를 모아 링크로 만들어요. 사설 원본은 넣지 않아요.')}
      <div class="card"><table class="tbl"><thead><tr><th>날짜</th><th>반</th><th>시험지</th><th></th></tr></thead><tbody>${(rr.data || []).map(r => `<tr class="click" data-r="${r.id}"><td>${esc(r.held_on)}</td><td>${esc(cName.get(r.class_id) || r.class_id)}</td><td>${esc(tName.get(r.test_id) || '')} <small class="dim">${r.round_no}회</small></td><td><span class="btn sm">고르기</span></td></tr>`).join('') || '<tr><td class="empty" colspan="4">문제은행 시험지로 본 시험이 아직 없어요. 시험지 만들기 → 시험지·정답에 등록 → 운영실에서 채점하면 여기에 나와요.</td></tr>'}</tbody></table></div></div>`;
    main.querySelectorAll('tr[data-r]').forEach(tr => tr.onclick = () => location.hash = '#wrong/' + tr.dataset.r);
    return;
  }
  const rd = await sb.from('rounds').select('id, class_id, test_id, round_no, held_on, tests(title, answers, bank_items)').eq('id', roundId).single();
  if (rd.error) throw rd.error;
  const t = rd.data.tests, items = t.bank_items || [];
  const [res, L, notes] = await Promise.all([sb.from('results').select('student_id, answers, absent, students(name)').eq('round_id', roundId), loadMeta(true), sb.from('bank_notes').select('student_id, token, created_at, opened_at, checks, items').eq('round_id', roundId), wrongRates()]);
  if (!ok()) return;
  const byId = new Map(L.map(q => [q.id, q]));
  const studs = (res.data || []).filter(x => !x.absent).map(x => ({ id: x.student_id, name: x.students?.name || '', wrong: items.map((qid, i) => isRight(t.answers?.[i], x.answers?.[i]) ? null : { i, qid }).filter(Boolean) })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const noteOf = new Map((notes.data || []).map(n => [n.student_id, n]));
  // 반에서 오답률 높은 문항 (위 3개)
  // 반에서 많이 틀렸다고 보려면 2명 이상 그리고 응시자의 30% 이상 (한 명만 틀린 문제를 '많이 틀린 문제'로 넣지 않게)
  const hotMin = Math.max(2, Math.ceil(studs.length * 0.3));
  const classRate = items.map((qid, i) => ({ qid, i, w: studs.filter(s => s.wrong.some(x => x.i === i)).length })).sort((a, b) => b.w - a.w).filter(x => x.w >= hotMin).slice(0, 3);
  const inTest = new Set(items);
  const outward = q => q && q.status === 'done' && (q.category === 'own' || q.category === 'variant');
  const variantsOf = id => L.filter(q => q.origin_id === id && outward(q));
  const rateOf = id => { const s = RATE.get(id); return s && s.n ? s.wrong / s.n : 0; };
  // 다 맞은 학생용 심화 문제 후보: 이 시험 단원의 확인 끝 자체·변형 문제 중 어려운 것 (반에서 많이 틀린 문항 변형 먼저)
  const testQs = items.map(id => byId.get(id)).filter(Boolean), testUnits = new Set(testQs.flatMap(q => q.units || [])), testSubj = new Set(testQs.map(q => q.subject));
  const hard = L.filter(x => outward(x) && !inTest.has(x.id) && testSubj.has(x.subject) && (x.units || []).some(u => testUnits.has(u)))
    .sort((a, b) => (b.difficulty || 3) - (a.difficulty || 3) || rateOf(b.id) - rateOf(a.id));
  function pickFor(s, opt) {
    if (!s.wrong.length) { if (!opt.chal) return [];
      const out = [], has = new Set(), add = (q, no) => { if (q && !has.has(q.id) && out.length < opt.chal) { has.add(q.id); out.push({ q: q.id, why: 'challenge', of: null, no }); } };
      classRate.forEach(h => { const q = byId.get(h.qid); if (q) variantsOf(q.origin_id || q.id).slice(0, 1).forEach(v => add(v, h.i + 1)); });
      hard.forEach(q => add(q, null));
      return out; }
    // no = 기준이 된 시험 문항 번호 (오답노트 화면에 '시험 3번 변형'처럼 보여 줘요)
    const out = [], has = new Set(), add = (q, why, of, no) => { if (q && outward(q) && !has.has(q.id) && out.length < opt.max) { has.add(q.id); out.push({ q: q.id, why, of, no }); return true; } return false; };
    for (const w of s.wrong) { const q = byId.get(w.qid); if (!q) continue;
      add(q, 'wrong', w.qid, w.i + 1);
      variantsOf(q.origin_id || q.id).slice(0, opt.var).forEach(v => add(v, 'variant', w.qid, w.i + 1));
      // 비슷한 문제: 이미 넣은 문제와 이번 시험에 나온 문제는 빼고 고른 뒤 개수를 세요
      L.filter(x => outward(x) && !has.has(x.id) && !inTest.has(x.id) && x.subject === q.subject && (x.units || []).some(u => (q.units || []).includes(u))).sort((a, b) => rateOf(b.id) - rateOf(a.id) || Math.abs((a.difficulty || 3) - (q.difficulty || 3)) - Math.abs((b.difficulty || 3) - (q.difficulty || 3))).slice(0, opt.sim).forEach(x => add(x, 'similar', w.qid, w.i + 1)); }
    if (opt.hot) classRate.forEach(h => { const q = byId.get(h.qid); if (q) variantsOf(q.origin_id || q.id).slice(0, 1).forEach(v => add(v, 'hot', h.qid, h.i + 1)); });
    return out;
  }
  main.innerHTML = `<div class="wrap">${head('오답노트', `${t.title} · ${rd.data.held_on}`, '학생마다 틀린 문제를 바탕으로 오답노트를 만들어요. 만든 링크는 운영실 공지사항 발송의 \'시험 결과 안내\'에 학생마다 자동으로 들어가요.')}
    <form class="card" id="nf"><div class="bar"><label class="chk">틀린 문제마다 변형 <select name="var"><option>1</option><option selected>2</option><option>0</option></select>개</label>
      <label class="chk">비슷한 문제 <select name="sim"><option>0</option><option selected>1</option><option>2</option></select>개</label>
      <label class="chk"><input type="checkbox" name="hot" checked> 반 오답률 높은 문제 변형</label><label class="chk">다 맞은 학생 심화 <select name="chal"><option>0</option><option>2</option><option selected>3</option><option>5</option></select>개</label><label class="chk">최대 <select name="max"><option>10</option><option selected>15</option><option>20</option></select>문제</label>
      <span class="sp"></span><button type="button" class="btn" id="ncopyall" hidden>링크 모두 복사</button><button class="btn solid">고른 학생 링크 만들기</button></div><p class="msg" id="nm"></p></form>
    <div class="card"><table class="tbl"><thead><tr><th><input type="checkbox" id="all" checked aria-label="모두"></th><th>학생</th><th>틀린 문항</th><th>넣을 문제</th><th>링크</th></tr></thead><tbody id="nt"></tbody></table></div></div>`;
  const nf = $('#nf'), opt = () => ({ var: +nf.var.value, sim: +nf.sim.value, hot: nf.hot.checked, max: +nf.max.value, chal: +nf.chal.value });
  // 학생이 오답노트에서 체크한 결과 (DB 057): 푼 문제·맞은 문제
  const checkText = n => { const c = Object.values(n?.checks || {}); return c.length ? ` · 푼 문제 ${c.length}/${(n.items || []).length} · 맞음 ${c.filter(x => x.ok).length}` : ''; };
  const draw = () => { const o = opt(); $('#nt').innerHTML = studs.map(s => { const p = pickFor(s, o), n = noteOf.get(s.id);
    return `<tr data-s="${s.id}"><td><input type="checkbox" data-c${p.length ? ' checked' : ' disabled'}></td><td>${esc(s.name)}</td><td>${s.wrong.map(w => w.i + 1).join(', ') || '<span class="dim">다 맞음</span>'}</td><td>${p.length}문제 <small class="dim">${p.filter(x => x.why === 'variant').length ? `변형 ${p.filter(x => x.why === 'variant').length}` : ''}${p.some(x => x.why === 'challenge') ? '심화' : ''}</small>${s.wrong.length && !p.length ? '<br><small class="msg bad">넣을 변형·자체 문제가 없어요</small>' : (() => { const miss = s.wrong.filter(w => !p.some(x => x.of === w.qid)).map(w => w.i + 1); return miss.length ? `<br><small class="dim" title="사설 원본이라 밖으로 못 내보내고, 확인 끝난 변형·비슷한 문제도 없어요. 변형 문제 만들기에서 만들면 들어가요.">빠진 문항 ${miss.join(', ')}번 · 변형 없음</small>` : ''; })()}</td>
      <td>${n ? `<button type="button" class="btn sm" data-copy="${NOTE_BASE}${n.token}">링크 복사</button> <small class="dim">${n.opened_at ? '열어 봄' : '안 열어 봄'}${checkText(n)}</small>` : '-'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">결과가 없어요.</td></tr>';
    $('#ncopyall').hidden = !studs.some(s => noteOf.has(s.id)); };
  // 이미 만든 학생은 같은 링크(토큰)를 그대로 써요: 다시 만들어도 먼저 보낸 링크가 끊기지 않게
  $('#ncopyall').onclick = async () => { const txt = studs.filter(s => noteOf.has(s.id)).map(s => `${s.name}\t${NOTE_BASE}${noteOf.get(s.id).token}`).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('이름과 링크를 모두 복사했어요. 엑셀·메모장에 붙여 넣을 수 있어요.'); } catch { dialog({ title: '링크', input: { label: '복사해 주세요', value: txt, area: true } }); } };
  nf.addEventListener('change', draw); draw();
  $('#all').onchange = e => $$('#nt input[data-c]:not(:disabled)').forEach(c => { c.checked = e.target.checked; });
  $('#nt').addEventListener('click', async e => { const b = e.target.closest('[data-copy]'); if (!b) return; try { await navigator.clipboard.writeText(b.dataset.copy); toast('링크를 복사했어요.'); } catch { dialog({ title: '링크', input: { label: '복사해 주세요', value: b.dataset.copy } }); } });
  nf.addEventListener('submit', async e => { e.preventDefault(); const o = opt(), nm = $('#nm');
    const sel = $$('#nt tr[data-s]').filter(tr => tr.querySelector('input[data-c]')?.checked).map(tr => studs.find(s => s.id === tr.dataset.s));
    const rows = sel.map(s => ({ student_id: s.id, round_id: roundId, title: t.title, items: pickFor(s, o) })).filter(r => r.items.length);
    if (!rows.length) { nm.className = 'msg bad'; return nm.textContent = '만들 오답노트가 없어요.'; }
    const old = rows.filter(r => noteOf.has(r.student_id)), fresh = rows.filter(r => !noteOf.has(r.student_id));
    if (old.length && !await dialog({ title: '오답노트 다시 만들기', text: `${old.length}명은 이미 오답노트가 있어요. 지금 고른 설정으로 문제를 바꿔요. 먼저 보낸 링크는 그대로 열리고 새 문제가 보여요. 학생이 체크한 기록은 지워져요.`, ok: '다시 만들기' })) return;
    nm.className = 'msg'; nm.textContent = '만드는 중…';
    // 있던 노트는 같은 줄을 고쳐요(링크 토큰 유지). 지우고 다시 넣지 않아서 중간에 실패해도 노트가 사라지지 않아요 (DB 057)
    const SEL = 'student_id, token, created_at, opened_at, checks, items', got = [];
    for (const r of old) { const u = await sb.from('bank_notes').update({ title: r.title, items: r.items, checks: {} }).eq('round_id', roundId).eq('student_id', r.student_id).select(SEL);
      if (u.error) { nm.className = 'msg bad'; return nm.textContent = u.error.message; } got.push(...(u.data || [])); }
    const ins = fresh.length ? await sb.from('bank_notes').insert(fresh).select(SEL) : { data: [] };
    if (ins.error) { nm.className = 'msg bad'; return nm.textContent = ins.error.message; }
    ins.data.push(...got);
    ins.data.forEach(n => noteOf.set(n.student_id, n)); draw();
    nm.className = 'msg good'; nm.textContent = `${ins.data.length}명 오답노트 링크를 만들었어요. 운영실 공지사항 발송 → 시험 결과 안내에 자동으로 들어가요.`; });
};

/* ---------- 교재 작업용 꺼내기 ---------- */
VIEWS.book = async main => {
  const ok = live();
  const L = await loadMeta(true); if (!ok()) return;
  main.innerHTML = `<div class="wrap">${head('문제 쓰기', '교재 작업용 꺼내기', '코드 범위(예: CH-P-26-0001 ~ 0020)나 담은 문제를 한글 파일 + AI에게 줄 글로 꺼내요. AI에게 "이 문제들을 이 교재 n쪽에 넣어 줘"처럼 같이 주면 돼요.')}
    <form class="card" id="bf" novalidate><div class="grid g2" style="gap:10px"><label class="f">처음 코드<input name="a" placeholder="CH-P-26-0001" class="code"></label><label class="f">끝 코드<input name="b" placeholder="CH-P-26-0020" class="code"></label></div>
      <label class="f" style="margin-top:10px">또는 코드 목록 <small class="faint">쉼표·줄바꿈</small><textarea name="list" rows="3" class="code"></textarea></label>
      <div class="bar" style="margin-top:10px"><button type="button" class="btn" data-a="cart">시험지에 담은 문제 ${PAPER.items.length}개 쓰기</button><span class="sp"></span><button class="btn solid">꺼내기</button></div><p class="msg" id="bm"></p></form><div id="bo"></div></div>`;
  const bf = $('#bf'); let useCart = false;
  bf.addEventListener('click', e => { if (e.target.closest('[data-a=cart]')) { useCart = true; bf.requestSubmit(); } });
  bf.addEventListener('submit', async e => { e.preventDefault(); const bm = $('#bm');
    let ids;
    if (useCart) { ids = [...PAPER.items]; useCart = false; }
    else { const list = bf.list.value.split(/[\s,]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
      if (list.length) ids = list.map(c => L.find(q => q.code === c)?.id).filter(Boolean);
      else { const a = bf.a.value.trim().toUpperCase(), b0 = bf.b.value.trim().toUpperCase(); if (!a) { bm.className = 'msg bad'; return bm.textContent = '코드를 넣어 주세요.'; }
        const b = /^\d+$/.test(b0) ? a.replace(/\d+$/, b0.padStart(4, '0')) : (b0 || a);
        const pre = a.replace(/-\d+(-V\d+)?$/, '');
        ids = L.filter(q => q.code && q.code.startsWith(pre + '-') && q.code >= a && q.code <= b + '~').sort((x, y) => x.code.localeCompare(y.code)).map(q => q.id); } }
    if (!ids.length) { bm.className = 'msg bad'; return bm.textContent = '맞는 문제가 없어요.'; }
    const r = await sb.from('bank_questions').select('*').in('id', ids); const byId = new Map((r.data || []).map(q => [q.id, q])); const qs = ids.map(id => byId.get(id)).filter(Boolean);
    const md = qs.map((q, i) => `## ${i + 1}. [${q.code}] ${CAT[q.category]} · ${q.subject || ''} · ${(q.units || []).join(', ')}${q.difficulty ? ` · 난이도 ${q.difficulty}` : ''}\n${q.typed ? q.typed.stem + (q.typed.choices?.length ? '\n' + q.typed.choices.map((c, k) => `${CIRC[k]} ${c}`).join('\n') : '') : '(타이핑 없음: 한글 파일의 그림 참고)'}\n정답: ${q.answer || ''}${q.typed?.explain ? `\n해설: ${q.typed.explain}` : ''}`).join('\n\n');
    const intro = `# 5CIENCE 문제은행 · 교재 작업용 ${qs.length}문제\n수식은 $ $ 안 한글(HWP) 수식 문법, [[그림N]]은 함께 준 한글 파일의 그림이에요. 사설 문제는 학원 안 교재에만 쓰고, 밖으로 나가는 교재엔 변형·자체 문제만 써 주세요.\n\n`;
    $('#bo').innerHTML = `<div class="card"><div class="bar"><b>${qs.length}문제</b>${qs.some(q => q.category === 'private') ? '<span class="tag private">사설 포함</span>' : ''}<span class="sp"></span><button class="btn" id="cp">AI에게 줄 글 복사</button><button class="btn" id="smd">글 파일(.md) 저장</button><button class="btn solid" id="shw">한글 파일 저장</button></div><textarea rows="16" style="width:100%;margin-top:10px" class="code" readonly>${esc(intro + md)}</textarea></div>`;
    $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(intro + md); toast('복사했어요.'); } catch { toast('복사하지 못했어요. 글 상자에서 직접 복사해 주세요.'); } };
    $('#smd').onclick = () => saveFile(`교재작업_${qs[0].code}_${qs.length}문제.md`, new TextEncoder().encode(intro + md));
    $('#shw').onclick = async () => saveFile(`교재작업_${qs[0].code}_${qs.length}문제.hwpx`, await buildHwpx(qs, { title: '교재 작업용', withAnswer: true, codes: true }));
    bm.className = 'msg'; bm.textContent = ''; });
};

/* ---------- 설정 ---------- */
/* 로그인 표시 */
function authBadge(id) {
  const a = AI_AUTH[id];
  if (typeof quotaOn === 'function' && quotaOn(id)) return `<span class="tag yellow">사용량 초과</span> <small class="dim">${esc(hm(AI_QUOTA[id].until))}쯤 풀려요 · 그동안 다른 AI가 이어받아요</small>`;
  if (!a || a.state === 'unknown') return '<span class="tag">로그인 확인 전</span>';
  if (a.state === 'in') return `<span class="tag ok">✓ 로그인됨</span>${a.detail ? ` <small class="dim">${esc(a.detail)}</small>` : ''}`;
  return '<span class="tag red">로그인 필요</span>';
}
// '로그인'을 누르고 터미널·브라우저에서 돌아오면(창이 다시 앞으로 오면) 그 AI 로그인을 다시 확인해요
let AUTH_WAIT = null, AUTH_TRY = 0;
window.addEventListener('focus', async () => {
  if (!AUTH_WAIT) return; const t = AUTH_WAIT; AUTH_WAIT = null;
  const a = await aiAuthCheck(t);
  if (a?.state === 'in') toast(`${AI_NAME[t]} 로그인됐어요.`); else if (++AUTH_TRY < 3) AUTH_WAIT = t;   // 아직이면 다음에 돌아올 때 다시(최대 3번)
  if (location.hash.startsWith('#settings')) route();
});
/* 모델 고르기: '기본'(각 프로그램이 정한 추천 모델) + 목록. Gemini(agy)는 프로그램이 주는 목록(agy models)을 읽어요. */
const MODEL_LIST = {
  claude: [['opus', 'Opus (가장 똑똑함)'], ['sonnet', 'Sonnet (빠르고 똑똑함)'], ['haiku', 'Haiku (가장 빠름)']],
  codex: [['gpt-6.2-astra', 'GPT-6.2 Astra'], ['gpt-6.2-sol', 'GPT-6.2 Sol'], ['gpt-6-astra', 'GPT-6 Astra'], ['gpt-6.1-sol', 'GPT-6.1 Sol'], ['gpt-6.1-terra', 'GPT-6.1 Terra'], ['gpt-6-luna', 'GPT-6 Luna']],
  gemini: [],
};
const MODELS_KEY = '5cience-bank-models';
const MODEL_CACHE = (() => { try { return JSON.parse(localStorage.getItem(MODELS_KEY)) || {}; } catch { return {}; } })();
async function loadModels(tool) {
  if (!DESK) return;
  try { const l = await invoke('ai_models', { tool }); if (l.length) { MODEL_CACHE[tool] = l; localStorage.setItem(MODELS_KEY, JSON.stringify(MODEL_CACHE)); } } catch {}
}
function modelSelect(id) {
  const cur = PREF.models[id] || '', list = (MODEL_CACHE[id]?.length ? MODEL_CACHE[id].map(m => [m, m]) : MODEL_LIST[id]) || [];
  const opts = [['', '기본 (추천)'], ...list]; if (cur && !opts.some(o => o[0] === cur)) opts.push([cur, cur]);
  return `<select data-model="${id}" aria-label="${AI_NAME[id]} 모델" style="width:200px">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}<option value="__custom">직접 입력…</option></select>`;
}
VIEWS.settings = async main => {
  const ok = live();
  await aiDetect(true);
  // Claude·ChatGPT는 빨리 확인돼서 열 때마다, Gemini(agy)는 로그인 안 된 상태로 확인하면 브라우저가 열릴 수 있어 '확인'·로그인 뒤에만 확인해요
  if (DESK) await Promise.all(['codex', 'claude'].filter(aiHas).map(aiAuthCheck));
  if (DESK && aiHas('gemini') && AI_AUTH.gemini?.state === 'in' && !MODEL_CACHE.gemini) await loadModels('gemini');   // 로그인된 때만(안 됐으면 브라우저가 열릴 수 있어요)
  let drive = null; if (DESK && ME.teacher) drive = await invoke('drive_status', { jwt: await jwt() }).catch(e => ({ error: e?.message || String(e) }));
  if (!ok()) return;
  const T = AI_TOOLS || [];
  main.innerHTML = `<div class="wrap">${head('설정', '설정', '이 PC의 AI 프로그램과 Drive 연결을 정해요. 로그인 정보는 이 PC에만 있고 서버·저장소에 올라가지 않아요.')}
    <div class="card"><h3>AI 프로그램 (이 PC에 설치·로그인된 것)</h3>
      ${DESK ? `<p class="cap dim">Node.js 같은 다른 프로그램은 필요 없어요. 없는 것은 '설치'를 누르고, 설치되면 '로그인'을 눌러 열린 창에서 각 계정으로 한 번 로그인해요(Gemini = 구글 계정, ChatGPT = ChatGPT 계정, Claude = Claude 유료 계정).</p>
      <table class="tbl"><tbody>${['gemini', 'codex', 'claude'].map(id => { const t = T.find(x => x.id === id); return `<tr><td><span class="dot ${t?.found ? 'on' : 'off'}"></span> <b>${AI_NAME[id]}</b></td><td class="dim">${t?.found ? esc(t.version || '설치됨') : '없음'}</td><td>${t?.found ? authBadge(id) : ''}</td><td><div class="bar">${t?.found ? `${AI_AUTH[id]?.state === 'in' ? '' : `<button class="btn sm${AI_AUTH[id]?.state === 'out' ? ' solid' : ''}" data-login="${id}">로그인</button>`}<button class="btn sm" data-auth="${id}">확인</button><button class="btn sm" data-inst="${id}">다시 설치</button>` : `<button class="btn sm solid" data-inst="${id}">설치</button>`}</div></td><td>${t?.found ? modelSelect(id) : ''}</td></tr>`; }).join('')}</tbody></table>
      <div class="grid g2" style="gap:10px;margin-top:12px"><label class="f">타이핑 담당<select id="typist">${['gemini', 'claude', 'codex'].map(id => `<option value="${id}"${PREF.typist === id ? ' selected' : ''}>${AI_NAME[id]}</option>`).join('')}</select></label>
        <div class="f"><span>검수 담당 (둘 다 지적 = 빨강)</span><div class="bar">${['codex', 'claude', 'gemini'].map(id => `<label class="chk"><input type="checkbox" data-rev="${id}"${PREF.reviewers.includes(id) ? ' checked' : ''}> ${AI_NAME[id]}</label>`).join('')}</div></div>
        <label class="f">그림 다시 그리기 담당<select id="drawer">${['gemini', 'claude', 'codex'].map(id => `<option value="${id}"${PREF.drawer === id ? ' selected' : ''}>${AI_NAME[id]}</option>`).join('')}</select></label>
        <label class="chk" style="align-self:end"><input type="checkbox" id="redraw"${PREF.redraw ? ' checked' : ''}> 타이핑할 때 그림도 자동으로 다시 그리기</label></div>
      <label class="chk" style="margin-top:12px"><input type="checkbox" id="lid"${PREF.lid !== false ? ' checked' : ''}> 타이핑하는 동안 노트북 덮개를 닫아도 계속하기</label>
      <p class="cap dim">타이핑 중에는 PC가 잠들지 않아요(화면은 꺼져도 돼요). 이 칸을 켜면 덮개를 닫아도 계속해요. 윈도는 전원을 연결했을 때만, 맥은 작업을 시작할 때 암호를 한 번 물어요. 다 끝나면 원래 설정으로 돌아가요. 가방 안처럼 막힌 곳에 넣으면 뜨거워질 수 있어요. 컴퓨터를 아예 끄거나 프로그램을 닫으면 멈추고, 다음에 켜면 남은 문제를 이어서 해요.</p>
      <p class="cap dim" style="margin-top:8px">그림은 AI가 보고 선·글자로 다시 그려요(로고·워터마크 빼고). 사진 같은 그림은 원본을 그대로 쓰고, 문제마다 원본과 다시 그린 그림 중 고를 수 있어요. API 키는 필요 없어요.</p>
      <div class="bar" style="margin-top:12px"><button class="btn" id="redetect">다시 찾기</button><button class="btn" id="test">시험 실행</button><span class="msg" id="tm"></span></div>` : '<p class="dim">설치형 프로그램에서만 쓸 수 있어요.</p>'}</div>
    ${ME.teacher ? `<div class="card"><h3>Google Drive (선생님 PC)</h3><p class="cap dim">확인 끝난 문제를 내 Drive에 올려요. 문제 한글 파일은 '5CIENCE 문제은행/한글/문제/구분/과목', 해설 한글 파일(<코드>_해설.hwpx)은 '…/한글/해설/구분/과목', 문제·해설 그림(JPG)은 '5CIENCE 문제은행/그림/구분/과목'에 나눠 둬요. 운영실 앱과 같은 연결이라 운영실에서 연결했다면 그대로 써요.</p>
      <div class="bar"><span><span class="dot ${drive?.connected ? 'on' : 'off'}"></span> ${drive?.connected ? `연결됨 ${esc(drive.email || '')}` : drive?.error ? esc(drive.error) : '연결 안 됨'}</span>${drive?.connected ? '<button class="btn" id="dsync">지금 올리기</button><button class="btn danger" id="ddis">연결 끊기</button>' : '<button class="btn solid" id="dcon">Drive 연결</button>'}</div></div>` : ''}
    <div class="card"><h3>AI에게 알려 준 규칙</h3><p class="cap dim">문제 확인 화면에서 '틀린 지적'을 누르면 여기에 규칙이 쌓여요. 모든 PC의 AI가 타이핑·검수할 때 이 규칙을 지켜요. 직접 적어 넣을 수도 있어요.</p>
      <div id="rules" class="cap dim">불러오는 중…</div>
      <div class="bar" style="margin-top:10px"><input id="rnew" placeholder="예: 공통 지문 묶음 번호가 없다고 지적하지 마" style="flex:1;min-width:200px"><select id="rscope"><option value="review">검수</option><option value="typing">타이핑</option><option value="all">둘 다</option></select><button class="btn" id="radd">추가</button></div></div>
    <div class="card"><h3>화면</h3><div class="seg" id="th">${[['auto', '시스템'], ['light', '밝게'], ['dark', '어둡게']].map(([k, v]) => `<button data-t="${k}" class="${PREF.theme === k ? 'on' : ''}">${v}</button>`).join('')}</div><p class="cap dim" style="margin-top:12px">문제은행 v${esc(BANK_VERSION)}</p></div></div>`;
  const W = main.firstElementChild;
  const SCN = { review: '검수', typing: '타이핑', all: '둘 다' };
  const drawRules = async () => { const box = $('#rules'); if (!box) return; const L = await aiRulesLoad(true);
    box.innerHTML = L.length ? L.map(r => `<div class="flag" style="display:flex;gap:8px;align-items:flex-start"><span style="flex:1">[${SCN[r.scope] || r.scope}] ${esc(r.rule)}<br><span class="faint">${esc(r.created_name || '')} · ${esc(String(r.created_at || '').slice(0, 10))}</span></span>${ME.role === 'admin' || r.created_by === ME.id ? `<button type="button" class="btn sm" data-rdel="${esc(r.id)}">지우기</button>` : ''}</div>`).join('') : '아직 없어요.'; };
  drawRules();
  $('#radd').onclick = async () => { const v = $('#rnew').value.trim(); if (v.length < 2) return toast('규칙을 적어 주세요'); const { error } = await sb.from('bank_ai_rules').insert({ rule: v.slice(0, 600), scope: $('#rscope').value }); if (error) return toast('저장 못 했어요: ' + error.message); $('#rnew').value = ''; toast('규칙을 남겼어요'); drawRules(); };
  $('#rules').onclick = async e => { const b = e.target.closest('[data-rdel]'); if (!b) return; if (!await dialog({ title: '규칙 지우기', text: '이 규칙을 지울까요? 다음부터 AI가 이 규칙을 따르지 않아요.', ok: '지우기' })) return; const { error } = await sb.from('bank_ai_rules').delete().eq('id', b.dataset.rdel); if (error) return toast('못 지웠어요: ' + error.message); drawRules(); };
  W.addEventListener('change', async e => { const m = e.target.dataset.model;
    if (m != null) { let v = e.target.value; if (v === '__custom') { v = await dialog({ title: `${AI_NAME[m]} 모델 이름`, text: '목록에 없는 모델 이름을 적어요. 비우면 기본 모델을 써요.', input: { label: '모델 이름', value: PREF.models[m] || '' }, ok: '저장' }); if (v == null) { route(); return; } }
      PREF.models[m] = String(v).trim(); savePref(); if (e.target.value === '__custom') route(); }
    if (e.target.dataset.rev) { PREF.reviewers = $$('[data-rev]').filter(c => c.checked).map(c => c.dataset.rev); savePref(); }
    if (e.target.id === 'typist') { PREF.typist = e.target.value; savePref(); } if (e.target.id === 'drawer') { PREF.drawer = e.target.value; savePref(); } if (e.target.id === 'redraw') { PREF.redraw = e.target.checked; savePref(); } if (e.target.id === 'lid') { PREF.lid = e.target.checked; savePref(); } });
  $('#th').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; PREF.theme = b.dataset.t; savePref(); applyTheme(); $$('#th button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#redetect')?.addEventListener('click', () => { aiLoginReset(); for (const k of Object.keys(AI_QUOTA)) delete AI_QUOTA[k]; localStorage.removeItem(QUOTA_KEY); route(); });
  $('#test')?.addEventListener('click', async () => { const tm = $('#tm'); tm.className = 'msg'; const out = [];
    aiLoginReset(); for (const k of Object.keys(AI_QUOTA)) delete AI_QUOTA[k]; localStorage.removeItem(QUOTA_KEY);
    for (const id of ['gemini', 'codex', 'claude'].filter(aiHas)) { tm.textContent = `${AI_NAME[id]} 시험 중…`; try { const s = await aiRun(id, '숫자 1+1의 답만 써 줘.', [], 180); out.push(`${AI_NAME[id]}: ${s.trim().slice(0, 30)}`); } catch (e) { out.push(`${AI_NAME[id]}: ${e.message || e}`); } }
    tm.textContent = out.join(' / ') || '찾은 AI 프로그램이 없어요.'; });
  W.addEventListener('click', async e => {
    const ib = e.target.closest('[data-inst]'), lb = e.target.closest('[data-login]');
    if (ib) { const id = ib.dataset.inst; $$('[data-inst],[data-login]').forEach(x => x.disabled = true); ib.textContent = '설치 중… (몇 분 걸려요)'; const tm = $('#tm'); tm.className = 'msg'; tm.textContent = `${AI_NAME[id]} 설치 중이에요. 창을 닫지 말아 주세요.`;
      try { await invoke('ai_install', { tool: id }); toast(`${AI_NAME[id]} 설치를 마쳤어요. 이제 '로그인'을 눌러 주세요.`, 5000); route(); }
      catch (err) { toast(String(err?.message || err), 8000); route(); } return; }
    const ab = e.target.closest('[data-auth]');
    if (ab) { ab.disabled = true; ab.textContent = '확인 중…'; const st = await aiAuthCheck(ab.dataset.auth); if (st?.state === 'in') await loadModels(ab.dataset.auth); route(); return; }
    if (lb) { aiLoginReset(lb.dataset.login); AUTH_WAIT = lb.dataset.login; AUTH_TRY = 0; try { await invoke('ai_login', { tool: lb.dataset.login }); toast('열린 창에서 로그인을 마친 뒤 창을 닫고 "시험 실행"을 눌러 보세요.', 6000); } catch (err) { toast(String(err?.message || err), 5000); } }
  });
  $('#dcon')?.addEventListener('click', async e => { e.target.disabled = true; e.target.textContent = '브라우저에서 로그인해 주세요…'; try { await invoke('drive_connect', { jwt: await jwt() }); route(); } catch (err) { toast(err?.message || String(err), 5000); e.target.disabled = false; e.target.textContent = 'Drive 연결'; } });
  $('#ddis')?.addEventListener('click', async () => { if (await dialog({ title: 'Drive 연결 끊기', text: '운영실 앱의 Drive 연결도 같이 끊겨요.', ok: '끊기', danger: true })) { await invoke('drive_disconnect', { jwt: await jwt() }).catch(() => {}); route(); } });
  $('#dsync')?.addEventListener('click', async e => { e.target.disabled = true; e.target.textContent = '올리는 중…'; await driveSyncQuiet(); e.target.disabled = false; e.target.textContent = '지금 올리기'; toast('올릴 파일을 모두 올렸어요.'); });
};
