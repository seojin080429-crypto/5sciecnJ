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
  return L.filter(q => (!SF.dup || (q.dup?.length && !q.dup_ok)) && (!SF.cat || q.category === SF.cat) && (!SF.subject || q.subject === SF.subject) && (!SF.unit || (q.units || []).includes(SF.unit)) && (!SF.diff || (LEVELS.includes(+SF.diff) ? String(q.level) === SF.diff : lvOf(q) === SF.diff))
    && (!SF.sk || (q.source_kind || 'exam') === SF.sk) && (!SF.kind || q.kind === SF.kind) && (!SF.status || q.status === SF.status) && (!SF.year || String(q.year) === SF.year) && (!SF.school || (q.school || '').includes(SF.school))
    && words.every(w => [q.code, q.body_text, q.feature, q.source, q.book_page, q.school, q.memo, ...(q.units || []), ...(q.tags || [])].join(' ').toLowerCase().includes(w)));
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
      <label class="f">난이도<select name="diff"><option value="">모두</option>${PICK_LV.map(([k, v]) => `<option value="${k}"${SF.diff === k ? ' selected' : ''}>${v} 전체</option>`).join('')}${LEVELS.map(d => `<option value="${d}"${SF.diff === String(d) ? ' selected' : ''}>${DIFF[d]}</option>`).join('')}</select></label>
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
      <div class="meta"><span>${esc(q.subject || '')}</span><span>${esc(unitsText(q))}</span>${q.level ? `<span>난이도 ${DIFF[q.level]}</span>` : ''}${rateTxt(q.id) ? `<span>${rateTxt(q.id)}</span>` : ''}${q.year ? `<span>${q.year}</span>` : ''}${q.school ? `<span>${esc(q.school)}</span>` : ''}${q.source_kind === 'workbook' && q.source ? `<span>${esc(q.source)}${q.book_page ? ' ' + esc(q.book_page) + '쪽' : ''}</span>` : ''}${q.feature ? `<span>${esc(q.feature)}</span>` : ''}</div>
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

/* 시험지 만들기 화면은 views3.js (단계별: 문제 검색 → 편집 → 출제, 정서진 12-13) */
async function registerTest(items, { quiet = false } = {}) {
  const title = PAPER.title || await dialog({ title: '시험지 이름', input: { label: '시험지·정답에 등록할 이름' }, ok: '다음' });
  if (!title || !String(title).trim()) return;
  const noAns = items.map((q, i) => q.answer ? 0 : i + 1).filter(Boolean);
  if (!await dialog({ title: '시험지·정답에 등록', text: `'${title}' ${items.length}문항을 운영실 '시험지·정답'에 등록할까요? 정답·단원이 같이 들어가서 반별 성적·OMR 채점·오답노트에 바로 쓸 수 있어요.${noAns.length ? `\n정답이 없는 문항: ${noAns.join(', ')}번` : ''}`, ok: '등록' })) return;
  const maxC = Math.max(5, ...items.flatMap(q => q.kind === 'mc' ? String(q.answer || '').split('|').map(Number).filter(Boolean) : []));
  const n = items.length, P = PAPER.points || {}, fixed = items.filter(q => P[q.id] != null && P[q.id] !== ''), rest = n - fixed.length, left = Math.max(0, 100 - fixed.reduce((t, q) => t + +P[q.id], 0));
  // 배점을 적은 문제는 그 점수, 안 적은 문제는 100점에서 남은 점수를 고르게(모두 비우면 예전처럼 100점 균등)
  const base = rest ? Math.floor(left * 10 / rest) / 10 : 0; let k = 0;
  const pts = items.map(q => P[q.id] != null && P[q.id] !== '' ? +P[q.id] : (++k < rest ? base : Math.round((left - base * (rest - 1)) * 10) / 10));
  const row = { title: String(title).trim(), subject: items[0].subject || null, choices: Math.min(9, maxC), answers: items.map(q => String(q.answer || '')), points: pts, units: items.map(q => { const u = q.units || []; return u.length > 1 ? u : u[0] || ''; }), bank_items: items.map(q => q.id), kinds: items.map(q => q.kind === 'sa' ? 'sa' : 'mc') };
  let r = await sb.from('tests').insert(row).select('id').single();
  if (r.error && /kinds/.test(r.error.message)) { delete row.kinds; r = await sb.from('tests').insert(row).select('id').single(); }   // 운영실 DB 070 반영 전
  if (r.error) { alertBox('등록하지 못했어요', r.error.message); return null; }
  if (!quiet) alertBox('등록했어요', `'${row.title}'를 운영실 시험지·정답에 등록했어요.`);
  return r.data.id;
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
- choice_table 이 있으면 선지가 표야(head = 열 제목, choices 의 " | " = 칸 구분).
${SCOPE}
문제(JSON):
${JSON.stringify({ stem: t.stem, ...choiceJson(t), answer: t.answer, explain: t.explain }, null, 1)}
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
      const row = await saveQuestion({ category: 'variant', origin_id: q.id, subject: q.subject, units: q.units || [], level: toLevel(j.difficulty, q.level || 5), kind: t.choices.length ? 'mc' : 'sa', answer: t.answer, typed: t, review, feature: String(j.feature || '').slice(0, 200), year: new Date().getFullYear(), source: `${q.code} 변형`, status: 'draft', body_text: t.stem.slice(0, 4000) });
      lastId = row.id;
    }
    veil.remove(); refreshBadge();
    toast(`변형 ${n}개를 만들었어요. 확인해 주세요.`, 5000);
    if (lastId) location.hash = '#q/' + lastId;
  } catch (e) { veil.remove(); alertBox('변형을 만들지 못했어요', String(e.message || e)); }
}

/* ---------- 오답노트 ---------- */
const NOTE_BASE = 'https://5cience-report.up.railway.app/?n=';
/* 오답노트를 다시 만들거나 다시 저장할 때 학생이 푼 기록(checks, 문항 순서 번호로 적혀 있어요)을 같은 문제의 새 순서 번호로 옮겨요.
   서버(DB 081)도 같은 일을 해서, 저장하는 사이에 학생이 푼 기록까지 지켜요. 빠진 문제의 기록만 없어져요. */
const remapChecks = (oldItems, newItems, checks) => { const out = {};
  (newItems || []).forEach((it, j) => { const k = (oldItems || []).findIndex(o => o.q === it.q); if (k >= 0 && checks?.[k] != null) out[j] = checks[k]; });
  return out; };
const lostChecks = (oldItems, newItems, checks) => Object.keys(checks || {}).filter(k => { const q = oldItems?.[+k]?.q; return !q || !(newItems || []).some(it => it.q === q); }).length;

/* ---------- 학습 가이드 (DB 081, 정서진 12-18): 단원마다 개념 요약 · 교재 쪽 · 자주 하는 실수. 직원이 쓰고 AI는 안 써요 ---------- */
const gKey = (subj, unit) => subj + '\u0000' + unit;
async function loadGuides(subjects) { const map = new Map(); if (!subjects.length) return map;
  const r = await sb.from('bank_unit_guides').select('*').in('subject', subjects); (r.data || []).forEach(g => map.set(gKey(g.subject, g.unit), g)); return map; }
const guideEmpty = g => !g || !(g.summary || g.pages || g.mistakes);
const guideForm = (subj, unit, g, extra = '') => `<form class="card gform" data-s="${esc(subj)}" data-u="${esc(unit)}" style="padding:14px 16px;margin:0 0 12px"><div class="bar"><b>${esc(subj)} · ${esc(unitLabel(subj, unit))}</b>${extra}<span class="sp"></span><small class="dim gst">${guideEmpty(g) ? '아직 안 씀' : '저장 ' + fmtDate(g.updated_at)}</small></div>
    <label class="f" style="margin-top:8px">개념 요약<textarea name="summary" rows="3" maxlength="4000" placeholder="이 단원에서 꼭 알아야 할 개념을 학생 눈높이로 적어요">${esc(g?.summary || '')}</textarea></label>
    <label class="f">교재 쪽 <small class="faint">다시 볼 곳</small><input name="pages" maxlength="200" value="${esc(g?.pages || '')}" placeholder="예: Zero 화학 210~214쪽"></label>
    <label class="f">자주 하는 실수<textarea name="mistakes" rows="2" maxlength="4000" placeholder="예: 용매 부피로 나눠서 몰 농도를 구해요">${esc(g?.mistakes || '')}</textarea></label>
    <div class="bar"><span class="sp"></span><button class="btn sm solid">저장</button></div></form>`;
function bindGuideForms(root, map, after) {
  root.addEventListener('submit', async e => { const f = e.target.closest('form.gform'); if (!f) return; e.preventDefault();
    const row = { subject: f.dataset.s, unit: f.dataset.u, summary: f.summary.value.trim(), pages: f.pages.value.trim(), mistakes: f.mistakes.value.trim(), updated_at: new Date().toISOString(), updated_by: ME?.id || null };
    const b = f.querySelector('button'); b.disabled = true;
    const r = await sb.from('bank_unit_guides').upsert(row, { onConflict: 'subject,unit' }).select('*').single(); b.disabled = false;
    if (r.error) return toast(r.error.message, 5000);
    map.set(gKey(row.subject, row.unit), r.data); f.querySelector('.gst').textContent = '저장했어요'; after?.();
    toast('저장했어요. 이 단원을 틀린 학생의 오답노트 링크에 바로 나와요.'); });
}
VIEWS.guide = async main => {
  const ok = live(), subs = (CUR || CURRICULUM_BASE).map(x => x[0]);
  const map = await loadGuides(subs); if (!ok()) return;
  let subj = SF.subject && subs.includes(SF.subject) ? SF.subject : subs.find(x => x === '화학') || subs[0];
  main.innerHTML = `<div class="wrap">${head('문제 쓰기', '학습 가이드', '오답노트 맨 끝에 나오는 단원별 학습 가이드예요. 학생이 틀린 문제의 단원만 골라서 보여 줘요. 비워 둔 단원은 "교재에서 이 단원을 다시 보세요"만 나와요.')}
    <div class="card"><div class="bar"><label class="f" style="margin:0">과목<select id="gs">${subs.map(x => `<option${x === subj ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label><span class="sp"></span><span class="dim" id="gcnt"></span></div></div><div id="gl"></div></div>`;
  const draw = () => { const us = unitsOf(subj); $('#gcnt').textContent = `${us.length}개 단원 중 ${us.filter(u => !guideEmpty(map.get(gKey(subj, u.name)))).length}개 씀`;
    $('#gl').innerHTML = us.map(u => guideForm(subj, u.name, map.get(gKey(subj, u.name)), ` <small class="dim">${esc(u.major)}</small>`)).join('') || '<div class="card"><p class="dim">이 과목은 단원 목록이 없어요. 설정에서 단원을 넣어 주세요.</p></div>'; };
  draw(); bindGuideForms($('#gl'), map, () => { const us = unitsOf(subj); $('#gcnt').textContent = `${us.length}개 단원 중 ${us.filter(u => !guideEmpty(map.get(gKey(subj, u.name)))).length}개 씀`; });
  $('#gs').onchange = e => { subj = e.target.value; draw(); };
};
VIEWS.wrong = async (main, [roundId, studId]) => {
  const ok = live();
  if (!roundId) {
    const tt = await sb.from('tests').select('id, title, bank_items').not('bank_items', 'is', null).limit(1000);
    const tests = (tt.data || []).filter(t => (t.bank_items || []).length), tIds = tests.map(t => t.id);
    const rr = tIds.length ? await sb.from('rounds').select('id, class_id, test_id, round_no, held_on').in('test_id', tIds).order('held_on', { ascending: false }).limit(200) : { data: [] };
    const cl = await sb.from('classes').select('id, name');
    if (!ok()) return;
    const tName = new Map(tests.map(t => [t.id, t.title])), cName = new Map((cl.data || []).map(c => [c.id, c.name]));
    main.innerHTML = `<div class="wrap">${head('문제 쓰기', '오답노트', '문제은행에서 만든 시험지(시험지·정답에 등록한 것)로 본 시험이면, 학생마다 틀린 문제 원본·해설과 변형·비슷한 문제를 모아 링크로 만들어요. 틀린 원본은 그 시험을 본 학생에게만 보여요.')}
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
    .sort((a, b) => (b.level || 5) - (a.level || 5) || rateOf(b.id) - rateOf(a.id));
  // 비슷한 문제 후보: 공개할 수 있는 문제 중 이번 시험 문제·그 변형은 빼고, 점수(simScore: 단원·개념·유형 태그·난이도) 높은 순, 같으면 오답률 높은 순
  const simFor = (q, skip) => L.filter(x => outward(x) && !skip(x) && !inTest.has(x.id) && !inTest.has(x.origin_id)).map(x => [x, simScore(q, x)]).filter(([, v]) => v != null)
    .sort((a, b) => b[1] - a[1] || rateOf(b[0].id) - rateOf(a[0].id)).map(([x]) => x);
  function pickFor(s, opt) {
    if (!s.wrong.length) { if (!opt.chal) return [];
      const out = [], has = new Set(), add = (q, no) => { if (q && !has.has(q.id) && out.length < opt.chal) { has.add(q.id); out.push({ q: q.id, why: 'challenge', of: null, no }); } };
      classRate.forEach(h => { const q = byId.get(h.qid); if (q) variantsOf(q.origin_id || q.id).slice(0, 1).forEach(v => add(v, h.i + 1)); });
      hard.forEach(q => add(q, null));
      return out; }
    // no = 기준이 된 시험 문항 번호 (오답노트 화면에 '시험 3번 변형'처럼 보여 줘요)
    // ① 원본 풀어보기: 틀린 시험 문제 원본은 사설이어도 모두 넣어요(그 학생이 이미 받은 시험지라 서버가 그 학생 링크에만 보여 줘요, DB 071).
    // ② 관련 문제 더 풀어보기: 변형·비슷한 문제는 자체·변형 확인 끝만, 최대 개수는 관련 문제만 세요.
    const out = [], has = new Set();
    for (const w of s.wrong) if (byId.get(w.qid) && !has.has(w.qid)) { has.add(w.qid); out.push({ q: w.qid, why: 'wrong', of: w.qid, no: w.i + 1 }); }
    // 변형은 '그대로' 다 넣어요(정서진 12-18). 최대 개수는 비슷한·반 오답 문제만 세요.
    const rel = () => out.filter(x => x.why !== 'wrong' && x.why !== 'variant').length;
    const add = (q, why, of, no) => { if (q && outward(q) && !has.has(q.id) && (why === 'variant' || rel() < opt.max)) { has.add(q.id); out.push({ q: q.id, why, of, no }); return true; } return false; };
    for (const w of s.wrong) { const q = byId.get(w.qid); if (!q) continue;
      variantsOf(q.origin_id || q.id).slice(0, opt.var).forEach(v => add(v, 'variant', w.qid, w.i + 1));
      // 비슷한 문제: 이미 넣은 문제와 이번 시험에 나온 문제는 빼고 고른 뒤 개수를 세요
      simFor(q, x => has.has(x.id)).slice(0, opt.sim).forEach(x => add(x, 'similar', w.qid, w.i + 1)); }
    if (opt.hot) classRate.forEach(h => { const q = byId.get(h.qid); if (q) variantsOf(q.origin_id || q.id).slice(0, 1).forEach(v => add(v, 'hot', h.qid, h.i + 1)); });
    return out;
  }
  if (studId) return wrongNoteMake(main, ok, { roundId, rd: rd.data, t, items, studs, byId, L, noteOf, inTest, outward, variantsOf, rateOf, classRate, hard, pickFor, simFor, stud: studs.find(x => x.id === studId), res: (res.data || []).find(x => x.student_id === studId) });
  main.innerHTML = `<div class="wrap">${head('오답노트', `${t.title} · ${rd.data.held_on}`, '학생마다 틀린 문제를 바탕으로 오답노트를 만들어요. 만든 링크는 운영실 공지사항 발송의 \'시험 결과 안내\'에 학생마다 자동으로 들어가요.')}
    <form class="card" id="nf"><div class="bar"><label class="chk">틀린 문제마다 변형 <select name="var"><option value="99" selected>모두</option><option>2</option><option>1</option><option>0</option></select></label>
      <label class="chk">비슷한 문제 <select name="sim"><option>0</option><option selected>1</option><option>2</option></select>개</label>
      <label class="chk"><input type="checkbox" name="hot" checked> 반 오답률 높은 문제 변형</label><label class="chk">다 맞은 학생 심화 <select name="chal"><option>0</option><option>2</option><option selected>3</option><option>5</option></select>개</label><label class="chk">비슷한·반 오답 문제 최대 <select name="max"><option>5</option><option selected>10</option><option>15</option></select>개</label>
      <span class="sp"></span><button type="button" class="btn" id="ncopyall" hidden>링크 모두 복사</button><button class="btn solid">고른 학생 링크 만들기</button></div><p class="msg" id="nm"></p></form>
    <div class="card"><table class="tbl"><thead><tr><th><input type="checkbox" id="all" checked aria-label="모두"></th><th>학생</th><th>틀린 문항</th><th>넣을 문제</th><th>링크</th><th></th></tr></thead><tbody id="nt"></tbody></table></div></div>`;
  const nf = $('#nf'), opt = () => ({ var: +nf.var.value, sim: +nf.sim.value, hot: nf.hot.checked, max: +nf.max.value, chal: +nf.chal.value });
  // 학생이 오답노트에서 체크한 결과 (DB 057): 푼 문제·맞은 문제
  const checkText = n => { const c = Object.values(n?.checks || {}); return c.length ? ` · 푼 문제 ${c.length}/${(n.items || []).length} · 맞음 ${c.filter(x => x.ok).length}` : ''; };
  const draw = () => { const o = opt(); $('#nt').innerHTML = studs.map(s => { const p = pickFor(s, o), n = noteOf.get(s.id);
    return `<tr data-s="${s.id}"><td><input type="checkbox" data-c${p.length ? ' checked' : ' disabled'}></td><td>${esc(s.name)}</td><td>${s.wrong.map(w => w.i + 1).join(', ') || '<span class="dim">다 맞음</span>'}</td><td>${(() => { const w = p.filter(x => x.why === 'wrong').length, r = p.length - w; return s.wrong.length ? `원본 ${w} · 관련 ${r}` : `심화 ${r}`; })()}${(() => { const miss = s.wrong.filter(w => !p.some(x => x.of === w.qid && x.why !== 'wrong')).map(w => w.i + 1); return miss.length ? `<br><small class="dim" title="확인 끝난 변형·비슷한 문제가 없어요. 변형 문제 만들기에서 만들거나, 문제에 단원·개념 태그를 넣으면 '관련 문제 더 풀어보기'에 들어가요.">관련 문제 없는 문항 ${miss.join(', ')}번</small>` : ''; })()}${(() => { const nu = s.wrong.filter(w => !(byId.get(w.qid)?.units || []).length).map(w => w.i + 1); return nu.length ? `<br><small class="dim" title="단원이 없으면 학습 가이드와 비슷한 문제를 못 골라요. 문제 화면에서 단원을 넣어 주세요.">단원 없는 문항 ${nu.join(', ')}번</small>` : ''; })()}</td>
      <td>${n ? `<button type="button" class="btn sm" data-copy="${NOTE_BASE}${n.token}">링크 복사</button> <small class="dim">${n.opened_at ? '열어 봄' : '안 열어 봄'}${checkText(n)}</small>` : '-'}</td>
      <td><a class="btn sm${n ? '' : ' solid'}" href="#wrong/${roundId}/${s.id}">${n ? '오답노트 고치기' : '오답노트 만들기'}</a></td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">결과가 없어요.</td></tr>';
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
    const lost = old.reduce((n, r) => { const o = noteOf.get(r.student_id); return n + lostChecks(o.items, r.items, o.checks); }, 0);
    if (old.length && !await dialog({ title: '오답노트 다시 만들기', text: `${old.length}명은 이미 오답노트가 있어요. 지금 고른 설정으로 문제를 바꿔요. 먼저 보낸 링크는 그대로 열리고 새 문제가 보여요. 학생이 푼 기록은 남아요.${lost ? ` 새 설정에서 빠지는 문제 ${lost}개의 푼 기록만 없어져요.` : ''}`, ok: '다시 만들기' })) return;
    nm.className = 'msg'; nm.textContent = '만드는 중…';
    // 있던 노트는 같은 줄을 고쳐요(링크 토큰 유지). 지우고 다시 넣지 않아서 중간에 실패해도 노트가 사라지지 않아요 (DB 057)
    const SEL = 'student_id, token, created_at, opened_at, checks, items', got = [];
    for (const r of old) { const o = noteOf.get(r.student_id), u = await sb.from('bank_notes').update({ title: r.title, items: r.items, checks: remapChecks(o.items, r.items, o.checks) }).eq('round_id', roundId).eq('student_id', r.student_id).select(SEL);
      if (u.error) { nm.className = 'msg bad'; return nm.textContent = u.error.message; } got.push(...(u.data || [])); }
    const ins = fresh.length ? await sb.from('bank_notes').insert(fresh).select(SEL) : { data: [] };
    if (ins.error) { nm.className = 'msg bad'; return nm.textContent = ins.error.message; }
    ins.data.push(...got);
    ins.data.forEach(n => noteOf.set(n.student_id, n)); draw();
    nm.className = 'msg good'; nm.textContent = `${ins.data.length}명 오답노트 링크를 만들었어요. 운영실 공지사항 발송 → 시험 결과 안내에 자동으로 들어가요.`; });
};

/* ---------- 학생 한 명 오답노트 만들기 (#wrong/<회차>/<학생>, 정서진 12-15) ----------
   학생이 받는 링크(?n=)와 같은 짜임: ① 원본 풀어보기 = 틀린 시험 문제 원본, 그 뒤에 틀린 문제들의 해설
   ② 관련 문제 더 풀어보기 = 변형·비슷한 문제(골라서 넣기). 저장하면 같은 링크(토큰)를 그대로 써요. */
async function wrongNoteMake(main, ok, C) {
  const { roundId, rd, t, stud, res, byId, L, noteOf, inTest, outward, variantsOf, rateOf, classRate, hard, pickFor, simFor } = C;
  if (!stud) { main.innerHTML = `<div class="wrap"><div class="card"><p class="msg bad">이 시험을 본 학생이 아니거나 결석이에요.</p><a class="btn" href="#wrong/${roundId}">학생 목록으로</a></div></div>`; return; }
  const note = noteOf.get(stud.id);
  const wrong = stud.wrong.filter(w => byId.get(w.qid));
  // 관련 문제 후보: 틀린 문제마다 변형 전부 + 비슷한 문제 6개, 반에서 많이 틀린 문제 변형, (다 맞았으면) 심화
  const cand = [], seen = new Set(wrong.map(w => w.qid));
  const put = (q, why, of, no) => { if (!q || !outward(q) || seen.has(q.id)) return; seen.add(q.id); cand.push({ q: q.id, why, of, no }); };
  // 처음 고른 것: 이미 만든 노트가 있으면 그 문제들, 없으면 목록 화면 기본 설정(변형 2·비슷한 1·반 오답률·최대 15·심화 3)
  const def = note ? (note.items || []).filter(x => x.why !== 'wrong') : pickFor(stud, { var: 99, sim: 1, hot: true, max: 10, chal: 3 }).filter(x => x.why !== 'wrong');
  def.forEach(x => put(byId.get(x.q), x.why, x.of, x.no));   // 고른 것을 먼저 넣어 어느 문항 관련인지 그대로 보여요
  // 변형을 먼저 모두 넣고 비슷한 문제를 찾아요 (다른 틀린 문제의 변형이 '비슷한 문제'로 잘못 묶이지 않게)
  for (const w of wrong) { const q = byId.get(w.qid); variantsOf(q.origin_id || q.id).forEach(v => put(v, 'variant', w.qid, w.i + 1)); }
  for (const w of wrong) { const q = byId.get(w.qid);
    simFor(q, x => seen.has(x.id)).slice(0, 6).forEach(x => put(x, 'similar', w.qid, w.i + 1)); }
  classRate.forEach(h => { const q = byId.get(h.qid); if (q) variantsOf(q.origin_id || q.id).slice(0, 2).forEach(v => put(v, 'hot', h.qid, h.i + 1)); });
  if (!wrong.length) hard.slice(0, 10).forEach(q => put(q, 'challenge', null, null));
  const picked = new Set(def.map(x => x.q));
  // 그림·해설 읽기 (목록에는 그림이 없어요)
  const FULL = new Map(), need = [...wrong.map(w => w.qid), ...cand.map(c => c.q)];
  for (let i = 0; i < need.length; i += 20) { const r = await sb.from('bank_questions').select('id, img, sol_img, typed').in('id', need.slice(i, i + 20)); (r.data || []).forEach(x => FULL.set(x.id, x)); }
  // ③ 학습 가이드: 틀린 원본의 단원마다 (학생 링크와 같은 순서). 단원 없는 문항은 따로 알려 줘요
  const gUnits = [], gSeen = new Map(), noUnit = [];
  for (const w of wrong) { const q = byId.get(w.qid); if (!(q.units || []).length) { noUnit.push(w.i + 1); continue; }
    for (const u of q.units) { const k = gKey(q.subject, u); if (!gSeen.has(k)) { gSeen.set(k, { subject: q.subject, unit: u, nos: [] }); gUnits.push(gSeen.get(k)); } gSeen.get(k).nos.push(w.i + 1); } }
  const GUIDES = await loadGuides([...new Set(gUnits.map(g => g.subject))]);
  if (!ok()) return;
  const WHY = { variant: '변형', similar: '비슷한 문제', hot: '반에서 많이 틀린 문제 변형', challenge: '심화' };
  const ansTxt = a => esc(String(a ?? '').replace(/\|/g, ', ')) || '<span class="dim">없음</span>';
  const img = (src, alt) => src ? `<img src="${src}" alt="${esc(alt)}" loading="lazy" style="width:100%;background:#fff;border-radius:8px;border:1px solid var(--qb-color-hairline);display:block">` : '<p class="dim">그림이 없어요.</p>';
  const explainHtml = (q, f) => (f?.typed?.explain ? String(f.typed.explain).split('\n').map(ln => `<p style="margin:4px 0">${lineHtml(ln, f.typed.figs || [])}</p>`).join('') : '');
  const noImg = wrong.filter(w => !FULL.get(w.qid)?.img).map(w => w.i + 1);
  const origHtml = wrong.length ? `
    <div class="card"><div class="bar"><h3 style="margin:0">틀린 문제 ${wrong.length}개</h3><span class="sp"></span><small class="dim">학생은 여기서 다시 풀고 답을 골라 채점해 봐요</small></div>
      ${noImg.length ? `<p class="msg bad">${noImg.join(', ')}번은 문제 그림이 없어서 학생 링크에 안 보여요.</p>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px;margin-top:12px">${wrong.map(w => { const q = byId.get(w.qid), f = FULL.get(w.qid);
        return `<div><div class="bar" style="margin-bottom:6px"><b>시험 ${w.i + 1}번</b><span class="tag ${q.category}">${CAT[q.category] || ''}</span><small class="dim code">${esc(q.code || '')}</small></div>${img(f?.img, `시험 ${w.i + 1}번`)}
          <p class="dim" style="margin:6px 0 0">학생 답 <b>${ansTxt(res?.answers?.[w.i])}</b> · 정답 <b>${ansTxt(t.answers?.[w.i] || q.answer)}</b></p></div>`; }).join('')}</div></div>
    <div class="card"><h3 style="margin:0 0 4px">해설</h3><p class="dim" style="margin:0 0 12px">학생 링크에서는 틀린 문제를 다 푼 뒤 아래에 이어서 나와요.</p>
      ${wrong.map(w => { const q = byId.get(w.qid), f = FULL.get(w.qid), ex = explainHtml(q, f);
        return `<div style="padding:12px 0;border-top:1px solid var(--qb-color-hairline)"><p style="margin:0 0 8px"><b>시험 ${w.i + 1}번</b> · 정답 <b>${ansTxt(t.answers?.[w.i] || q.answer)}</b></p>${f?.sol_img ? `<div style="max-width:640px">${img(f.sol_img, `${w.i + 1}번 해설`)}</div>` : ''}${ex}${!f?.sol_img && !ex ? '<p class="dim">해설 그림·글이 없어요. 문제 화면에서 해설을 넣으면 여기와 학생 링크에 나와요.</p>' : ''}</div>`; }).join('')}</div>`
    : '<div class="card"><p class="dim">다 맞았어요. 틀린 문제가 없어서 \'관련 문제 더 풀어보기\'의 심화 문제만 넣어요.</p></div>';
  const card = c => { const q = byId.get(c.q), f = FULL.get(c.q);
    return `<label class="card" style="display:block;padding:12px;cursor:pointer;margin:0"><div class="bar" style="margin-bottom:6px"><input type="checkbox" data-q="${c.q}"${picked.has(c.q) ? ' checked' : ''}><span class="tag ${q.category}">${WHY[c.why] || ''}</span><small class="dim code">${esc(q.code || '')}</small><span class="sp"></span><small class="dim">${DIFF[q.level] || ''} ${rateTxt(q.id)}</small></div>${img(f?.img, q.code || '')}</label>`; };
  const group = (title, list) => list.length ? `<h3 style="margin:18px 0 8px">${title}</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px">${list.map(card).join('')}</div>` : '';
  const shown = new Set(), take = f => cand.filter(c => !shown.has(c.q) && f(c)).map(c => (shown.add(c.q), c));
  const relHtml = (wrong.map(w => group(`시험 ${w.i + 1}번 관련`, take(c => c.of === w.qid && c.why !== 'hot'))).join('')
    + group('반에서 많이 틀린 문제 변형', take(c => c.why === 'hot')) + group('심화 문제', take(c => c.why === 'challenge')) + group('그 밖에 넣어 둔 문제', take(() => true)))
    || '<div class="card"><p class="dim">넣을 수 있는 관련 문제가 없어요. 확인 끝난 선생님 자체·변형 문제만 들어가요. \'변형 문제\'에서 틀린 문제의 변형을 만들면 여기에 나와요.</p></div>';
  main.innerHTML = `<div class="wrap wide">${head('오답노트 만들기', `${stud.name} 오답노트`, `${t.title} · ${rd.held_on} · ${wrong.length ? `틀린 문항 ${wrong.map(w => w.i + 1).join(', ')}번` : '다 맞음'}`)}
    <div class="bar" style="margin-bottom:12px"><a class="btn sm" href="#wrong/${roundId}">← 학생 목록</a><span class="sp"></span>
      <div class="seg" id="ntab" role="tablist"><button type="button" data-t="o" class="on" role="tab">① 원본 풀어보기 (${wrong.length})</button><button type="button" data-t="r" role="tab">② 관련 문제 더 풀어보기 (<span id="rc">${picked.size}</span>)</button><button type="button" data-t="g" role="tab">③ 학습 가이드 (${gUnits.length})</button></div></div>
    <div id="tab-o">${origHtml}</div>
    <div id="tab-r" hidden><div class="card"><p style="margin:0">학생이 '관련 문제 더 풀어보기' 탭에서 풀 문제를 골라 주세요. 확인 끝난 선생님 자체·변형 문제만 넣을 수 있어요.</p>
      <div class="bar" style="margin-top:8px"><button type="button" class="btn sm" id="rall">모두 고르기</button><button type="button" class="btn sm" id="rnone">모두 빼기</button></div></div>${relHtml}</div>
    <div id="tab-g" hidden><div class="card"><p style="margin:0">학생 링크 맨 끝에 이 학생이 틀린 문제의 단원 가이드가 나와요. 여기서 고치면 이 단원을 틀린 모든 학생 링크에 바로 반영돼요. <a href="#guide">모든 단원 보기</a></p>
      ${noUnit.length ? `<p class="msg bad" style="margin:8px 0 0">${noUnit.join(', ')}번은 문제에 단원이 없어서 가이드가 안 나와요. 학생 링크에는 "수업·클리닉에서 물어보세요"로 나와요. 문제 화면에서 단원을 넣으면 가이드가 붙어요.</p>` : ''}</div>
      ${gUnits.map(g => guideForm(g.subject, g.unit, GUIDES.get(gKey(g.subject, g.unit)), ` <small class="dim">시험 ${g.nos.join(', ')}번</small>`)).join('') || (wrong.length ? '' : '<div class="card"><p class="dim">다 맞아서 학습 가이드가 없어요.</p></div>')}</div>
    <div class="card" style="position:sticky;bottom:12px;margin-top:16px;padding:12px 20px;box-shadow:0 4px 18px rgba(0,0,0,.08)"><div class="bar"><span id="nsum"></span><span class="sp"></span>
      <button type="button" class="btn" id="ncopy"${note ? '' : ' hidden'}>링크 복사</button><button type="button" class="btn solid" id="nsave">${note ? '오답노트 저장' : '오답노트 링크 만들기'}</button></div><p class="msg" id="nmsg" style="margin:6px 0 0"></p></div></div>`;
  let cur = note;
  const sum = () => { $('#rc').textContent = picked.size; $('#nsum').textContent = `원본 ${wrong.length}문제 + 관련 ${picked.size}문제`; };
  sum();
  $('#ntab').onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('#ntab button').forEach(x => x.classList.toggle('on', x === b)); $('#tab-o').hidden = b.dataset.t !== 'o'; $('#tab-r').hidden = b.dataset.t !== 'r'; $('#tab-g').hidden = b.dataset.t !== 'g'; };
  bindGuideForms($('#tab-g'), GUIDES);
  $('#tab-r').addEventListener('change', e => { const c = e.target.closest('input[data-q]'); if (!c) return; c.checked ? picked.add(c.dataset.q) : picked.delete(c.dataset.q); sum(); });
  $('#rall').onclick = () => { $$('#tab-r input[data-q]').forEach(c => { c.checked = true; picked.add(c.dataset.q); }); sum(); };
  $('#rnone').onclick = () => { $$('#tab-r input[data-q]').forEach(c => { c.checked = false; }); picked.clear(); sum(); };
  const copy = async () => { const u = NOTE_BASE + cur.token; try { await navigator.clipboard.writeText(u); toast('링크를 복사했어요.'); } catch { dialog({ title: '링크', input: { label: '복사해 주세요', value: u } }); } };
  $('#ncopy').onclick = copy;
  $('#nsave').onclick = async () => { const m = $('#nmsg');
    const items = [...wrong.map(w => ({ q: w.qid, why: 'wrong', of: w.qid, no: w.i + 1 })), ...cand.filter(c => picked.has(c.q)).map(c => ({ q: c.q, why: c.why, of: c.of, no: c.no }))];
    if (!items.length) { m.className = 'msg bad'; return m.textContent = '넣을 문제가 없어요. 관련 문제를 골라 주세요.'; }
    const lost = cur ? lostChecks(cur.items, items, cur.checks) : 0;
    if (lost && !await dialog({ title: '오답노트 다시 저장', text: `뺀 문제 ${lost}개는 학생이 이미 푼 기록이 있어요. 저장하면 그 문제들의 기록만 없어지고, 나머지 기록과 링크는 그대로예요.`, ok: '저장' })) return;
    m.className = 'msg'; m.textContent = '저장하는 중…';
    const SEL = 'student_id, token, created_at, opened_at, checks, items';
    const r = cur ? await sb.from('bank_notes').update({ title: t.title, items, checks: remapChecks(cur.items, items, cur.checks) }).eq('round_id', roundId).eq('student_id', stud.id).select(SEL)
      : await sb.from('bank_notes').insert({ student_id: stud.id, round_id: roundId, title: t.title, items }).select(SEL);
    if (r.error || !r.data?.[0]) { m.className = 'msg bad'; return m.textContent = r.error?.message || '저장하지 못했어요.'; }
    cur = r.data[0]; noteOf.set(stud.id, cur); $('#ncopy').hidden = false; $('#nsave').textContent = '오답노트 저장';
    m.className = 'msg good'; m.textContent = `저장했어요. 링크: ${NOTE_BASE}${cur.token} · 운영실 '시험 결과 안내' 문자에도 자동으로 들어가요.`; };
}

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
    const md = qs.map((q, i) => `## ${i + 1}. [${q.code}] ${CAT[q.category]} · ${q.subject || ''} · ${(q.units || []).join(', ')}${q.level ? ` · 난이도 ${DIFF[q.level]}` : ''}\n${q.typed ? q.typed.stem + (q.typed.choices?.length ? '\n' + (q.typed.choice_table?.head?.some(Boolean) ? '| ' + q.typed.choice_table.head.join(' | ') + '\n' : '') + q.typed.choices.map((c, k) => `${CIRC[k]} ${c}`).join('\n') : '') : '(타이핑 없음: 한글 파일의 그림 참고)'}\n정답: ${q.answer || ''}${q.typed?.explain ? `\n해설: ${q.typed.explain}` : ''}`).join('\n\n');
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
    ${ME.teacher ? `<div class="card"><h3>Google Drive (선생님 PC)</h3><p class="cap dim">확인 끝난 문제와 출제한 시험지를 내 Drive 'DB 파일'에 올려요. 문제는 'DB 파일/문제 DB/과목/한글'에 문제(&lt;코드&gt;.hwpx)와 해설(&lt;코드&gt;_해설.hwpx)을 나란히, 원본 그림(JPG)은 'DB 파일/문제 DB/과목/그림'에, 시험지는 'DB 파일/시험지 DB/과목/한글'에 둬요. 이미 올린 파일도 한 번 이 폴더로 옮겨요. 운영실 앱과 같은 연결이라 운영실에서 연결했다면 그대로 써요.</p>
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
