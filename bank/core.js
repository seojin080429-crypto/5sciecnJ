// 5CIENCE 문제은행: 공용 도구·로그인·화면 틀
'use strict';
const SUPABASE_URL = 'https://api-production-79a62a1c.up.railway.app';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6IjVjaWVuY2UiLCJpYXQiOjE3NjUxNTIwMDAsImV4cCI6MjA4MDUxMjAwMH0.kSzqhfAuOSky2zkq-LWM0E_foXMVl8tKTefuWzaiVyA'; // 공개 키(운영실과 같음). 비밀 키는 절대 넣지 마세요.
const LOGIN_DOMAIN = 'ta.example.com';
const BANK_VERSION = '__BANK_VERSION__';
/* 방금 받은 로그인을 서버가 '미래에 만든 것'이라며 돌려보낼 때(PGRST303 JWT issued at future, 2026-12-27):
   서버의 PostgREST 14.1은 한동안 요청이 없다가 온 첫 요청에서 옛 시각을 봐요(14.18에서 고쳐짐). 서버가 아무것도 하기 전에 돌려보낸 거라
   저장 요청도 조금 뒤 그대로 다시 보내면 돼요. 개수만 묻는 요청(HEAD)은 이유가 안 적혀 오고 읽기만 해서, 두 번까지 다시 물어봐요. */
const CLOCK_WAIT = [300, 700, 1500, 3000];
async function sbFetch(input, init) {
  for (let i = 0; ; i++) {
    const r = await fetch(input, init);
    if (r.status !== 401 || !String(input?.url || input).includes('/rest/v1/')) return r;
    let again = false;
    if (String(init?.method || 'GET').toUpperCase() === 'HEAD') again = i < 2;
    else { const j = await r.clone().json().catch(() => null); again = i < CLOCK_WAIT.length && j?.code === 'PGRST303' && /issued at future|not yet valid/i.test(j.message || ''); }
    if (!again) { sessionDoubt(); return r; }
    await sleep(CLOCK_WAIT[i]);
  }
}
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: '5cience-bank-auth' }, global: { fetch: sbFetch } });
const TAURI = window.__TAURI__ || null;
const DESK = !!(TAURI && TAURI.core);
const invoke = (cmd, args) => DESK ? TAURI.core.invoke(cmd, args) : Promise.reject(new Error('설치형 문제은행 프로그램에서만 할 수 있어요.'));
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = s => String(s || '').replace(/\D/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64 = {
  fromBytes(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
  toBytes(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; },
};
const dataUrlParts = u => { const m = /^data:([^;]+);base64,(.*)$/.exec(u || ''); return m ? { mime: m[1], data: m[2] } : null; };
const fmtDate = s => { if (!s) return ''; const d = new Date(s); return `${d.getFullYear() % 100}.${d.getMonth() + 1}.${d.getDate()}`; };
const PREF_KEY = '5cience-bank-pref';
const PREF = Object.assign({ theme: 'auto', typist: 'gemini', reviewers: ['codex', 'claude'], models: {}, drawer: 'gemini', redraw: true, lid: true }, (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })());
const savePref = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(PREF)); } catch {} };
function applyTheme() {
  const dark = PREF.theme === 'dark' || (PREF.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
applyTheme(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ---------- 작은 창 ---------- */
function toast(t, ms = 2800) { const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), ms); }
function dialog({ title, text = '', input = null, ok = '확인', cancel = '취소', danger = false, html = '' }) {
  return new Promise(res => {
    const v = document.createElement('div'); v.className = 'veil';
    v.innerHTML = `<form class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${html}
      ${input ? `<label class="f" style="margin-top:12px">${esc(input.label)}${input.area ? `<textarea name="v" rows="${input.rows || 6}">${esc(input.value || '')}</textarea>` : `<input name="v" type="${input.type || 'text'}" value="${esc(input.value || '')}" autocomplete="off" placeholder="${esc(input.ph || '')}">`}</label>` : ''}
      <div class="bar">${cancel ? `<button type="button" class="btn" data-x>${esc(cancel)}</button>` : ''}<button class="btn solid ${danger ? 'danger' : ''}">${esc(ok)}</button></div></form>`;
    const close = val => { v.remove(); document.removeEventListener('keydown', onKey); res(val); };
    const onKey = e => { if (e.key === 'Escape') close(null); };
    v.addEventListener('click', e => { if (e.target === v || e.target.closest('[data-x]')) close(null); });
    v.querySelector('form').addEventListener('submit', e => { e.preventDefault(); close(input ? e.target.v.value : (html ? new FormData(e.target) : true)); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(v);
    const fi = v.querySelector('input,textarea'); if (fi) fi.focus(); else v.querySelector('button.solid').focus();
  });
}
const alertBox = (title, text) => dialog({ title, text, cancel: '' });

/* ---------- 과목·단원 (운영실 '과목·단원'과 같은 표) ---------- */
const CURRICULUM_BASE = [
  ['통합과학1', [
    ['Ⅰ. 과학의 기초', ['자연 세계의 이해']],
    ['Ⅱ. 물질과 규칙성', ['우주 초기 원소의 형성', '별의 진화와 다양한 원소의 형성', '자연의 규칙성', '화학 결합과 물질의 성질', '지각과 생명체를 구성하는 물질의 규칙성', '물질의 전기적 성질']],
    ['Ⅲ. 시스템과 상호작용', ['지구시스템과 상호작용', '지권의 변화와 판의 운동', '중력이 작용하는 물체의 운동', '운동량과 충격량', '생명 시스템의 기본 단위와 물질대사', '유전 정보와 세포 내 정보의 흐름']]]],
  ['통합과학2', [
    ['Ⅰ. 변화와 다양성', ['지질 시대 환경과 생물', '자연 선택과 생물 다양성', '산화·환원 반응', '산과 염기, 중화 반응', '물질 변화에서 에너지의 출입']],
    ['Ⅱ. 환경과 에너지', ['생태계 구성 요소와 환경', '생태계 평형', '기후 변화와 지구 환경 변화', '태양 에너지의 생성과 전환', '전기 에너지의 생산', '에너지 효율과 지속 가능한 에너지']],
    ['Ⅲ. 과학과 미래 사회', ['과학의 유용성과 필요성', '빅데이터와 과학기술사회', '과학기술 발전과 미래 사회', '과학의 사회적 쟁점과 과학 윤리']]]],
  ['화학', [
    ['Ⅰ. 화학의 언어', ['화학과 우리 생활', '물질 양의 단위, 몰', '화학 반응의 양적 관계']],
    ['Ⅱ. 물질의 구조와 성질', ['화학 결합의 전기적 성질', '전기 음성도와 결합의 극성', '루이스 전자점식과 분자의 구조', '분자의 구조와 물질의 성질']],
    ['Ⅲ. 화학 평형', ['화학 평형', '평형 상수와 반응의 진행 방향', '화학 평형 이동']],
    ['Ⅳ. 역동적인 화학 반응', ['몰 농도', '물의 자동 이온화와 pH', '중화 반응과 중화 적정']]]],
  ['물질과 에너지', [
    ['Ⅰ. 물질의 세 가지 상태', ['기체', '액체', '고체']],
    ['Ⅱ. 용액의 성질', ['물의 성질', '용액의 끓는점과 어는점', '삼투 현상']],
    ['Ⅲ. 화학 변화의 자발성', ['반응 엔탈피와 열화학 반응식', '헤스 법칙', '화학 변화의 자발성']],
    ['Ⅳ. 반응 속도', ['반응 속도', '유효 충돌과 활성화 에너지', '반응 속도에 영향을 주는 요인']]]],
  ['화학 반응의 세계', [
    ['Ⅰ. 산 염기 평형', ['산과 염기', '중화 적정 곡선', '염의 가수 분해', '완충 작용']],
    ['Ⅱ. 산화·환원 반응', ['산화·환원 반응', '화학 전지', '전기 분해', '산화·환원 반응과 우리 생활']],
    ['Ⅲ. 탄소 화합물과 반응', ['탄소 화합물', '탄소 화합물의 반응', '고분자', '탄소 화합물과 과학·기술·사회']]]],
  ['지구과학', [
    ['Ⅰ. 대기와 해양의 상호작용', ['해수의 순환과 대기의 변화', '대기와 해양의 상호작용과 기후 변화']],
    ['Ⅱ. 지구의 역사와 한반도의 암석', ['지구의 역사', '한반도의 암석']],
    ['Ⅲ. 태양계 천체와 별과 우주의 진화', ['태양계 천체', '별과 우주의 진화']]]],
];
let CUR = null;
async function curLoad(force) {
  if (CUR && !force) return CUR;
  try { const { data, error } = await sb.from('app_settings').select('value').eq('key', 'curriculum').maybeSingle(); if (error) return CUR || CURRICULUM_BASE;   // 못 받았으면 다음에 다시 물어봐요
    const l = data?.value?.list; CUR = Array.isArray(l) && l.length ? l : CURRICULUM_BASE; } catch { CUR = CUR || CURRICULUM_BASE; }
  return CUR;
}
const curNorm = v => String(v || '').replace(/[\s·.]/g, '').toLowerCase();
const SUBJECTS = () => (CUR || CURRICULUM_BASE).map(x => x[0]);
const unitsOf = subject => { const k = curNorm(subject); const e = (CUR || CURRICULUM_BASE).find(x => curNorm(x[0]) === k); return e ? e[1].flatMap(([maj, mins]) => mins.map(m => ({ major: maj, name: m }))) : []; };
const SUBJ_CODE = s => ({ '통합과학1': 'IS1', '통합과학2': 'IS2', '화학': 'CH', '물질과에너지': 'ME', '화학반응의세계': 'CR', '지구과학': 'ES' })[String(s || '').replace(/\s/g, '')] || 'GN';
const CAT = { own: '선생님 자체', private: '사설', variant: '사설 변형' };
const CAT_DIR = { own: '자체', private: '사설', variant: '변형' };
/* 난이도 1~9 (DB 092 level, 준석쌤 12-26): 하 1~3 · 중 4~6(6 = 중상) · 상 7~9.
   옛 칸 difficulty(1~5)는 옛 버전 앱이 써서 남겨 뒀어요. DB가 두 칸을 저절로 맞춰 줘서 앱은 level만 읽고 써요. */
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const DIFF = ['', '1 하', '2 하', '3 하', '4 중', '5 중', '6 중상', '7 상', '8 상', '9 상'];
const toLevel = (v, blank = 5) => Math.min(9, Math.max(1, Math.round(+v) || blank));
/* 개념·유형 태그 (DB 046 tags, 기준: 문제은행_등록준비/태그기준.md, 정서진 12-18 "틀린 문제가 있어도 유사 문제를 알 수 없지 않나?")
   tags = ['개념:몰 농도 계산', '유형:그래프 해석'] 꼴. 단원(units)·난이도(level)는 따로 있는 칸을 써요. */
const TAG_KINDS = ['개념', '유형'];
const normTag = s => String(s ?? '').replace(/[,\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const tagKey = s => normTag(s).replace(/\s/g, '').toLowerCase();   // 비교용: 띄어쓰기·대소문자 무시
const tagsOf = (q, kind) => (q?.tags || []).filter(t => String(t).startsWith(kind + ':')).map(t => normTag(String(t).slice(kind.length + 1))).filter(Boolean);
const withTags = (q, kind, list) => { const keep = (q?.tags || []).filter(t => !String(t).startsWith(kind + ':')), seen = new Set(), out = [];
  for (const t of list.map(normTag).filter(Boolean)) if (!seen.has(tagKey(t))) { seen.add(tagKey(t)); out.push(kind + ':' + t); }
  return [...keep, ...out]; };
/* 비슷한 문제 점수: 같은 과목이어야 하고, 같은 단원이나 같은 개념 태그가 하나는 있어야 해요.
   같은 단원 +3, 같은 개념 태그마다 +2, 같은 유형 태그마다 +2, 난이도 2칸 차이마다 −1. 태그가 없으면 단원만으로 골라요. */
function simScore(q, x) {
  if (!q || !x || x.id === q.id || x.subject !== q.subject) return null;
  const share = (a, b) => { const k = new Set(b.map(tagKey)); return a.filter(v => k.has(tagKey(v))).length; };
  const u = (x.units || []).filter(v => (q.units || []).includes(v)).length, c = share(tagsOf(x, '개념'), tagsOf(q, '개념')), t = share(tagsOf(x, '유형'), tagsOf(q, '유형'));
  if (!u && !c) return null;
  return (u ? 3 : 0) + 2 * c + 2 * t - Math.abs((x.level || 5) - (q.level || 5)) / 2;
}
const subjOptions = (sel, blank = '과목 고르기') => `<option value="">${esc(blank)}</option>` + SUBJECTS().map(s => `<option${s === sel ? ' selected' : ''}>${esc(s)}</option>`).join('');
/* 단원 번호: 과목·단원 메뉴 순서로 'Ⅰ-2 물질 양의 단위, 몰'처럼 (대단원 번호-그 안 순번) */
function unitNo(subject, name) {
  const k = curNorm(subject), e = (CUR || CURRICULUM_BASE).find(x => curNorm(x[0]) === k); if (!e) return '';
  for (const [maj, mins] of e[1]) { const i = mins.indexOf(name); if (i >= 0) { const r = (maj.match(/^\s*([^.\s]+)\s*\./) || [])[1] || ''; return r ? `${r}-${i + 1}` : String(i + 1); } }
  return '';
}
const unitLabel = (subject, name) => { const n = unitNo(subject, name); return n ? `${n} ${name}` : name; };
const unitsText = q => (q.units || []).map(u => unitLabel(q.subject, u)).join(', ');
const unitOptions = (subject, sel = []) => unitsOf(subject).map(u => `<option value="${esc(u.name)}"${sel.includes(u.name) ? ' selected' : ''}>${esc(unitLabel(subject, u.name))}</option>`).join('');
/* 여러 단원 고르기: 체크 목록 팝업 */
async function pickUnits(subject, cur = []) {
  const us = unitsOf(subject);
  if (!us.length) { toast('과목을 먼저 골라 주세요.'); return null; }
  const html = `<div style="max-height:50vh;overflow:auto;margin-top:8px">${us.map(u => `<label class="chk" style="display:flex;padding:4px 0"><input type="checkbox" name="u" value="${esc(u.name)}"${cur.includes(u.name) ? ' checked' : ''}> <span class="dim">${esc(u.major.replace(/^([^.]*)\..*/, '$1'))}</span> ${esc(u.name)}</label>`).join('')}</div>`;
  const fd = await dialog({ title: `${subject} 단원 고르기`, html, ok: '고르기' });
  return fd ? fd.getAll('u') : null;
}

/* ---------- 로그인 ---------- */
let ME = null;
const isAdmin = () => ME?.role === 'admin';
const jwt = async () => (await sb.auth.getSession()).data.session?.access_token || '';

/* ---------- 파일은 Drive에만, DB엔 주소만 (정서진 2026-12-18) ----------
   api 서버(/files)가 학원 계정 Drive 'DB 파일/문제 DB/<과목>/그림|한글'에 올리고 주소(https://…/files/<id>)를 돌려줘요.
   그림 칸(img·sol_img·typed.figs)에는 그 주소를 넣어요. <img src>는 그대로 보여요. */
const FILE_MIME = /^image\/(png|jpeg|webp|gif)$/;
const extOf = m => ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'application/hwp+zip': 'hwpx' }[m] || 'bin');
async function putFile({ data, mime, name, subject, type = '그림', kind = 'bank' }) {
  const r = await fetch(SUPABASE_URL + '/files', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await jwt()}` }, body: JSON.stringify({ kind, data, mime, name: `${name}.${extOf(mime)}`, subject, type }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.error || `Drive에 파일을 올리지 못했어요 (${r.status})`);
  return j.url;
}
/* data: 그림이면 Drive에 올리고 주소로 바꿔요. 이미 주소면 그대로 */
async function offloadImg(u, name, subject) {
  let p = dataUrlParts(u); if (!p) return u;
  if (!FILE_MIME.test(p.mime)) p = dataUrlParts((await urlToCanvas(u)).toDataURL('image/png'));
  return putFile({ data: p.data, mime: p.mime, name, subject });
}
/* 저장하기 전에 줄의 그림(img·sol_img·typed.figs)을 모두 Drive 주소로 바꿔요 */
async function offloadRow(row, { code, subject } = {}) {
  const base = String(code || row.code || '문제').replace(/[\\/:*?"<>|]/g, '_');
  subject = row.subject ?? subject;
  for (const [col, label] of [['img', '문제'], ['sol_img', '해설']]) if (row[col]) row[col] = await offloadImg(row[col], `${base}_${label}`, subject);
  if (Array.isArray(row.typed?.figs) && row.typed.figs.some(f => dataUrlParts(f?.orig) || dataUrlParts(f?.gen))) {
    const figs = row.typed.figs.map(f => ({ ...f }));
    for (let i = 0; i < figs.length; i++) for (const k of ['orig', 'gen']) if (figs[i][k]) figs[i][k] = await offloadImg(figs[i][k], `${base}_그림${i + 1}_${k === 'gen' ? '다시그림' : '원본'}`, subject);
    row.typed = { ...row.typed, figs };
  }
  return row;
}
const hasDataImg = row => ['img', 'sol_img'].some(c => dataUrlParts(row[c])) || (row.typed?.figs || []).some(f => dataUrlParts(f?.orig) || dataUrlParts(f?.gen));
/* 주소로 된 그림을 data: 로 (한글 만들기·AI에 넣을 때) */
async function asDataUrl(u) {
  if (!u || String(u).startsWith('data:')) return u;
  const r = await fetch(u); if (!r.ok) throw new Error(`그림을 받지 못했어요 (${r.status})`);
  const b = await r.blob();
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
}
function showGate(msg = '') {
  if (!msg && $('#lf')) return;   // 이미 로그인 화면이면 넣던 번호를 지우지 않아요
  ROUTE_SEQ++;   // 그리던 화면은 그만둬요
  document.body.innerHTML = `<div class="gate"><div class="card">
    <p class="eyebrow">5CIENCE</p><h1>문제은행</h1><p class="lead" style="font-size:var(--qb-text-body-sm)">운영실과 같은 휴대폰 번호·비밀번호로 로그인해요.</p>
    <form id="lf" novalidate>
      <label class="f">휴대폰 번호<input id="ph" type="tel" inputmode="numeric" placeholder="010-0000-0000" maxlength="13" autocomplete="username"></label>
      <label class="f">비밀번호<input id="pw" type="password" autocomplete="current-password"></label>
      <button class="btn solid wide" id="go" style="height:44px">로그인</button>
      <p class="msg bad" id="err" role="alert">${esc(msg)}</p>
    </form></div></div>`;
  const ph = $('#ph'), pw = $('#pw'), err = $('#err');
  ph.addEventListener('input', () => { const d = digits(ph.value).slice(0, 11); ph.value = d.length < 4 ? d : d.length < 8 ? d.slice(0, 3) + '-' + d.slice(3) : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`; });
  $('#lf').addEventListener('submit', async e => {
    e.preventDefault(); const d = digits(ph.value);
    if (!/^01\d{8,9}$/.test(d)) { err.textContent = '010으로 시작하는 번호를 넣어 주세요.'; return ph.focus(); }
    if (!pw.value) { err.textContent = '비밀번호를 넣어 주세요.'; return pw.focus(); }
    $('#go').disabled = true; $('#go').textContent = '확인 중…';
    const { error } = await sb.auth.signInWithPassword({ email: `${d}@${LOGIN_DOMAIN}`, password: pw.value }).catch(e => ({ error: e }));
    if (error) { err.textContent = /ban/i.test(error.message) ? '꺼진 계정이에요.' : netErr(error) ? '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.' : '번호나 비밀번호가 맞지 않아요.'; $('#go').disabled = false; $('#go').textContent = '로그인'; }
  });
  ph.focus();
}
/* 계정 확인 (2026-12-27 다시 만듦, 정서진 "이거 왜 이렇게 나오냐고")
   예전엔 켤 때 확인이 세 번 한꺼번에 돌았고, 하나만 실패해도 로그아웃하면서 다른 하나가 로그인된 것처럼 화면을 그렸어요. 이제는
   - 한 번에 하나만 확인해요. 도는 동안 또 불리면 끝난 뒤 한 번 더 봐요.
   - 잠깐 안 되는 것(인터넷·서버 오류·401)은 로그인을 그대로 두고 화면을 막은 채 다시 확인해요.
   - 로그아웃은 진짜 없는 계정(PGRST116)·꺼진 계정·첫 비밀번호, 그리고 로그인 서버가 '끝난 로그인'이라고 할 때만 해요.
   - ME는 모든 확인(선생님인지까지)이 끝난 뒤에만 채워요. 로그인이 없으면 언제나 로그인 화면이에요. */
let AUTH_GEN = 0;   // 로그아웃될 때마다 +1. 그 전에 시작한 확인은 버려요
let BOOT_RUN = -1, BOOT_SEQ = 0, BOOT_AGAIN = false, BOOT_FAILS = 0, BOOT_T = 0, GATE_MSG = '', LEAVING = false;
const BOOT_WAIT = [500, 1000, 2000, 4000, 8000, 15000];
const netErr = e => !!e && (e.name === 'AuthRetryableFetchError' || e.name === 'TypeError' || e.status === 0 || e.status >= 500);   // 로그인 서버에 못 닿음(로그인이 끝난 게 아님)
const noFunc = e => ['PGRST202', '42883'].includes(e?.code);   // 서버에 아직 없는 함수
async function boot() {
  if (document.readyState === 'loading') return;   // 화면 파일을 다 읽은 뒤(DOMContentLoaded)에 시작해요
  const gen = AUTH_GEN;
  if (BOOT_RUN === gen) { BOOT_AGAIN = true; return; }
  const seq = ++BOOT_SEQ; BOOT_RUN = gen; BOOT_AGAIN = false; clearTimeout(BOOT_T);
  let next = 'retry', T = 0;
  try {   // 답이 안 오고 매달려 있으면 10초(다음엔 20초·30초) 뒤 다시 물어봐요
    next = await Promise.race([bootCheck(() => gen === AUTH_GEN && seq === BOOT_SEQ), new Promise(r => { T = setTimeout(() => r('slow'), Math.min(30e3, 10e3 * (BOOT_FAILS + 1))); })]);
  } catch (e) { if (gen === AUTH_GEN) ME = null; console.warn('계정 확인 실패', e); }
  clearTimeout(T);
  if (gen !== AUTH_GEN) return;   // 그사이 로그아웃됨: 새 확인이 이미 돌아요
  BOOT_RUN = -1;
  if (next === 'retry' || next === 'slow') {
    BOOT_FAILS++; showHold(BOOT_FAILS, next === 'slow' || navigator.onLine === false);
    BOOT_T = setTimeout(boot, BOOT_WAIT[Math.min(BOOT_FAILS, BOOT_WAIT.length) - 1]); return;
  }
  BOOT_FAILS = 0;
  if (BOOT_AGAIN) boot();
}
/* still(): 이 확인이 아직 쓸모 있는지(그사이 로그아웃되거나 새 확인이 시작되면 false) */
async function bootCheck(still) {
  const { data, error } = await sb.auth.getSession(); if (!still()) return;
  const s = data?.session;
  if (!s) {
    if (netErr(error)) return ME ? 'ok' : 'retry';   // 로그인은 남아 있는데 지금 서버에 못 닿아요
    ME = null; showGate(GATE_MSG); GATE_MSG = ''; return 'gate';
  }
  if (ME && ME.id === s.user.id) return 'ok';
  ME = null;
  const pr = await sb.from('profiles').select('id, name, role, active, phone').eq('id', s.user.id).single(); if (!still()) return;
  if (pr.error && pr.error.code !== 'PGRST116') return (pr.status === 401 && BOOT_FAILS >= 2 && await sessionDead(still)) ? leave('로그인이 풀렸어요. 다시 로그인해 주세요.') : 'retry';
  const me = pr.data;
  if (!me) return leave('계정 정보를 찾지 못했어요.');
  if (!me.active || !['admin', 'ta'].includes(me.role)) return leave('쓸 수 없는 계정이에요.');
  const ch = await sb.rpc('must_change_initial_password'); if (!still()) return;
  if (ch.error && !noFunc(ch.error)) return 'retry';
  if (ch.data === true) return leave('처음 로그인이에요. 운영실 앱에서 비밀번호를 먼저 바꿔 주세요.');
  const mt = await sb.rpc('is_materials_teacher'); if (!still()) return;
  if (mt.error && !noFunc(mt.error)) return 'retry';   // 모르는 채로 들어가면 Drive 칸이 말없이 사라져요
  await curLoad(); if (!still()) return;
  ME = { ...me, teacher: mt.data === true };
  shell(); return 'ok';
}
/* 로그아웃하고 로그인 화면으로. 로그인 화면은 SIGNED_OUT 이 그리고, 혹시 안 오면 여기서 그려요 */
async function leave(msg = '') {
  GATE_MSG = msg; LEAVING = true; const gen = AUTH_GEN;
  try { await sb.auth.signOut({ scope: 'local' }); } catch (e) { console.warn('로그아웃 실패', e); }
  LEAVING = false; if (gen === AUTH_GEN) signedOut(true);
}
function signedOut(leaving = LEAVING) {
  AUTH_GEN++; ME = null; BOOT_FAILS = 0; clearTimeout(BOOT_T);
  if (!leaving && !GATE_MSG) GATE_MSG = '로그인이 풀렸어요. 다시 로그인해 주세요.';
  boot();
}
/* 로그인 서버에 직접 물어봐요: 정말 끝난 로그인이면 true, 살아 있거나 지금 알 수 없으면 false */
async function sessionDead(still) {
  const { data, error } = await sb.auth.getUser().catch(e => ({ error: e }));
  return still() && !data?.user && !!error && !netErr(error) && error.status !== 429;
}
/* 쓰는 중에 서버가 로그인을 안 받아 주면(401) 정말 끝났는지 확인하고, 끝났을 때만 로그인 화면으로 가요. 30초에 한 번까지 */
let DOUBT_AT = 0;
async function sessionDoubt() {
  if (!ME || Date.now() - DOUBT_AT < 30e3) return; DOUBT_AT = Date.now();
  const gen = AUTH_GEN, still = () => gen === AUTH_GEN && !!ME;
  const { data, error } = await sb.auth.getSession(); if (!still()) return;
  if (!data?.session ? !netErr(error) : await sessionDead(still)) leave('로그인이 풀렸어요. 다시 로그인해 주세요.');
}
/* 확인이 안 될 때 화면을 막고 보여 줘요. 첫 번째 실패는 거의 바로 풀려서 '불러오는 중'만 보여요 */
function showHold(n, slow) {
  ROUTE_SEQ++;
  document.body.innerHTML = `<div class="gate"><div class="card">
    <p class="eyebrow">5CIENCE</p><h1>문제은행</h1><p class="lead" id="hold" role="status" style="font-size:var(--qb-text-body-sm)">${n < 2 && !slow ? '불러오는 중…' : '서버에 연결하고 있어요. 로그인은 그대로예요. 연결되면 저절로 열려요.'}</p>
    ${n < 4 ? '' : `<p class="msg">오래 걸리면 인터넷 연결을 확인해 주세요.</p><div class="bar" style="margin-top:12px"><button class="btn solid" id="hretry">지금 다시 확인</button><button class="btn" id="hout">다시 로그인하기</button></div>`}
  </div></div>`;
  $('#hretry')?.addEventListener('click', e => { e.target.disabled = true; boot(); });
  $('#hout')?.addEventListener('click', e => { e.target.disabled = true; leave(); });
}
sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') signedOut(); else boot(); });
window.addEventListener('online', () => { if (!ME && BOOT_FAILS) boot(); });

/* ---------- 화면 틀·메뉴 ---------- */
const NAV = [
  ['home', '', '홈'],
  ['add', '문제 넣기', 'PDF로 문제 올리기'],
  ['import', '문제 넣기', '기존 한글 문제 옮기기'],
  ['review', '문제 넣기', '확인 기다리는 문제'],
  ['search', '문제 쓰기', '문제 찾기'],
  ['paper', '문제 쓰기', '시험지 만들기'],
  ['variant', '문제 쓰기', '변형 문제 만들기'],
  ['wrong', '문제 쓰기', '오답노트'],
  ['guide', '문제 쓰기', '학습 가이드'],
  ['book', '문제 쓰기', '교재 작업용 꺼내기'],
  ['settings', '', '설정'],
];
const VIEWS = {};
let ROUTE_SEQ = 0;
const live = () => { const s = ROUTE_SEQ; return () => s === ROUTE_SEQ; };
function shell() {
  document.body.innerHTML = `<div class="shell"><nav class="nav" aria-label="메뉴">
    <div class="brand"><i>Q</i>문제은행</div><div id="navl"></div><div class="grow"></div>
    <div class="me"><span><b>${esc(ME.name || '')}</b> · ${ME.role === 'admin' ? '선생님' : '조교'}</span><span class="faint">v${esc(BANK_VERSION)} <span id="upd"></span></span>
      <div class="row"><button class="btn sm" id="theme">${PREF.theme === 'dark' ? '밝게' : '어둡게'}</button><button class="btn sm" id="logout">로그아웃</button></div>
      <button class="btn sm" id="report" title="지금 화면 사진과 오류 기록을 관리자에게 보내요">⚑ 문제 보내기</button></div>
  </nav><main class="main" id="main"></main></div>`;
  $('#logout').onclick = () => leave();
  // 문제 보내기(shared/problem-report.js, DB 052): 받은 문제는 운영실 '받은 문제'에서 관리자만 봐요
  window.ProblemReport?.setup({ app: 'bank', sb, toast, version: () => BANK_VERSION });
  $('#report').onclick = () => window.ProblemReport ? ProblemReport.open() : toast('문제 보내기를 불러오지 못했어요.');
  $('#theme').onclick = e => { PREF.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; savePref(); applyTheme(); e.target.textContent = PREF.theme === 'dark' ? '밝게' : '어둡게'; };
  route(); checkUpdate(); if (!window.__UPD_T) window.__UPD_T = setInterval(checkUpdate, 10 * 60e3); setTimeout(() => resumeTyping().catch(e => console.warn('이어하기 실패', e)), 3000); if (ME.teacher) setTimeout(() => driveSyncQuiet(), 4000);
}
function drawNav(k) {
  let g = null, h = '';
  for (const [key, grp, name] of NAV) {
    if (grp !== g) { if (grp) h += `<h6>${esc(grp)}</h6>`; g = grp; }
    const badge = key === 'review' && (NAV_BADGE.review || NAV_BADGE.shared) ? `${NAV_BADGE.shared ? `<span class="n sh" title="공통 검수">공통 ${NAV_BADGE.shared}</span>` : ''}${NAV_BADGE.review ? `<span class="n"${NAV_BADGE.shared ? ' style="margin-left:6px"' : ''}>${NAV_BADGE.review}</span>` : ''}` : key === 'paper' && PAPER.items.length ? `<span class="n">${PAPER.items.length}</span>` : '';
    h += `<a href="#${key}" class="${key === k ? 'on' : ''}">${esc(name)}${badge}</a>`;
  }
  const nl = $('#navl'); if (nl) nl.innerHTML = h;
}
const NAV_BADGE = { review: 0, shared: 0 };
async function refreshBadge() { const [r, sh] = await Promise.all([sb.from('bank_questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'), sb.from('bank_questions').select('id', { count: 'exact', head: true }).not('shared', 'is', null)]); if (!sh.error) NAV_BADGE.shared = sh.count || 0; if (!r.error) { NAV_BADGE.review = r.count || 0; drawNav(curKey()); } }
const curKey = () => (location.hash.slice(1).split('/')[0] || 'home');
function route() {
  if (!ME) return;
  ROUTE_SEQ++;
  const [k, ...sub] = location.hash.slice(1).split('/');
  const key = VIEWS[k] ? k : 'home';
  drawNav(key);
  const main = $('#main'); main.scrollTop = 0;
  main.innerHTML = '<div class="wrap"><p class="empty">불러오는 중…</p></div>';
  Promise.resolve(VIEWS[key](main, sub.map(decodeURIComponent))).catch(e => { console.error(e); main.innerHTML = `<div class="wrap"><div class="card"><h3>화면을 열지 못했어요</h3><p class="msg bad">${esc(e.message || e)}</p></div></div>`; });
  refreshBadge();
}
window.addEventListener('hashchange', route);
const head = (eyebrow, title, lead = '') => `<header class="head"><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</header>`;

/* ---------- 모든 줄 받기 (1000줄 넘게) ---------- */
async function fetchAll(make, page = 1000) {
  const out = []; for (let i = 0; ; i += page) { const r = await make().range(i, i + page - 1); if (r.error) throw r.error; out.push(...(r.data || [])); if ((r.data || []).length < page) return out; }
}

/* ---------- 업데이트 ---------- */
/* 켜 둔 채로도 새 버전을 알아요(정서진 12-13 '앱 안 꺼도 업데이트 뜨게'): 10분마다 + 창으로 돌아올 때(3분에 한 번까지).
   새 버전을 처음 찾으면 알림을 한 번 띄워요. 설치는 사람이 누를 때만(타이핑 중 저절로 다시 켜지지 않게). */
let UPD_AT = 0, UPD_SEEN = '';
const updSoon = () => { if (Date.now() - UPD_AT > 3 * 60e3) checkUpdate(); };
window.addEventListener('focus', updSoon); document.addEventListener('visibilitychange', () => { if (!document.hidden) updSoon(); });
async function checkUpdate() {
  if (!DESK || !ME) return; UPD_AT = Date.now();
  try { const u = await invoke('app_update_check'); if (!u) return;
    if (UPD_SEEN !== u.version) { UPD_SEEN = u.version; toast(`새 버전 v${u.version}이 나왔어요. 왼쪽 아래 'v${u.version} 설치'를 눌러 주세요.`, 9000); }
    const el = $('#upd'); el.innerHTML = `<button class="btn sm solid" style="height:22px">v${esc(u.version)} 설치</button>`;
    el.querySelector('button').onclick = async () => { if (await dialog({ title: `새 버전 v${u.version}`, text: (u.notes || '').trim() + '\n\n설치가 끝나면 프로그램이 다시 켜져요.', ok: '지금 설치' })) { toast('내려받는 중이에요…', 8000); try { await invoke('app_update_install'); } catch (e) { await updateFailed(u.version, String(e?.message || e)); } } };
  } catch {}
}
/* 스스로 업데이트하지 못했을 때(정서진 12-25: 맥에서 암호를 넣어도 실패): 이유를 보여 주고 설치 파일을 바로 받게 해요. 받아서 덮어쓰는 건 늘 돼요 */
async function updateFailed(v, why) {
  const mac = /Mac/i.test(navigator.platform || ''), how = mac ? `아래 버튼으로 설치 파일을 받아 직접 바꿀 수 있어요.\n1. 문제은행을 꺼요.\n2. 받은 파일을 열고 5CIENCE-Bank를 '응용 프로그램' 폴더로 끌어다 놓은 뒤 '대치'를 눌러요.\n3. '응용 프로그램' 폴더에서 5CIENCE-Bank를 열어요. 열 수 없다고 나오면 시스템 설정 → 개인정보 보호 및 보안에서 '그래도 열기'를 눌러요.` : '아래 버튼으로 설치 파일을 받아 실행하면 새 버전으로 바뀌어요.';
  if (!await dialog({ title: '스스로 업데이트하지 못했어요', text: `${why}\n\n${how}`, ok: '설치 파일 받기', cancel: '닫기' })) return;
  try { await invoke('open_external', { url: `https://github.com/seojin080429-crypto/5sciecnJ/releases/download/bank-v${v}/5CIENCE-Bank_${v}_${mac ? 'universal.dmg' : 'x64-setup.exe'}` }); toast('브라우저에서 설치 파일을 받고 있어요.', 5000); } catch (e) { toast(String(e?.message || e), 5000); }
}

/* ---------- 파일 고르기 (설치형: PC 창, 웹: input) ---------- */
async function pickFiles(kind) {
  if (DESK) { const l = await invoke('pick_files', { kind }); return l.map(f => new File([b64.toBytes(f.data)], f.name, { type: /\.pdf$/i.test(f.name) ? 'application/pdf' : /\.(png|jpe?g|webp)$/i.test(f.name) ? 'image/' + f.name.split('.').pop().toLowerCase().replace('jpg', 'jpeg') : 'application/octet-stream' })); }
  return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = kind === 'hwp' ? '.hwp,.hwpx' : 'application/pdf,image/*'; i.onchange = () => res([...i.files]); i.click(); });
}
async function saveFile(name, bytes) {
  if (DESK) return invoke('save_file', { name, data: b64.fromBytes(bytes) });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}

document.addEventListener('DOMContentLoaded', () => boot());
