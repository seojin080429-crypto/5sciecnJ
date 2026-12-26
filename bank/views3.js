// 화면 3: 시험지 만들기 — 단계별 (정서진 12-13)
// ① 문제 검색(직접 고르기 / 자동으로 고르기, 자동 계산은 pick.js): 출처 → 연도(몇 년도~몇 년도) → 정답 종류(객관식/주관식) → 제외 조건 → 조건에 맞는 문제가 카드로 보이고 골라 담기
// ② 편집: 담은 문제 순서·배점·중복 제거·정렬(유형순/출처 번호순/단원순/난이도순/랜덤)
// ③ 출제: 양식 고르기(미리보기) + 포함할 항목 → 한글 파일 만들기 + 서버에 문제지 저장(bank_papers, DB 065)
// 한 문제는 반드시 한 단에(render.js fitColumns), 선생님 양식·배점·자동 고르기는 그대로 써요.
'use strict';
const PF_DEF = { subject: '', units: [], cats: ['own', 'private', 'variant'], sources: [], y1: '', y2: '', kinds: ['mc', 'sa'], lv: [], q: '',
  ex: { nounit: false, noexp: false, noans: true, variant: false, passage: false, dup: true } };
/* 예전 문제지의 난이도 거르기(diffs, 1~5)는 1~9 숫자(lv)로 바꿔 읽어요 */
const pfLoad = f => { const { diffs, ...r } = f || {}; if (diffs?.length && !r.lv?.length) r.lv = [...new Set(diffs.flatMap(d => ({ 1: [1], 2: [2, 3], 3: [4, 5, 6], 4: [7, 8], 5: [9] })[d] || []))].map(String); return Object.assign({}, PF_DEF, r); };
PAPER.f = pfLoad(PAPER.f); PAPER.f.ex = Object.assign({}, PF_DEF.ex, PAPER.f.ex || {});
PAPER.step = PAPER.step || 1;
PAPER.inc = Object.assign({ quick: true, explain: false, src: false, codes: false, pts: false, diff: false, date: false, reg: true }, PAPER.inc || {});
let PW_ALL = null;          // 확인 끝난 문제 목록(검색용, 가벼운 칸만)
const PW_FULL = new Map();  // 화면에 보이는 문제의 전체 칸(타이핑·그림) 캐시
const PW_PER = 24;
let PW_PAGE = 0;

async function pwLoadAll(force) {
  if (PW_ALL && !force) return PW_ALL;
  PW_ALL = await fetchAll(() => sb.from('bank_questions').select(Q_COLS + ', body_text, memo, explain:typed->>explain').eq('status', 'done').order('created_at', { ascending: false }));
  return PW_ALL;
}
async function pwFull(ids) {
  const need = ids.filter(id => !PW_FULL.has(id));
  for (let i = 0; i < need.length; i += 20) { const r = await sb.from('bank_questions').select('*').in('id', need.slice(i, i + 20)); (r.data || []).forEach(q => PW_FULL.set(q.id, q)); }
  return ids.map(id => PW_FULL.get(id)).filter(Boolean);
}
const pwKind = q => q.kind || 'mc';
const pwPassage = q => String(q.body_text || '').replace(/\s+/g, '').length > 380;   // 지문형: 글이 긴 문제(공통 지문·자료 글)
/* free: 다른 문제로 바꿀 때, 과목·단원·시험지·연도·글자 조건을 안 봐요. noDiff: 자동으로 고를 때, 왼쪽 난이도 칸을 안 봐요 */
function pwFilter(L, { noDiff = false, free = false } = {}) {
  const f = free ? { ...PF_DEF, cats: PAPER.f.cats, kinds: PAPER.f.kinds, ex: PAPER.f.ex } : PAPER.f, words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return L.filter(q => f.cats.includes(q.category)
    && (!f.subject || q.subject === f.subject)
    && (!f.units.length || (q.units || []).some(u => f.units.includes(u)))
    && (!f.sources.length || f.sources.includes(q.source || ''))
    && (!f.y1 || (q.year && q.year >= +f.y1)) && (!f.y2 || (q.year && q.year <= +f.y2))
    && f.kinds.includes(pwKind(q) === 'mc' ? 'mc' : 'sa')
    && (noDiff || !f.lv.length || f.lv.includes(String(q.level || '')))
    && !(f.ex.nounit && !(q.units || []).length)
    && !(f.ex.noexp && !String(q.explain || '').trim())
    && !(f.ex.noans && !String(q.answer || '').trim())
    && !(f.ex.variant && q.category === 'variant')
    && !(f.ex.passage && pwPassage(q))
    && !(f.ex.dup && q.dup?.length && !q.dup_ok)
    && words.every(w => [q.code, q.body_text, q.feature, q.source, q.school, q.memo, ...(q.units || [])].join(' ').toLowerCase().includes(w)));
}
const pwSrcText = q => [q.year, q.school, q.source, q.book_page ? q.book_page + '쪽' : '', q.source_q ? q.source_q + '번' : ''].filter(Boolean).join(' ');
function pwCard(q, i, { sel, edit, auto } = {}) {
  const full = PW_FULL.get(q.id), t = full?.typed, kind = pwKind(q) === 'mc' ? '객관식' : '서술형';
  const body = t ? typedHtml(t) : full?.img ? `<img class="orig" src="${full.img}" alt="${esc(q.code)}" loading="lazy">` : `<p>${esc((q.body_text || '').slice(0, 220))}</p>`;
  const badges = `${String(q.answer || '').trim() ? '<span class="tag ok">정답</span>' : '<span class="tag">정답 없음</span>'}${String(q.explain ?? full?.typed?.explain ?? '').trim() ? '<span class="tag ok">해설</span>' : ''}<span class="tag">${q.level ? `난이도 ${esc(DIFF[q.level])}` : '난이도 없음'}</span>${dupTag(q)}`;
  return `<div class="qc pwc${sel ? ' on' : ''}" data-id="${q.id}">
    <div class="top"><label class="chk"><input type="checkbox" data-pick${sel ? ' checked' : ''} aria-label="${esc(q.code)} 고르기"></label><b>${String(i + 1).padStart(2, '0')} ${kind}</b><span class="qcode">${esc(q.code)}</span>${catTag(q.category)}<span class="sp"></span>
      ${edit ? `<label class="chk" title="배점">배점 <input type="number" data-pts min="0" max="100" step="0.1" value="${PAPER.points?.[q.id] ?? ''}" placeholder="자동" style="width:64px"></label><button type="button" class="btn sm" data-mv="-1" title="앞으로">↑</button><button type="button" class="btn sm" data-mv="1" title="뒤로">↓</button>` : ''}${edit || auto ? `<button type="button" class="btn sm" data-mv="sw" title="난이도가 같은 다른 문제로 바꿔요">다른 문제로</button><button type="button" class="btn sm danger" data-mv="x">빼기</button>` : ''}</div>
    <div class="body">${body}</div>
    <div class="bar" style="gap:6px">${badges}</div>
    <div class="meta" style="flex-direction:column;gap:2px"><span><b>출처</b> ${esc(pwSrcText(q) || '없음')}</span><span><b>단원</b> ${esc([q.subject, unitsText(q)].filter(Boolean).join(' > ') || '없음')}</span>${q.feature ? `<span><b>태그</b> ${esc(q.feature)}</span>` : ''}</div></div>`;
}
function pwStepper(n) {
  const S = [[1, '문제 검색'], [2, '편집'], [3, '출제']];
  return `<div class="bar pwstep" style="justify-content:center;gap:0;margin:4px 0 16px">${S.map(([k, v], i) => `${i ? `<span class="pwline${k <= n ? ' on' : ''}"></span>` : ''}<button type="button" class="pwdot${k === n ? ' cur' : k < n ? ' on' : ''}" data-step="${k}">${k}. ${v}</button>`).join('')}</div>`;
}

VIEWS.paper = async (main, [stepArg]) => {
  const ok = live();
  if (stepArg && /^[123]$/.test(stepArg)) PAPER.step = +stepArg;
  const step = PAPER.step;
  const top = (lead) => `<div class="wrap wide">${head('문제 쓰기', '시험지 만들기', lead)}${pwStepper(step)}`;
  const go = n => { PAPER.step = n; paperSave(); location.hash = '#paper/' + n; };
  // 위쪽 단계 표시를 누르면: 앞 단계는 바로 돌아가고, 다음 단계는 아래 '다음' 버튼과 같은 확인을 거쳐 넘어가요 (정서진 12-15)
  if (!main._pwStepClick) {
    main._pwStepClick = true;
    main.addEventListener('click', e => {
      const b = e.target.closest('.pwstep [data-step]'); if (!b) return;
      const k = +b.dataset.step, cur = PAPER.step;
      if (k === cur) return;
      if (k < cur) { PAPER.step = k; paperSave(); location.hash = '#paper/' + k; return; }
      const nx = main.querySelector('#next');
      if (nx) nx.click(); else toast('아래 버튼으로 다음 단계로 가 주세요.');
    });
  }
  if (step === 1) return pwStep1(main, ok, top, go);
  if (step === 2) return pwStep2(main, ok, top, go);
  return pwStep3(main, ok, top, go);
};

/* ---------- ① 문제 검색 ---------- */
async function pwStep1(main, ok, top, go) {
  const [L, papers] = await Promise.all([pwLoadAll(true), sb.from('bank_papers').select('id, title, created_name, updated_at, items').order('updated_at', { ascending: false }).limit(50)]);
  if (!ok()) return;
  { const have = new Set(L.map(q => q.id)), n0 = PAPER.items.length; PAPER.items = PAPER.items.filter(id => have.has(id)); if (PAPER.items.length !== n0) paperSave(); }
  const f = PAPER.f, auto = PAPER.mode === 'auto';
  const years = [...new Set(L.map(q => q.year).filter(Boolean))].sort((a, b) => a - b);
  const srcCount = new Map(); L.forEach(q => { if (q.subject === f.subject || !f.subject) srcCount.set(q.source || '', (srcCount.get(q.source || '') || 0) + 1); });
  const srcs = [...srcCount].sort((a, b) => b[1] - a[1]);
  const EX = [['nounit', '교과외 문제', '단원이 없는 문제'], ['noexp', '해설 없는 문제'], ['noans', '정답 없는 문제'], ['variant', '새끼 문제', '사설 변형 문제(원본에서 만든 변형)'], ['passage', '지문형 문제', '글이 긴 문제(공통 지문·자료 글)'], ['dup', '중복 의심 문제']];
  main.innerHTML = `${top('출처·연도·정답 종류·제외 조건으로 문제를 찾아요. 하나씩 직접 고르거나, 하·중·상 문제 수만 정해서 자동으로 고를 수 있어요.')}
    <div class="pwgrid">
      <form class="card pwside" id="pf" novalidate>
        <h3>문제지 만들기</h3>
        <label class="f">내 문제지<select name="paper"><option value="">새 문제지</option>${(papers.data || []).map(p => `<option value="${p.id}"${PAPER.paperId === p.id ? ' selected' : ''}>${esc(p.title)} · ${(p.items || []).length}문제 · ${esc(p.created_name || '')} ${fmtDate(p.updated_at)}</option>`).join('')}</select></label>
        <label class="f">몇 문제짜리 시험지<span class="bar" style="gap:6px;flex-wrap:nowrap"><input type="number" name="goal" min="1" max="300" value="${+f.goal || ''}" placeholder="정하지 않음" style="width:110px"><span style="white-space:nowrap">문제</span><span class="sp"></span>${[20, 25, 30].map(n => `<button type="button" class="btn sm" data-goal="${n}">${n}</button>`).join('')}</span></label>
        <h4>출처</h4>
        <div class="bar">${Object.entries(CAT).map(([k, v]) => `<label class="chk"><input type="checkbox" name="cat" value="${k}"${f.cats.includes(k) ? ' checked' : ''}> ${esc(v)}</label>`).join('')}</div>
        <label class="f">과목<select name="subject">${subjOptions(f.subject, '모든 과목')}</select></label>
        <details${f.units.length ? ' open' : ''}><summary class="cap">단원 고르기 ${f.units.length ? `(${f.units.length})` : '(모두)'}</summary><div class="pwlist">${f.subject ? unitsOf(f.subject).map(u => `<label class="chk"><input type="checkbox" name="unit" value="${esc(u.name)}"${f.units.includes(u.name) ? ' checked' : ''}> ${esc(unitLabel(f.subject, u.name))}</label>`).join('') : '<p class="dim cap">과목을 고르면 단원이 나와요.</p>'}</div></details>
        <details${f.sources.length ? ' open' : ''}><summary class="cap">시험지·문제집 고르기 ${f.sources.length ? `(${f.sources.length})` : '(문제은행 전체)'}</summary><div class="pwlist">${srcs.map(([s, n]) => `<label class="chk"><input type="checkbox" name="src" value="${esc(s)}"${f.sources.includes(s) ? ' checked' : ''}> ${esc(s || '출처 없음')} <small class="faint">${n}</small></label>`).join('') || '<p class="dim cap">문제가 없어요.</p>'}</div></details>
        <h4>출제 연도</h4>
        <div class="bar"><select name="y1"><option value="">처음부터</option>${years.map(y => `<option${String(y) === String(f.y1) ? ' selected' : ''}>${y}</option>`).join('')}</select><span>~</span><select name="y2"><option value="">지금까지</option>${years.map(y => `<option${String(y) === String(f.y2) ? ' selected' : ''}>${y}</option>`).join('')}</select></div>
        <h4>정답 종류</h4>
        <div class="bar"><label class="chk"><input type="checkbox" name="kind" value="mc"${f.kinds.includes('mc') ? ' checked' : ''}> 객관식</label><label class="chk"><input type="checkbox" name="kind" value="sa"${f.kinds.includes('sa') ? ' checked' : ''}> 주관식(서술형)</label></div>
        <div${auto ? ' hidden' : ''}><h4>난이도</h4>
        <div class="bar">${LEVELS.map(d => `<label class="chk"><input type="checkbox" name="diff" value="${d}"${f.lv.includes(String(d)) ? ' checked' : ''}> ${DIFF[d]}</label>`).join('')}</div></div>
        <h4>제외 조건</h4>
        <div class="grid g2" style="gap:4px 10px">${EX.map(([k, v, tip]) => `<label class="chk"${tip ? ` title="${esc(tip)}"` : ''}><input type="checkbox" name="ex" value="${k}"${f.ex[k] ? ' checked' : ''}> ${esc(v)}</label>`).join('')}</div>
        <label class="f" style="margin-top:10px">글자로 찾기<input type="search" name="q" value="${esc(f.q)}" placeholder="코드, 본문 글자, 태그"></label>
      </form>
      <div>
        <div class="seg pwmode" role="group" aria-label="문제 고르는 방법">${[['hand', '직접 고르기'], ['auto', '자동으로 고르기']].map(([k, v]) => `<button type="button" data-mode="${k}" class="${(k === 'auto') === auto ? 'on' : ''}" aria-pressed="${(k === 'auto') === auto}">${v}</button>`).join('')}</div>
        ${auto ? '<form class="card pwauto" id="auto" novalidate></form>' : ''}
        <div class="bar" style="margin-bottom:10px"><b id="cnt"></b><span class="sp"></span><button type="button" class="btn sm" id="selpage"${auto ? ' hidden' : ''}>이 쪽 모두 고르기</button><button type="button" class="btn sm" id="selall"${auto ? ' hidden' : ''}>찾은 문제 모두 고르기</button><button type="button" class="btn sm" id="selnone">고른 문제 모두 빼기</button></div>
        <div class="qlist" id="ql"></div><div class="bar" style="justify-content:center;margin-top:16px" id="pager"></div>
        <div class="card pwnext"><span>고른 문제 <b id="pc">${PAPER.items.length}</b><span id="pcg"></span>개 <span class="cap" id="pcgm"></span> <span class="cap dim" id="pcx"></span></span><button type="button" class="btn sm" id="pckeep" hidden>지금 검색 결과에 없는 문제 빼기</button><span class="sp"></span><button type="button" class="btn solid" id="next">편집으로 →</button></div>
      </div></div></div>`;
  const pf = $('#pf');
  const sync = () => { PAPER.f.cats = $$('#pf [name=cat]').filter(c => c.checked).map(c => c.value); PAPER.f.units = $$('#pf [name=unit]').filter(c => c.checked).map(c => c.value);
    PAPER.f.sources = $$('#pf [name=src]').filter(c => c.checked).map(c => c.value); PAPER.f.kinds = $$('#pf [name=kind]').filter(c => c.checked).map(c => c.value);
    PAPER.f.lv = $$('#pf [name=diff]').filter(c => c.checked).map(c => c.value); PAPER.f.y1 = pf.y1.value; PAPER.f.y2 = pf.y2.value; PAPER.f.q = pf.q.value;
    $$('#pf [name=ex]').forEach(c => { PAPER.f.ex[c.value] = c.checked; }); paperSave(); };
  pf.addEventListener('change', async e => {
    if (e.target.name === 'paper') return pwOpenPaper(e.target.value);
    if (e.target.name === 'goal') return setGoal(e.target.value);
    if (e.target.name === 'subject') { PAPER.f.subject = e.target.value; PAPER.f.units = []; PAPER.f.sources = []; paperSave(); return route(); }
    sync(); PW_PAGE = 0; draw(); });
  pf.addEventListener('input', e => { if (e.target.name === 'q') { clearTimeout(pf._t); pf._t = setTimeout(() => { sync(); PW_PAGE = 0; draw(); }, 250); } });
  pf.addEventListener('submit', e => e.preventDefault());
  let R = [];
  const setGoal = v => { v = Math.max(0, Math.min(300, parseInt(v, 10) || 0)); PAPER.f.goal = v || ''; pf.goal.value = v || ''; paperSave(); pcShow(); A?.show(); };
  pf.addEventListener('click', e => { const b = e.target.closest('[data-goal]'); if (b) setGoal(b.dataset.goal); });
  const byId = new Map(L.map(q => [q.id, q])), picked = () => PAPER.items.map(id => byId.get(id)).filter(Boolean);
  let A = null;   // 자동으로 고르기 칸
  const pcShow = () => { const inR = new Set(R.map(q => q.id)), a = PAPER.items.filter(id => inR.has(id)).length, b = PAPER.items.length - a;
    $('#pc').textContent = PAPER.items.length;
    const g = +PAPER.f.goal || 0, n = PAPER.items.length; $('#pcg').textContent = g ? ` / 목표 ${g}` : '';
    const gm = $('#pcgm'); gm.textContent = !g ? '' : n < g ? `${g - n}개 더 고르면 돼요` : n > g ? `${n - g}개 많아요` : '딱 맞아요 ✓'; gm.style.color = !g ? '' : n > g ? 'var(--qb-color-red)' : n === g ? 'var(--qb-color-accent-green)' : '';
    $('#pcx').textContent = b ? `(지금 검색 결과에서 ${a}개 + 전에 다른 조건으로 고른 ${b}개)` : '';
    $('#pckeep').hidden = !b; };
  async function draw() {
    if (!ok()) return;
    R = pwFilter(L, { noDiff: auto }); const show = auto ? picked() : R, pages = Math.ceil(show.length / PW_PER);   // 자동일 때 아래 목록 = 고른 문제 PW_PAGE = Math.min(PW_PAGE, Math.max(0, pages - 1));
    const cur = show.slice(PW_PAGE * PW_PER, PW_PAGE * PW_PER + PW_PER);
    $('#cnt').textContent = auto ? `고른 문제 ${show.length}개${show.length ? ` (${lvText(show)})` : ''}` : `검색 결과 ${R.length}문제`; A?.show();
    await pwFull(cur.map(q => q.id)); if (!ok()) return;
    $('#ql').innerHTML = cur.map((q, i) => pwCard(q, PW_PAGE * PW_PER + i, { sel: inPaper(q.id), auto })).join('') || `<p class="empty">${auto ? '아직 고른 문제가 없어요. 위에 문제 수를 적고 버튼을 눌러 주세요.' : '조건에 맞는 문제가 없어요. 조건을 넓혀 보세요.'}</p>`;
    $('#pager').innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button type="button" class="btn sm${i === PW_PAGE ? ' solid' : ''}" data-pg="${i}">${i + 1}</button>`).join('') : '';
    pcShow();
  }
  $('#ql').addEventListener('change', e => { const c = e.target.closest('[data-pick]'); if (!c) return; const id = c.closest('[data-id]').dataset.id;
    if (c.checked && !inPaper(id)) PAPER.items.push(id); if (!c.checked && inPaper(id)) PAPER.items.splice(PAPER.items.indexOf(id), 1);
    c.closest('.qc').classList.toggle('on', c.checked); paperSave(); if (auto) draw(); else pcShow(); });
  $('#ql').addEventListener('click', async e => { const b = e.target.closest('[data-mv]'); if (!b) return; const id = b.closest('[data-id]').dataset.id;
    if (b.dataset.mv === 'sw') { b.disabled = true; await pwSwap(id, L); } else { const i = PAPER.items.indexOf(id); if (i >= 0) PAPER.items.splice(i, 1); paperSave(); }
    draw(); });
  $$('.pwmode [data-mode]').forEach(b => { b.onclick = () => { if ((b.dataset.mode === 'auto') === auto) return; PAPER.mode = b.dataset.mode; PW_PAGE = 0; paperSave(); route(); }; });
  $('#pckeep').onclick = async () => { const inR = new Set(R.map(q => q.id)), out = PAPER.items.filter(id => !inR.has(id)); if (!out.length) return;
    if (!await dialog({ title: '다른 조건에서 고른 문제 빼기', text: `지금 검색 결과에 없는 ${out.length}문제를 고른 목록에서 뺄까요?`, ok: '빼기', danger: true })) return;
    PAPER.items = PAPER.items.filter(id => inR.has(id)); out.forEach(id => { if (PAPER.points) delete PAPER.points[id]; }); paperSave(); pcShow(); toast(`${out.length}문제를 뺐어요.`); };
  $('#pager').onclick = e => { const b = e.target.closest('[data-pg]'); if (!b) return; PW_PAGE = +b.dataset.pg; draw(); main.scrollTop = 0; };
  $('#selpage').onclick = () => { R.slice(PW_PAGE * PW_PER, PW_PAGE * PW_PER + PW_PER).forEach(q => { if (!inPaper(q.id)) PAPER.items.push(q.id); }); paperSave(); draw(); };
  $('#selall').onclick = async () => { if (R.length > 100 && !await dialog({ title: '모두 고르기', text: `찾은 ${R.length}문제를 모두 고를까요?`, ok: '모두 고르기' })) return; R.forEach(q => { if (!inPaper(q.id)) PAPER.items.push(q.id); }); paperSave(); draw(); };
  $('#selnone').onclick = async () => { if (PAPER.items.length && !await dialog({ title: '고른 문제 빼기', text: `고른 ${PAPER.items.length}문제를 모두 뺄까요?`, ok: '빼기', danger: true })) return; PAPER.items = []; PAPER.points = {}; paperSave(); draw(); };
  $('#next').onclick = async () => { if (!PAPER.items.length) return toast('문제를 먼저 골라 주세요.');
    const g = +PAPER.f.goal || 0, n = PAPER.items.length;
    if (g && n !== g && !await dialog({ title: '목표 문항 수', text: `목표는 ${g}문제인데 ${n}문제를 골랐어요. ${n > g ? '편집에서 빼도 돼요. ' : ''}그대로 편집으로 갈까요?`, ok: '편집으로' })) return;
    go(2); };
  if (auto) A = pwAuto($('#auto'), () => R, picked, () => { PW_PAGE = 0; return draw(); }, ok);
  draw();
}

/* 자동으로 고르기 (정서진 12-24): 하·중·상마다 몇 문제인지 적으면 왼쪽 조건에 맞는 문제 안에서 골라 담아요. 단원별 문항 수는 원할 때만.
   직접 고른 문제는 그대로 둬요. 다시 고르기는 바로 전에 자동으로 고른 문제(PAPER.autoIds)만 바꿔요. 고르는 계산은 pick.js */
function pwAuto(box, getR, picked, redraw, ok) {
  const V = PAPER.auto = Object.assign({ e: '', m: '', h: '', any: '', u: {} }, PAPER.auto || {}), subj = PAPER.f.subject;
  const units = () => subj ? unitsOf(subj).map(u => u.name).filter(u => !PAPER.f.units.length || PAPER.f.units.includes(u)) : [];
  const batch = () => (PAPER.autoIds || []).filter(inPaper), num = v => Math.max(0, Math.min(200, parseInt(v, 10) || 0));
  let drafts = 0, said = null;
  box.innerHTML = `<h3>난이도별로 몇 문제씩 넣을까요?</h3><p class="cap dim" style="margin:0">왼쪽에서 정한 과목·단원·출처 안에서 골라요. 직접 고른 문제는 그대로 두고 더 담아요.</p>
    <div class="pwlv">${[...PICK_LV, ['any', '난이도 상관없이', '아무 난이도나']].map(([k, v, d]) => `<label class="lv"><b>${v}</b><small class="dim">${d}</small><span><input type="number" data-lv="${k}" min="0" max="200" value="${esc(V[k])}" placeholder="0" aria-label="${v} 문제 수"> 문제</span><small data-av="${k}"></small></label>`).join('')}</div>
    <details${units().some(u => +V.u[u] > 0) ? ' open' : ''}><summary class="cap">단원마다 몇 문제씩 넣을지도 정하기 <span class="faint">(안 정해도 돼요)</span></summary><div class="pwlist" id="aul"></div></details>
    <p class="cap dim" id="anote" hidden></p>
    <div class="bar"><button class="btn solid" id="ago"></button><button type="button" class="btn" id="amore" hidden></button><span class="cap" id="asum"></span></div><p class="msg cap" id="am" role="status"></p>`;
  const read = () => { const want = Object.fromEntries(['e', 'm', 'h', 'any'].map(k => [k, num(V[k])])), un = Object.fromEntries(units().map(u => [u, num(V.u[u])]).filter(([, n]) => n));
    const s = Object.values(un).reduce((t, n) => t + n, 0); let n = want.e + want.m + want.h + want.any; if (!n && s) n = want.any = s;   // 단원만 적으면 난이도 상관없이
    return { want, un, n, s }; };
  let uKey = null;
  const show = () => {
    const mine = new Set(batch()), P = getR().filter(q => !inPaper(q.id) || mine.has(q.id)), c = lvCount(P), { want, n, s } = read(), us = units(), g = +PAPER.f.goal || 0;
    for (const k of ['e', 'm', 'h', 'any']) { const have = k === 'any' ? P.length : c[k], el = box.querySelector(`[data-av="${k}"]`), low = num(V[k]) > have; el.textContent = low ? `${have}문제뿐이에요` : `${have}문제 있어요`; el.className = low ? 'bad' : 'dim'; }
    if (uKey !== us.join()) { uKey = us.join(); $('#aul').innerHTML = us.map(u => `<label class="chk"><span>${esc(unitLabel(subj, u))} <small class="faint" data-un="${esc(u)}"></small></span><input type="number" data-au="${esc(u)}" min="0" max="200" value="${esc(V.u[u] || '')}" placeholder="0"></label>`).join('') || '<p class="cap dim">왼쪽에서 과목을 고르면 단원이 나와요.</p>'; }
    box.querySelectorAll('[data-un]').forEach(x => { x.textContent = P.filter(q => (q.units || []).includes(x.dataset.un)).length; });
    const note = [c.none ? `난이도를 안 정한 문제 ${c.none}개는 하·중·상에 안 들어가요. '난이도 상관없이'로만 골라져요.` : '', drafts ? `아직 '확인 전'인 ${subj ? subj + ' ' : ''}문제 ${drafts}개는 시험지에 못 넣어요. '확인 끝'을 누르면 여기서 골라져요.` : ''].filter(Boolean);
    $('#anote').textContent = note.join('\n'); $('#anote').hidden = !note.length;
    const kept = PAPER.items.length - mine.size, over = s > n;
    $('#ago').textContent = mine.size ? `다시 고르기 (${n}문제)` : n ? `${n}문제 자동으로 고르기` : '자동으로 고르기'; $('#ago').disabled = !n || over;
    $('#amore').hidden = !mine.size; $('#amore').textContent = `${n}문제 더 담기`; $('#amore').disabled = !n || over;
    const sum = $('#asum'); sum.className = over ? 'cap bad' : 'cap dim';
    sum.textContent = over ? `단원마다 적은 수(${s})가 난이도에 적은 수(${n})보다 많아요. 맞춰 주세요.` : !n ? '' : [want.e || want.m || want.h ? `하 ${want.e} · 중 ${want.m} · 상 ${want.h}${want.any ? ` · 상관없이 ${want.any}` : ''}` : '', kept ? `직접 고른 ${kept}문제는 그대로 둬요` : '', g ? (kept + n === g ? `목표 ${g}문제에 딱 맞아요` : `목표 ${g}문제보다 ${Math.abs(g - kept - n)}개 ${kept + n < g ? '적어요' : '많아요'}`) : ''].filter(Boolean).join(' · ');
    if (said?.got && !mine.size) said = null;
    $('#am').className = `msg cap ${said?.bad ? 'bad' : 'good'}`; $('#am').textContent = said?.t || '';
  };
  const run = redo => {
    const { want, un, n, s } = read(); if (!n || s > n) return;
    const old = redo ? batch() : [], out = new Set(old), stay = picked().filter(q => !out.has(q.id)), keep = new Set(stay.map(q => q.id));
    const r = autoPick(getR().filter(q => !keep.has(q.id)), want, un, { have: stay, late: out });
    if (!r.picked.length) { said = { bad: true, t: '조건에 맞는 문제가 없어서 하나도 못 골랐어요. 왼쪽 조건을 넓히거나 다른 난이도를 적어 주세요.' }; return show(); }
    const ids = r.picked.map(q => q.id), now = new Set(ids);
    PAPER.items = [...stay.map(q => q.id), ...ids]; old.forEach(id => { if (!now.has(id) && PAPER.points) delete PAPER.points[id]; });
    PAPER.autoIds = redo ? ids : [...batch(), ...ids]; paperSave();
    const lack = [...Object.entries(r.short).map(([k, x]) => `${k === 'any' ? '난이도 상관없이' : lvName(k)} ${x}문제`), ...Object.entries(r.shortUnits).map(([u, x]) => `'${unitLabel(subj, u)}' 단원 ${x}문제`)];
    said = { got: true, bad: !!lack.length, t: `${ids.length}문제를 골랐어요(${lvText(r.picked)}).${lack.length ? ` 조건에 맞는 문제가 모자라서 ${lack.join(', ')}를 못 채웠어요.` : ''}${r.twins ? ` 거의 같은 문제 ${r.twins}개는 겹치지 않게 뺐어요.` : ''}` };
    return redraw();
  };
  box.addEventListener('input', e => { const d = e.target.dataset; if (d.lv) V[d.lv] = e.target.value; else if (d.au) V.u[d.au] = e.target.value; else return; said = null; paperSave(); show(); });
  box.addEventListener('submit', e => { e.preventDefault(); run(batch().length > 0); });
  $('#amore').onclick = () => run(false);
  { const c = sb.from('bank_questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'); (subj ? c.eq('subject', subj) : c).then(r => { if (r.error || !ok()) return; drafts = r.count || 0; show(); }); }
  return { show };
}

/* 다른 문제로: 난이도(하·중·상)·과목·객관식/서술형이 같은 문제 중에서 하나로 바꿔요. 같은 단원 먼저, 없으면 다른 단원. 배점은 그대로 */
const PW_PAST = new Set();   // 바꿔서 내보낸 문제: 계속 누르면 둘이 왔다 갔다 하지 않게
async function pwSwap(id, all) {
  const L = all || await pwLoadAll(), q = L.find(x => x.id === id), i = PAPER.items.indexOf(id); if (!q || i < 0) return null;
  const rest = L.filter(x => x.id !== id && inPaper(x.id)), near = x => (x.units || []).some(u => (q.units || []).includes(u));
  const strict = pwFilter(L, { noDiff: true }), base = strict.includes(q) ? strict : pwFilter(L, { free: true });
  const C = pickShuffle(base.filter(x => x.id !== id && !inPaper(x.id) && x.subject === q.subject && lvOf(x) === lvOf(q) && pwKind(x) === pwKind(q)));
  const find = P => P.find(x => !rest.some(k => pickTwin(x, k)) && !pickTwin(x, q)), fresh = C.filter(x => !PW_PAST.has(x.id));
  const to = find(fresh.filter(near)) || find(C.filter(near)) || find(fresh) || find(C), lv = lvName(lvOf(q));
  if (!to) { toast(lv ? `난이도가 '${lv}'인 문제가 더 없어요.` : '바꿀 만한 문제가 더 없어요.', 4000); return null; }
  PAPER.items[i] = to.id; PW_PAST.add(id);
  if (PAPER.points?.[id] != null) { PAPER.points[to.id] = PAPER.points[id]; delete PAPER.points[id]; }
  PAPER.autoIds = (PAPER.autoIds || []).map(x => x === id ? to.id : x); paperSave();
  toast(near(to) || !(q.units || []).length ? '다른 문제로 바꿨어요.' : '같은 단원에 남은 문제가 없어서 다른 단원 문제로 바꿨어요.', 3500);
  return to.id;
}

async function pwOpenPaper(id) {
  if (!id) { if (PAPER.items.length && !await dialog({ title: '새 문제지', text: '지금 고른 문제를 비우고 새로 시작할까요?', ok: '새로 시작' })) return route(); Object.assign(PAPER, { paperId: null, items: [], points: {}, title: '', autoIds: [] }); paperSave(); return route(); }
  const r = await sb.from('bank_papers').select('*').eq('id', id).single(); if (r.error) return toast(r.error.message, 5000);
  const p = r.data; Object.assign(PAPER, p.opts || {}, { paperId: p.id, title: p.title, items: p.items || [], points: p.points || {}, autoIds: [] });
  if (p.filters && Object.keys(p.filters).length) { PAPER.f = pfLoad(p.filters); PAPER.f.ex = Object.assign({}, PF_DEF.ex, p.filters.ex || {}); }
  paperSave(); toast(`'${p.title}' 문제지를 열었어요(${PAPER.items.length}문제).`); PAPER.step = 2; paperSave(); location.hash = '#paper/2';
}

/* ---------- ② 편집 ---------- */
async function pwStep2(main, ok, top, go) {
  const all = await pwFull(PAPER.items); if (!ok()) return;
  const byId = new Map(all.map(q => [q.id, q]));
  PAPER.items = PAPER.items.filter(id => byId.has(id)); paperSave();
  main.innerHTML = `${top('담은 문제의 순서·배점을 정해요. 중복 문제를 빼고, 원하는 기준으로 정렬할 수 있어요.')}
    <div class="card" style="padding:14px 16px"><div class="bar" style="gap:8px">
      <b id="pn"></b><span class="sp"></span>
      <button type="button" class="btn sm" id="ptsEven">배점 고르게(100점)</button><button type="button" class="btn sm" id="ptsKind">객관식·서술형 배점 따로</button><button type="button" class="btn sm" id="ptsClear">배점 지우기</button>
      <button type="button" class="btn sm" id="dedup">중복/유사 제거</button>
      <select id="ord"><option value="">정렬 기준 고르기</option><option value="kind">유형순(객관식 → 서술형)</option><option value="no">출처 번호순</option><option value="unit">단원순</option><option value="diff">난이도순(쉬운 문제부터)</option><option value="rand">랜덤</option></select>
      <button type="button" class="btn sm" id="back">← 문제 더 찾기</button><button type="button" class="btn solid" id="next">출제로 →</button></div></div>
    <div class="qlist" id="pl" style="margin-top:12px"></div></div>`;
  const items = () => PAPER.items.map(id => byId.get(id)).filter(Boolean);
  function draw() {
    const L = items(), priv = L.filter(q => q.category === 'private').length, mc = L.filter(q => pwKind(q) === 'mc').length;
    const set = L.filter(q => PAPER.points?.[q.id] != null && PAPER.points[q.id] !== ''), sum = set.reduce((t, q) => t + +PAPER.points[q.id], 0);
    const g = +PAPER.f.goal || 0;
    $('#pn').textContent = `${L.length}문제${g ? (L.length === g ? ` (목표 ${g} ✓)` : ` (목표 ${g}, ${L.length > g ? `${L.length - g}개 많음` : `${g - L.length}개 모자람`})`) : ''} (객관식 ${mc} · 서술형 ${L.length - mc})${L.length ? ` · 난이도 ${lvText(L)}` : ''}${priv ? ` · 사설 ${priv}문제(학원 안에서만)` : ''}${set.length ? ` · 배점 합 ${Math.round(sum * 10) / 10}점${set.length < L.length ? ` (${L.length - set.length}문제 자동)` : ''}` : ''}`;
    $('#pl').innerHTML = L.map((q, i) => pwCard(q, i, { sel: true, edit: true })).join('') || '<p class="empty">담은 문제가 없어요. <a href="#paper/1">문제 검색</a>에서 골라 주세요.</p>';
  }
  draw();
  $('#pl').addEventListener('change', e => { const id = e.target.closest('[data-id]')?.dataset.id; if (!id) return;
    if (e.target.matches('[data-pts]')) { PAPER.points = PAPER.points || {}; if (e.target.value === '') delete PAPER.points[id]; else PAPER.points[id] = Math.max(0, Math.round(+e.target.value * 10) / 10); paperSave(); draw(); }
    if (e.target.matches('[data-pick]') && !e.target.checked) { PAPER.items.splice(PAPER.items.indexOf(id), 1); paperSave(); draw(); } });
  $('#pl').addEventListener('click', async e => { const b = e.target.closest('[data-mv]'); if (!b) return; const id = b.closest('[data-id]').dataset.id, i = PAPER.items.indexOf(id);
    if (b.dataset.mv === 'sw') { b.disabled = true; const to = await pwSwap(id, PW_ALL); if (to) (await pwFull([to])).forEach(q => byId.set(q.id, q)); if (ok()) draw(); return; }
    if (b.dataset.mv === 'x') PAPER.items.splice(i, 1); else { const j = i + +b.dataset.mv; if (j < 0 || j >= PAPER.items.length) return; [PAPER.items[i], PAPER.items[j]] = [PAPER.items[j], PAPER.items[i]]; } paperSave(); draw(); });
  $('#ptsEven').onclick = () => { const L = items(); if (!L.length) return; const n = L.length, base = Math.floor(1000 / n) / 10; PAPER.points = {}; L.forEach((q, i) => { PAPER.points[q.id] = i < n - 1 ? base : Math.round((100 - base * (n - 1)) * 10) / 10; }); paperSave(); draw(); };
  $('#ptsKind').onclick = async () => { const f = await dialog({ title: '유형별 배점', ok: '적용', html: `<div class="grid g2" style="gap:10px;margin-top:10px"><label class="f">객관식 한 문제<input name="mc" type="number" min="0" step="0.1" value="3"></label><label class="f">서술형 한 문제<input name="sa" type="number" min="0" step="0.1" value="5"></label></div>` });
    if (!f) return; PAPER.points = {}; items().forEach(q => { PAPER.points[q.id] = +f.get(pwKind(q) === 'mc' ? 'mc' : 'sa') || 0; }); paperSave(); draw(); };
  $('#ptsClear').onclick = () => { PAPER.points = {}; paperSave(); draw(); };
  $('#dedup').onclick = () => {   // 서로 거의 같은 문제(중복 검사 결과)와 같은 원본의 변형이 겹치면 뒤의 것을 빼요
    const L = items(), keep = [], gone = [];
    for (const q of L) { const rows = keep.map(k => k); const me = dupRow(q);
      const hit = rows.find(k => (q.dup || []).some(d => d.id === k.id) || (k.dup || []).some(d => d.id === q.id) || (dupSim(me, dupRow(k)) >= DUP_MIN && !dupRelated(me, dupRow(k))) || (q.origin_id && (q.origin_id === k.id || q.origin_id === k.origin_id)) || (k.origin_id && k.origin_id === q.id));
      if (hit) gone.push(q.code + '(' + hit.code + '와 비슷)'); else keep.push(q); }
    if (!gone.length) return toast('겹치는 문제가 없어요.');
    PAPER.items = keep.map(q => q.id); paperSave(); draw(); alertBox('중복/유사 제거', `${gone.length}문제를 뺐어요: ${gone.join(', ')}`); };
  $('#ord').onchange = e => { const v = e.target.value; if (!v) return; const L = items(); const S = PAPER.f.subject || L[0]?.subject;
    const uo = unitsOf(S).map(u => u.name), ui = q => Math.min(...(q.units || []).map(u => uo.indexOf(u)).filter(i => i >= 0), 999), num = q => parseInt(q.source_q, 10) || 9999;
    if (v === 'kind') L.sort((a, b) => (pwKind(a) === 'mc' ? 0 : 1) - (pwKind(b) === 'mc' ? 0 : 1));
    if (v === 'no') L.sort((a, b) => String(a.source || '').localeCompare(String(b.source || '')) || num(a) - num(b));
    if (v === 'unit') L.sort((a, b) => ui(a) - ui(b) || (a.level || 5) - (b.level || 5));
    if (v === 'diff') L.sort((a, b) => (a.level || 5) - (b.level || 5) || ui(a) - ui(b));
    if (v === 'rand') for (let i = L.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [L[i], L[j]] = [L[j], L[i]]; }
    PAPER.items = L.map(q => q.id); paperSave(); draw(); e.target.value = ''; toast('정렬했어요.'); };
  $('#back').onclick = () => go(1);
  $('#next').onclick = () => { if (!PAPER.items.length) return toast('담은 문제가 없어요.'); go(3); };
}

/* ---------- ③ 출제: 양식·포함 항목·미리보기 → 한글 파일 + 서버 저장 ---------- */
/* 저장한 문제지(opts) → 한글 파일 만들기 옵션 (출제 화면·선생님 PC Drive 올리기가 같이 써요) */
function pwOptsOf(title, o, points) { const inc = o.inc || {};
  return { title: title || '시험지', cols: o.cols || 2, startNo: o.startNo || 1, form: o.form || 'miro', sub: o.sub || title, period: o.period || 4, area: o.area || '과학탐구 영역', subj: o.subj || '', copyright: o.copyright || '',
    answerSheet: !!inc.explain, quick: !!inc.quick, codes: !!inc.codes, showSrc: !!inc.src, showDiff: !!inc.diff, showDate: !!inc.date, points: points || {}, showPts: !!inc.pts }; }
const PW_FORMS = [['miro', '선생님 시험지 A3', 'A3 2단 · 교시·영역 제목 · 성명/수험번호 · 유의 사항'], ['miro4', '선생님 시험지 A4', '같은 모양을 A4에'], ['plain', '간단 A4', '제목과 문제만(1단·2단)']];
async function pwStep3(main, ok, top, go) {
  const all = await pwFull(PAPER.items); if (!ok()) return;
  const byId = new Map(all.map(q => [q.id, q])), items = () => PAPER.items.map(id => byId.get(id)).filter(Boolean);
  const inc = PAPER.inc, INC = [['quick', '빠른 정답'], ['explain', '해설(정답·해설)'], ['src', '출처'], ['codes', '문제 코드'], ['pts', '배점'], ['diff', '난이도 표시'], ['date', '출제 날짜']];
  const thumb = k => k === 'plain' ? '<div class="pwthumb"><i class="t"></i><i></i><i></i><i class="s"></i><i></i></div>' : `<div class="pwthumb${k === 'miro' ? ' a3' : ''}"><i class="t"></i><i class="h"></i><div class="c2"><span><i class="n"></i><i></i><i></i></span><span><i></i><i></i><i class="s"></i></span></div></div>`;
  main.innerHTML = `${top('양식을 고르고 넣을 항목을 정하면 미리보기가 바뀌어요. 출제하면 한글 파일을 만들고 문제지를 서버에 저장해요.')}
    <div class="pwgrid r">
      <form class="card" id="pf" novalidate>
        <h3>양식</h3>
        <div class="pwforms">${PW_FORMS.map(([k, v, d]) => `<label class="pwform${PAPER.form === k ? ' on' : ''}"><input type="radio" name="form" value="${k}"${PAPER.form === k ? ' checked' : ''}>${thumb(k)}<b>${esc(v)}</b><small class="dim">${esc(d)}</small></label>`).join('')}</div>
        <div class="grid g2" style="gap:10px;margin-top:12px">
          <label class="f" style="grid-column:span 2">시험지 이름<input name="title" value="${esc(PAPER.title)}" placeholder="예: 화학 3월 단원평가"></label>
          <label class="f mi" style="grid-column:span 2">위 제목 <small class="faint">비우면 시험지 이름</small><input name="sub" value="${esc(PAPER.sub || '')}"></label>
          <label class="f mi">교시<input name="period" type="number" min="1" max="9" value="${PAPER.period || 4}"></label>
          <label class="f mi">과목 <small class="faint">괄호 안</small><input name="subj" value="${esc(PAPER.subj || '')}" placeholder="예: (내신 화학)"></label>
          <label class="f mi">영역 제목<input name="area" value="${esc(PAPER.area || '과학탐구 영역')}"></label>
          <label class="f">시작 번호<input name="startNo" type="number" min="1" value="${PAPER.startNo || 1}"></label>
          <label class="f mi" style="grid-column:span 2">쪽 아래 글<input name="copyright" value="${esc(PAPER.copyright || '')}"></label>
          <label class="f pl">단<select name="cols"><option value="2"${PAPER.cols === 2 ? ' selected' : ''}>2단</option><option value="1"${PAPER.cols === 1 ? ' selected' : ''}>1단</option></select></label>
        </div>
        <h3 style="margin-top:14px">포함할 항목</h3>
        <div class="grid g2" style="gap:6px 12px"><label class="chk"><input type="checkbox" checked disabled> 문제</label>${INC.map(([k, v]) => `<label class="chk"><input type="checkbox" name="inc" value="${k}"${inc[k] ? ' checked' : ''}> ${esc(v)}</label>`).join('')}</div>
        <label class="chk" style="margin-top:12px"><input type="checkbox" name="reg"${inc.reg ? ' checked' : ''}> 운영실 '시험지·정답'에도 등록(반별 성적·OMR·오답노트에 바로 써요)</label>
        <div class="bar" style="margin-top:14px"><button type="button" class="btn" id="back">← 편집</button><span class="sp"></span><button type="button" class="btn solid" id="make">출제하기 (${PAPER.items.length}문제)</button></div>
        <p class="msg" id="pm"></p>
      </form>
      <div class="card"><div class="bar"><h3 style="margin:0">미리보기</h3><span class="sp"></span><span class="cap dim" id="pvm"></span></div><div id="prev" style="margin-top:10px"></div></div>
    </div></div>`;
  const pf = $('#pf'), pm = $('#pm');
  const vis = () => { const m = PAPER.form !== 'plain'; pf.querySelectorAll('.mi').forEach(e => { e.hidden = !m; }); pf.querySelectorAll('.pl').forEach(e => { e.hidden = m; }); $$('.pwform').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); };
  const read = () => { PAPER.form = pf.form.value; PAPER.title = pf.title.value.trim(); PAPER.sub = pf.sub.value.trim(); PAPER.period = Math.max(1, +pf.period.value || 4); PAPER.subj = pf.subj.value.trim(); PAPER.area = pf.area.value.trim() || '과학탐구 영역';
    PAPER.startNo = Math.max(1, +pf.startNo.value || 1); PAPER.copyright = pf.copyright.value.trim(); PAPER.cols = +pf.cols.value;
    $$('#pf [name=inc]').forEach(c => { inc[c.value] = c.checked; }); inc.reg = pf.reg.checked; paperSave(); };
  const opts = () => pwOptsOf(PAPER.title, { ...PAPER, inc }, PAPER.points);
  let seq = 0;
  const preview = async () => { const my = ++seq; $('#pvm').textContent = '만드는 중…';
    try { const L = items(); const bytes = await buildHwpx(L.slice(0, 12), opts()); if (my !== seq || !ok()) return; await hwpxPreviewInto($('#prev'), bytes); $('#pvm').textContent = L.length > 12 ? `앞 12문제로 보여 줘요(전체 ${L.length}문제)` : ''; }
    catch (e) { if (my === seq) $('#pvm').textContent = '미리보기 실패: ' + (e.message || e); } };
  pf.addEventListener('change', () => { read(); vis(); clearTimeout(pf._t); pf._t = setTimeout(preview, 400); });
  pf.addEventListener('input', e => { if (e.target.matches('input[type=text], input:not([type])')) { read(); clearTimeout(pf._t); pf._t = setTimeout(preview, 900); } });
  pf.addEventListener('submit', e => e.preventDefault());
  vis(); preview();
  $('#back').onclick = () => go(2);
  $('#make').onclick = async () => { read(); const L = items(); if (!L.length) return toast('담은 문제가 없어요.');
    if (!PAPER.title) { const t = await dialog({ title: '시험지 이름', input: { label: '시험지 이름' }, ok: '다음' }); if (!t || !String(t).trim()) return; PAPER.title = String(t).trim(); pf.title.value = PAPER.title; paperSave(); }
    if (L.some(q => q.category === 'private') && !await dialog({ title: '사설 문제가 들어 있어요', text: '사설 문제는 학원 안에서만 써요. 학원 밖으로 나가는 자료라면 변형 문제로 바꿔 주세요.', ok: '학원 안에서 써요' })) return;
    const b = $('#make'); b.disabled = true; pm.className = 'msg'; pm.textContent = '한글 파일 만드는 중…';
    try {
      const bytes = await buildHwpx(L, opts());
      const saved = await saveFile(`${PAPER.title}.hwpx`, bytes);
      if (!saved) { pm.textContent = '저장을 취소했어요.'; return; }
      pm.textContent = '문제지 저장 중…';
      let testId = null; if (inc.reg) testId = await registerTest(L, { quiet: true });
      const { paper: _p, ...fl } = PAPER.f;
      const cnt = new Map(); L.forEach(q => cnt.set(q.subject || '', (cnt.get(q.subject || '') || 0) + 1)); const subject = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      const row = { title: PAPER.title, subject, drive_synced_at: null, items: PAPER.items, points: PAPER.points || {}, filters: fl,
        opts: { form: PAPER.form, sub: PAPER.sub, period: PAPER.period, subj: PAPER.subj, area: PAPER.area, copyright: PAPER.copyright, startNo: PAPER.startNo, cols: PAPER.cols, inc: { ...inc } }, ...(testId ? { test_id: testId } : {}) };
      const r = PAPER.paperId ? await sb.from('bank_papers').update(row).eq('id', PAPER.paperId).select('id').single() : await sb.from('bank_papers').insert(row).select('id').single();
      if (r.error) throw r.error;
      PAPER.paperId = r.data.id; paperSave(); if (ME.teacher) driveSyncQuiet();
      pm.className = 'msg good'; pm.textContent = `출제했어요. 한글 파일을 저장했고, 문제지를 서버에 저장했어요${testId ? '(운영실 시험지·정답에도 등록)' : ''}. Drive 'DB 파일/시험지 DB/${esc(subject || '과목 없음')}/한글'에도 올려요(선생님 PC). 다음에 '내 문제지'에서 다시 열 수 있어요.`;
    } catch (e) { pm.className = 'msg bad'; pm.textContent = '출제하지 못했어요: ' + (e.message || e); }
    finally { b.disabled = false; } };
}
