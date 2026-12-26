// AI 연결: 타이핑(Gemini) → 검수(Codex·Claude) / 변형 문제 / 그림 다시 그리기(AI 프로그램이 SVG로 다시 그림, API 키 없음)
// PC에 로그인된 프로그램을 앱(Rust)이 빈 임시 폴더에서 실행하고 답 글만 받아요.
'use strict';
const AI_NAME = { gemini: 'Gemini', codex: 'ChatGPT(Codex)', claude: 'Claude' };
let AI_TOOLS = null;
async function aiDetect(force) {
  if (AI_TOOLS && !force) return AI_TOOLS;
  if (!DESK) return AI_TOOLS = [];
  try { AI_TOOLS = await invoke('ai_detect'); } catch { AI_TOOLS = []; }
  return AI_TOOLS;
}
const aiHas = id => !!(AI_TOOLS || []).find(t => t.id === id && t.found);
/* 로그인이 안 된(인증 실패한) AI는 이번에 켜 있는 동안 빼고, 로그인된 다른 AI가 대신해요. 설정의 로그인·다시 찾기·시험 실행에서 다시 풀려요. */
const AI_LOGIN = new Set(), AI_RETRIED = new Set();
/* 로그인 표시(설정 화면): 이 PC에 마지막으로 확인한 상태를 기억해요 {tool: {state:'in'|'out'|'unknown', detail, at}} */
const AUTH_KEY = '5cience-bank-ai-auth';
const AI_AUTH = (() => { try { return JSON.parse(localStorage.getItem(AUTH_KEY)) || {}; } catch { return {}; } })();
function authSet(tool, state, detail) { const old = AI_AUTH[tool]; AI_AUTH[tool] = { state, detail: detail ?? (state === 'in' ? old?.detail : null) ?? null, at: Date.now() }; try { localStorage.setItem(AUTH_KEY, JSON.stringify(AI_AUTH)); } catch {} }
async function aiAuthCheck(tool) {
  if (!DESK) return null;
  try { const r = await invoke('ai_auth', { tool }); authSet(tool, r.state, r.detail); if (r.state === 'in') aiLoginReset(tool); return AI_AUTH[tool]; }
  catch { return AI_AUTH[tool] || null; }
}
/* 사용량 한도: 한도에 걸린 AI는 풀릴 때까지(모르면 1시간) 빼고 다른 AI가 이어받아요. {tool: {until(ms), text}} */
const QUOTA_KEY = '5cience-bank-ai-quota';
const AI_QUOTA = (() => { try { return JSON.parse(localStorage.getItem(QUOTA_KEY)) || {}; } catch { return {}; } })();
const isQuotaErr = m => /usage limit|rate.?limit|quota|limit (reached|exceeded)|hit (your|the) .*limit|resource.?exhausted|too many requests|\b429\b|exceeded .*(limit|usage)|out of (credits|usage)|사용량|한도/i.test(String(m || ''));
function quotaUntil(m) {
  const t = String(m || ''), now = Date.now();
  let r = t.match(/(?:try again|resets?|reset|available again)[^0-9]{0,20}in\s+(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?)?)?)?/i);
  if (r && (r[1] || r[2])) return now + ((+r[1] || 0) * 60 + (+r[2] || 0)) * 60000;
  r = t.match(/(?:at|until)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (r) { const d = new Date(); let h = +r[1] % 24; if (r[3]) h = (h % 12) + (/pm/i.test(r[3]) ? 12 : 0); d.setHours(h, +r[2] || 0, 0, 0); if (d.getTime() <= now) d.setDate(d.getDate() + 1); return d.getTime(); }
  r = t.match(/(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)/); if (r && !isNaN(Date.parse(r[1]))) return Date.parse(r[1]);
  return now + 3600000;
}
const quotaOn = id => { const q = AI_QUOTA[id]; if (!q) return false; if (q.until <= Date.now()) { delete AI_QUOTA[id]; try { localStorage.setItem(QUOTA_KEY, JSON.stringify(AI_QUOTA)); } catch {} return false; } return true; };
const hm = ms => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const quotaMsg = id => `${AI_NAME[id] || id} 사용량 초과(${hm(AI_QUOTA[id]?.until || Date.now())}쯤 풀림)`;
function quotaSet(tool, m) { AI_QUOTA[tool] = { until: quotaUntil(m), text: String(m).slice(0, 200) }; try { localStorage.setItem(QUOTA_KEY, JSON.stringify(AI_QUOTA)); } catch {} }
const aiReady = id => aiHas(id) && !AI_LOGIN.has(id) && !quotaOn(id);
/* 다른 AI가 이어받는 순서(정서진 12-12: Claude → ChatGPT → Gemini) */
const AI_FALLBACK = ['claude', 'codex', 'gemini'];
const isAuthErr = m => /authenticat|unauthori[sz]ed|not (logged|signed) in|log ?in|sign ?in|credential|oauth|api key|401|로그인/i.test(String(m || ''));
const loginMsg = tool => `${AI_NAME[tool] || tool}에 로그인해 주세요(설정 → ${AI_NAME[tool] || tool} 옆 '로그인'). 로그인이 안 돼 있어서 답을 받지 못했어요.`;
// Gemini(agy)는 동시에 두 개를 띄우면 인증이 꼬이는 경우가 있어 하나씩 돌려요.
const AI_LOCK = {};
async function aiRun(tool, prompt, images = [], timeoutS = 420) {
  if (AI_LOGIN.has(tool)) { const e = new Error(loginMsg(tool)); e.login = true; throw e; }
  if (quotaOn(tool)) { const e = new Error(quotaMsg(tool)); e.quota = true; throw e; }
  const prev = tool === 'gemini' ? AI_LOCK[tool] || Promise.resolve() : Promise.resolve();
  let done; const mine = new Promise(r => { done = r; }); if (tool === 'gemini') AI_LOCK[tool] = prev.then(() => mine);
  await prev;
  try {
    const r = await invoke('ai_run', { tool, prompt, images, timeoutS, model: PREF.models[tool] || null });
    AI_RETRIED.add(tool);   // 한 번이라도 됐으면 로그인은 된 것
    if (AI_AUTH[tool]?.state !== 'in') authSet(tool, 'in');
    return r.text;
  } catch (e) {
    const m = String(e?.message || e);
    if (isQuotaErr(m)) { quotaSet(tool, m); const err = new Error(quotaMsg(tool)); err.quota = true; throw err; }
    if (!isAuthErr(m)) throw e instanceof Error ? e : new Error(m);
    if (!AI_RETRIED.has(tool)) { AI_RETRIED.add(tool); done(); return aiRun(tool, prompt, images, timeoutS); }   // 인증이 가끔 한 번 꼬이는 경우가 있어 한 번만 다시
    AI_LOGIN.add(tool); authSet(tool, 'out');
    const err = new Error(loginMsg(tool)); err.login = true; throw err;
  } finally { done(); }
}
function aiLoginReset(tool) { if (tool) { AI_LOGIN.delete(tool); AI_RETRIED.delete(tool); } else { AI_LOGIN.clear(); AI_RETRIED.clear(); } }
/* 답 글에서 JSON 꺼내기 (```json … ``` 이나 앞뒤 설명이 붙어도) */
function aiJson(text) {
  let t = String(text || '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (fence) t = fence[1].trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('AI 답에서 결과(JSON)를 찾지 못했어요');
  const raw = t.slice(a, b + 1);
  try { return JSON.parse(raw); } catch (e) {
    // 수식 속 역슬래시·줄바꿈 때문에 깨지는 경우 한 번 고쳐 봐요
    try { return JSON.parse(raw.replace(/\\(?!["\\/bfnrtu])/g, '\\\\').replace(/[\u0000-\u001f]/g, c => c === '\n' ? '\\n' : c === '\t' ? '\\t' : '')); } catch { throw new Error('AI 답(JSON)을 읽지 못했어요'); }
  }
}
const canvasB64 = (c, type = 'image/png', q) => c.toDataURL(type, q).split(',')[1];
async function urlToCanvas(url) { const im = new Image(); if (/^https?:/.test(url || '')) im.crossOrigin = 'anonymous'; im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0); return c; }
async function urlToPngB64(url) { return canvasB64(await urlToCanvas(url)); }

const EQ_RULES = `[한글 수식 규칙] 수식·화학식·단위의 위/아래 첨자·분수·그리스 문자는 모두 $ $ 사이에 '한글(HWP) 수식 편집기 문법'으로 써요. LaTeX 문법(\\frac, \\alpha, \\rightarrow)은 쓰지 마세요.
- 분수 {a} over {b}, 위첨자 x ^{2}, 아래첨자 x _{2}, 제곱근 sqrt {2}, 곱하기 TIMES, 가운데 점 cdot, 화살표 ->, 가역 반응 EXARROW, 도 DEG, ± +-, 그리스 문자 alpha beta DELTA theta lambda
- 화학식은 rm 으로 똑바로 세워요: $rm H _{2} O$, $rm CO _{2}$, $rm Fe ^{3+}$, $rm 2H _{2} + O _{2} -> 2H _{2} O$
- 단위: $rm mol/L$, $10 ^{-3} rm M$ 처럼. 띄어쓰기는 ~ 또는 \` 로.
- 그냥 숫자·한글 낱말은 $ 밖에 써요. 수식 안에 한글을 넣지 마세요.`;

/* 모든 AI는 한국 고등학교 교육과정(교과서) 범위 안에서 풀고 설명해요 (정서진 12-11) */
const SCOPE = `[풀이 기준] 한국 고등학교 교육과정(2022 개정 교과서) 범위 안에서만 풀고 판단해. 교과서에서 배우는 개념·모형·근삿값(예: 전자쌍 반발 이론으로 PCl₃ 결합각 약 107°)을 기준으로 하고, 대학 과정 지식·실험 측정값·최신 연구로 교과서 내용을 고치거나 지적하지 마.`;

/* 난이도 1~9 기준 (준석쌤 12-26 확인: 6 = 중상, 7부터 상, 상은 50문제에 3문제쯤). 사람이 정한 값이 있으면 그 값이 먼저예요 */
const LEVEL_RULE = `difficulty 는 1~9 숫자(하 1~3, 중 4~6, 상 7~9). 그 단원을 막 배운 보통 고등학생이 시험에서 푼다고 보고, <보기> 문제는 가장 어려운 보기로 정해. 글이 길다고 올리지 마.
 1 외운 사실 하나로 바로 고름 / 2 책에 나오는 사실 여러 개 확인 / 3 설명이나 실험 결과를 보고 무엇인지 알아보면 끝
 4 개념·공식을 한 번 써먹음 / 5 개념 두세 개를 잇거나 계산을 두 번쯤 이어서 함 / 6 없는 값을 하나 구하면 끝나거나, 늘 하는 순서로 계산을 세 번 이상 이어서 함
 7 어디서 시작할지 스스로 찾아 없는 값을 알아낸 뒤 그 값으로 한 번 더 계산 / 8 모르는 것이 두 개 이상 얽혀 있거나 경우를 나눠 찾음 / 9 8처럼 풀면서 조건과 계산까지 긺
 7 이상은 드물어. 6과 7 사이에서 헷갈리면 6.`;

function typingPrompt({ subject, units, hasSol, wb, blue, hint }) {
  const solTxt = blue ? ' img2.png 는 같은 문제의 해설판이야: 파란색 글씨가 정답 표시(✓, ○/×, 고친 말)와 해설이야. 파란 글씨는 본문·선택지에 넣지 말고 answer·explain 에만 써.' : hasSol ? ' img2.png 는 그 문제의 해설(정답 포함)이야.' : '';
  return `너는 한국 고등학교 과학 ${wb ? '내신 문제집' : '시험'} 문제를 한글(HWP) 파일로 옮겨 치는 타이핑 담당이야.
첨부한 그림 img1.png 는 ${wb ? '문제집' : '시험'} 문제 하나야.${solTxt}
글자 하나도 바꾸거나 빠뜨리지 말고 그대로 옮겨. 문제 번호는 빼. 로고·출판사 이름·쪽 번호·워터마크는 빼.

${EQ_RULES}

[그림·표] 그래프·실험 장치·모형 그림·자료 표는 직접 치지 말고 그림으로 둬. 본문에서 그 자리에 [[그림1]], [[그림2]] 처럼 써.
figures 에 각 그림의 위치(bbox: img1 기준 0~1000 비율 좌표 [왼쪽, 위, 오른쪽, 아래])와 짧은 설명을 넣어.
[<보기>] <보기> 상자는 "<보기>" 한 줄 뒤에 ㄱ. ㄴ. ㄷ. 줄을 그대로 써.
[보기 선택지] ①~⑤ 선택지는 choices 배열에 번호 없이 넣어. 서술형·단답형이면 choices 는 [] 이고 kind 는 "sa".
[표로 된 선지] ①~⑤ 가 표이거나, 위에 열 제목(㉠ ㉡, (가) (나), A B C 등)이 있고 아래에 칸을 맞춰 늘어놓은 선지면 빗금·쉼표로 이어 쓰지 말고 표로 옮겨. 그림으로 두지도, 제목을 본문에 쓰지도 마.
 choice_table 에 {"head":["열 제목", ...],"line":칸 테두리가 있으면 true, 제목 밑줄만 있으면 false} 를 넣고, choices 는 한 줄의 칸을 " | " 로 나눠 써. 예: 제목이 ㉠, ㉡ 이면 head ["㉠","㉡"], choices ["증가 | 감소", ...]. 제목은 choices 에 다시 쓰지 마. 표 선지가 아니면 choice_table 은 null.
[○× 소문항] "(1) … ( ) (2) … ( )"처럼 ○/×로 표시하는 소문항 묶음은 한 문제야. 소문항은 본문에 한 줄씩 그대로 쓰고(괄호 ( ) 는 빈칸으로), choices 는 [], kind 는 "ox", ox 에 소문항 순서대로 "O" 또는 "X"를 넣어(정답을 알 때만).
${hint?.section ? `[문제집 소제목] 이 문제는 '${hint.section}' 부분에 있어. 단원을 고를 때 참고해.` : ''}

과목: ${subject || '모름'}
${units && units.length ? `이 과목 단원 목록(이 중에서만 골라): ${units.join(' / ')}` : ''}

아래 JSON 하나만 답해. 다른 말은 쓰지 마.
{"stem":"본문(줄바꿈은 \\n)","choices":["①번 내용","②번 내용","③","④","⑤"],"choice_table":null,"kind":"mc","ox":[],"answer":"${hasSol ? '해설에 있는 정답(객관식은 번호 숫자, 복수 정답은 2|4)' : '모르면 빈 글'}","explain":"${hasSol ? '해설을 그대로 옮긴 글' : ''}","figures":[{"bbox":[0,0,1000,1000],"desc":"그림 설명"}],"units":["단원 이름"],"unit_reason":"그 단원을 고른 이유 한 줄","difficulty":5,"feature":"문제 특징 한 줄(무엇을 묻는지, 자료 해석·계산 등)"}
${LEVEL_RULE}${wb ? ' 번호 옆에 하·중·상 표시가 있으면 하=2, 중=5, 상=8.' : ''}
${SCOPE}${rulesText('typing')}`;
}

/* ---------- AI에게 피드백하기(정서진 12-12): 사람이 알려 준 규칙을 서버에 쌓아 지시에 넣어요 ---------- */
let AI_RULES = null, AI_RULES_AT = 0;
async function aiRulesLoad(force) {
  if (AI_RULES && !force && Date.now() - AI_RULES_AT < 5 * 60e3) return AI_RULES;
  try { const r = await sb.from('bank_ai_rules').select('id, scope, rule, created_name, created_at, created_by, example, active').eq('active', true).order('created_at').limit(80); if (!r.error) { AI_RULES = r.data || []; AI_RULES_AT = Date.now(); } }
  catch { /* 표가 아직 없으면(DB 061 전) 규칙 없이 */ }
  return AI_RULES || [];
}
const rulesText = scope => { const L = (AI_RULES || []).filter(r => r.scope === scope || r.scope === 'all').map(r => '- ' + String(r.rule).replace(/\s+/g, ' ').trim()); return L.length ? `\n[선생님이 알려 준 규칙 — 이전에 AI가 잘못 판단해서 사람이 고쳐 준 것이야. 꼭 지켜]\n${L.join('\n')}\n` : ''; };
const choiceJson = t => ({ choices: t.choices, ...(t.choice_table ? { choice_table: t.choice_table } : {}) });   // 표 선지면 열 제목도 같이 보내요
function reviewPrompt(typed) {
  const t = { stem: typed.stem, ...choiceJson(typed), answer: typed.answer, explain: typed.explain };
  return `너는 시험 문제 타이핑 검수 담당이야. img1.png 는 원본 문제${typed._hasSol ? ', img2.png 는 원본 해설' : ''}이고, 아래 JSON 은 다른 AI가 옮겨 친 결과야.
원본과 한 글자씩 비교해서 '옮겨 칠 때 틀린 곳'만 찾아. (빠진 글자·바뀐 숫자·틀린 수식·첨자·단위·화학식, 선택지 순서, 정답)
본문·선택지·해설은 원본에 적힌 대로면 내용이 맞는지 따지지 마(원본과 다르게 친 것만 지적).
정답은 ${typed._hasSol ? '원본 해설(img2)에 있는 정답과 같은지 보고' : '직접 풀어 보고'}, 다를 때만 answer 로 지적해. 정답은 번호 숫자로 써(③ 대신 3, 복수 정답 2|4).
${SCOPE}
수식은 $ $ 안 한글 수식 문법이야(분수 {a} over {b}, 첨자 ^{ } _{ }, rm 은 바로 선 글자). 문법 자체가 틀려도 알려 줘.
choice_table 이 있으면 표로 된 선지야: head 는 열 제목, choices 의 " | " 는 칸 구분이야. 칸 구분 기호와 표 모양은 지적하지 말고 칸 안의 글과 순서만 비교해.
[[그림N]] 자리는 그림이라 비교하지 마. 띄어쓰기·줄바꿈 차이는 무시해.
문항 번호와 공통 지문 표시([036~037], [3~4] 같은 묶음 번호)는 타이핑에서 일부러 빼(공통 지문은 문항마다 따로 붙여). 이런 번호가 없거나 다르다고 지적하지 마.
${rulesText('review')}
타이핑 결과:
${JSON.stringify(t, null, 1)}

아래 JSON 하나만 답해. 틀린 곳이 없으면 issues 는 [].
{"issues":[{"where":"stem|choice1~choice5|answer|explain","wrong":"잘못 친 부분","right":"원본대로 고친 글","why":"짧은 이유"}]}`;
}

function variantPrompt(q, { subject, units, how }) {
  const t = q.typed || {};
  return `너는 한국 고등학교 과학 문제 출제자야. 아래 원본 문제를 바탕으로 '변형 문제' 하나를 새로 만들어.
- 같은 개념·같은 난이도·같은 형식(객관식이면 5지선다)으로, 숫자·물질·상황·보기 내용을 바꿔서 원본과 다른 문제로.
- 정답이 하나로 딱 정해지게 하고, 풀이(해설)를 꼭 써.
- 원본 그림([[그림N]])을 그대로 쓸 수 있으면 같은 표시를 쓰고, 그림 내용을 바꿔야 하면 그림 표시를 빼고 글이나 표 설명으로 바꿔.
- 원본에 choice_table 이 있으면 선지가 표야(head = 열 제목, choices 의 " | " = 칸 구분). 변형도 같은 모양으로 choice_table 을 넣어.
- 출판사·학교 이름은 쓰지 마.
- ${SCOPE.replace(/^\[풀이 기준\] /, '')}
${how ? `- 선생님 요청: ${how}` : ''}

${EQ_RULES}

과목: ${subject || ''}${units && units.length ? `\n단원: ${units.join(', ')}` : ''}
원본 문제(JSON):
${JSON.stringify({ stem: t.stem, ...choiceJson(t), answer: t.answer || q.answer, explain: t.explain }, null, 1)}

아래 JSON 하나만 답해.
{"stem":"…","choices":["…","…","…","…","…"],"choice_table":null,"kind":"mc","answer":"3","explain":"풀이","feature":"무엇을 바꿨는지 한 줄","difficulty":5}
${LEVEL_RULE}${q.level ? ` 원본의 난이도는 ${q.level}이야.` : ''}`;
}

/* 그림 다시 그리기: AI 프로그램(CLI)이 그림을 보고 SVG 코드로 다시 그려요 → 앱이 PNG로 바꿔 한글 파일에 넣어요. */
function redrawPrompt(w, h) {
  return `img1.png is a figure cut from a Korean high-school science exam (${w}x${h} px).
Redraw it as clean vector art in a single SVG document.
Rules:
- Output ONLY the SVG code: start with <svg and end with </svg>. No explanation, no markdown fences.
- Print the SVG directly in your reply. Do NOT create, write or save any file (no write_file tool) and do not run commands.
- Use viewBox="0 0 ${w} ${h}" and width="${w}" height="${h}". Pure white background (<rect width="100%" height="100%" fill="#fff"/>), black lines and text; grey (#888/#ccc) only where the original uses shading.
- Keep every label, number, unit, symbol, axis, tick, arrow, and the exact layout, positions and proportions. Korean text stays Korean.
- Text: use <text> with font-family="Malgun Gothic, Apple SD Gothic Neo, sans-serif" and a font-size that matches the original.
- REMOVE everything that is not part of the science figure itself: logos, watermarks, publisher/academy/school/website names or URLs (e.g. ○○닷컴, .com), copyright or '무단 배포' notices, stamps, QR codes, page numbers, question numbers, decorative frames and stray scan noise. Leave plain white where they were; never redraw them.
- Do not add or invent anything. No <image>, <script>, <foreignObject>, external links or fonts.
- If the figure is a photograph or too detailed to redraw faithfully as vector art (photos, microscope images, realistic illustrations), output exactly NO_SVG instead.`;
}
const AI_DRAW_ORDER = ['gemini', 'claude', 'codex'];
const drawerTool = () => aiReady(PREF.drawer) ? PREF.drawer : AI_FALLBACK.find(aiReady);

/* AI가 준 SVG에서 위험하거나 바깥을 부르는 것 지우기 */
function svgClean(text) {
  const t = String(text || '');
  if (/^\s*`*\s*NO_SVG/i.test(t) || (/NO_SVG/.test(t) && !/<svg[\s>]/i.test(t))) { const e = new Error('사진 같은 그림이라 원본을 그대로 써요'); e.photo = true; throw e; }
  const a = t.search(/<svg[\s>]/i), b = t.toLowerCase().lastIndexOf('</svg>');
  if (a < 0 || b < a) throw new Error('AI 답에서 그림(SVG)을 찾지 못했어요');
  const doc = new DOMParser().parseFromString(t.slice(a, b + 6), 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) throw new Error('AI가 그린 그림(SVG)이 깨져 있어요');
  svg.querySelectorAll('script,foreignObject,iframe,image,use[href^="http"],a,animate,set,animateTransform,animateMotion').forEach(n => n.remove());
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const at of [...el.attributes]) {
      const n = at.name.toLowerCase(), v = at.value;
      if (n.startsWith('on')) el.removeAttribute(at.name);
      else if ((n === 'href' || n === 'xlink:href') && !v.startsWith('#')) el.removeAttribute(at.name);
      else if (/url\(\s*['"]?(?!#)/i.test(v)) el.removeAttribute(at.name);
    }
    if (el.nodeName.toLowerCase() === 'style') el.textContent = el.textContent.replace(/@import[^;]*;?/gi, '').replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, 'none');
  }
  if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return new XMLSerializer().serializeToString(svg);
}
/* SVG → PNG(data URL). 흰 바탕, 원본 픽셀 크기의 2배(최대 2400px) */
async function svgPng(svg, w, h) {
  const im = new Image();
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  try { await im.decode(); } catch { throw new Error('AI가 그린 그림(SVG)을 그리지 못했어요'); }
  const s = Math.min(2, 2400 / Math.max(w, h, 1));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

/* 검수 두 개 합치기: 같은 곳을 둘 다 지적 = 빨강, 하나만 = 노랑 */
function mergeReview(results, skipped = []) {
  const items = [], ran = results.filter(r => r.ok).map(r => r.tool), failed = results.filter(r => !r.ok).map(r => ({ tool: r.tool, error: r.error }));
  const norm = w => String(w || '').toLowerCase().replace(/\s/g, '').replace(/^choice(\d)$/, 'c$1');
  for (const r of results) if (r.ok) for (const it of r.issues) {
    const same = items.find(x => norm(x.where) === norm(it.where) && !x.by.includes(r.tool) && (sim(x.wrong, it.wrong) > .3 || !x.wrong || !it.wrong));
    if (same) { same.by.push(r.tool); same.alt = it; } else items.push({ ...it, by: [r.tool] });
  }
  items.forEach(x => { x.level = x.by.length >= 2 ? 'red' : 'yellow'; });
  const level = items.some(x => x.level === 'red') ? 'red' : items.length ? 'yellow' : ran.length ? 'ok' : 'none';
  const issuesBy = Object.fromEntries(results.filter(r => r.ok).map(r => [r.tool, r.issues.length]));
  return { level, items, ran, failed, skipped, issuesBy, at: new Date().toISOString() };
}
function sim(a, b) { a = String(a || '').replace(/\s/g, ''); b = String(b || '').replace(/\s/g, ''); if (!a || !b) return 0; if (a.includes(b) || b.includes(a)) return 1; const s = new Set(a); let c = 0; for (const ch of new Set(b)) if (s.has(ch)) c++; return c / Math.max(new Set(a).size, new Set(b).size); }

const skipWhy = id => !aiHas(id) ? '이 PC에 없음' : AI_LOGIN.has(id) ? '로그인 필요' : quotaOn(id) ? `사용량 초과, ${hm(AI_QUOTA[id].until)}쯤 풀림` : '';
async function aiReview(typed, images, onStep = () => {}) {
  await aiRulesLoad();
  // 고른 검수 AI 중 못 쓰는 것(로그인·사용량 초과)은 다른 AI가 대신해요(Claude → ChatGPT → Gemini)
  const want = PREF.reviewers, used = new Set();
  const skipped = PREF.reviewers.filter(id => !aiReady(id)).map(tool => ({ tool, why: skipWhy(tool) }));
  const sub = () => AI_FALLBACK.find(x => aiReady(x) && !used.has(x) && !PREF.reviewers.includes(x));
  const tools = PREF.reviewers.filter(aiReady); tools.forEach(x => used.add(x));
  for (let k = tools.length; k < Math.min(2, want.length); k++) { const s = sub(); if (!s) break; used.add(s); tools.push(s); }
  const one = async tool => {
    try { const j = aiJson(await aiRun(tool, reviewPrompt(typed), images)); return { tool, ok: true, issues: Array.isArray(j.issues) ? j.issues.slice(0, 30) : [] }; }
    catch (e) {
      if (e.quota || e.login) { skipped.push({ tool, why: skipWhy(tool) || String(e.message || e) }); const s = sub(); if (s) { used.add(s); return one(s); } }
      return { tool, ok: false, error: String(e.message || e).slice(0, 300) }; }
  };
  const res = await Promise.all(tools.map(one));
  const rv = mergeReview(res, skipped);
  await answerCheck(rv, typed, images, onStep);
  return rv;
}

/* 정답 지적을 AI 하나만 했을 때: 다른 AI들도 문제를 직접 풀어 봐요.
   모두 고친 답과 같다 = 빨강(고침 추천), 원래 답과 같다 = 노랑 그대로(서로 다름, 풀이를 보여 줘요). */
function solvePrompt(typed) {
  return `너는 한국 고등학교 과학 선생님이야. img1.png 는 시험 문제야(아래 JSON은 그 문제를 옮겨 친 글). 직접 풀어서 정답을 골라.
${SCOPE}
문제(JSON):
${JSON.stringify({ stem: typed.stem, ...choiceJson(typed) }, null, 1)}
아래 JSON 하나만 답해. 정답은 번호 숫자(복수 정답 2|4), 서술형이면 답 글.
{"answer":"3","why":"풀이 핵심 2~3문장(교과서 개념으로)"}`;
}
/* 답 조율: 다른 AI들의 답·풀이를 보고 다시 생각해요. 맞으면 그대로, 설득되면 바꿔요 */
function debatePrompt(typed, me, others) {
  return `너는 한국 고등학교 과학 선생님이야. img1.png 는 시험 문제야(아래 JSON은 그 문제를 옮겨 친 글).
${SCOPE}
문제(JSON):
${JSON.stringify({ stem: typed.stem, ...choiceJson(typed) }, null, 1)}
네가 앞서 낸 답: ${me.answer} (풀이: ${me.why || '없음'})
다른 선생님들의 답과 풀이:
${others.map(o => `- 답 ${o.answer}: ${o.why || '풀이 없음'}`).join('\n')}
다른 풀이를 꼼꼼히 따져 보고 다시 풀어. 상대가 맞으면 답을 바꾸고, 네가 맞으면 왜 상대가 틀렸는지 짚어. 고집하거나 무조건 따라가지 마.
아래 JSON 하나만 답해. 정답은 번호 숫자(복수 정답 2|4), 서술형이면 답 글.
{"answer":"3","why":"최종 판단 근거 2~3문장(상대 풀이의 어디가 맞고 틀렸는지)"}`;
}
async function answerCheck(rv, typed, images, onStep = () => {}) {
  const it = rv.items.find(x => /^answer$/i.test(String(x.where || '').trim()) && x.level === 'yellow');
  if (!it) return;
  const solvers = ['claude', 'codex', 'gemini'].filter(id => aiReady(id) && !it.by.includes(id));
  if (!solvers.length) return;
  onStep('정답 다시 풀어 보는 중 (' + solvers.map(x => AI_NAME[x]).join('·') + ')');
  const qImg = images.filter(x => x.name === 'img1.png');   // 해설 없이 문제만 보고 풀어요
  it.solves = await Promise.all(solvers.map(async tool => {
    try { const j = aiJson(await aiRun(tool, solvePrompt(typed), qImg)); return { tool, answer: normAns(j.answer), why: String(j.why || '').slice(0, 400) }; }
    catch (e) { return { tool, error: String(e.message || e).slice(0, 200) }; }
  }));
  let got = it.solves.filter(x => x.answer);
  if (!got.length) return;
  // 답이 서로 다르면: 서로의 답·풀이를 보여 주고 다시 생각하게 해서 맞춰 봐요(최대 2번)
  const voices = [{ tool: it.by[0], answer: normAns(it.right), why: String(it.why || '').slice(0, 400) }, ...got].filter(x => x.tool && x.answer);
  const split = () => new Set(voices.map(x => x.answer.split('|').sort().join('|'))).size > 1;
  it.rounds = [];
  for (let r = 1; r <= 2 && split() && voices.length >= 2; r++) {
    onStep(`AI끼리 답 맞춰 보는 중 (${r}번째)`);
    const next = await Promise.all(voices.map(async v => {
      try {
        const j = aiJson(await aiRun(v.tool, debatePrompt(typed, v, voices.filter(o => o !== v)), qImg));
        return { tool: v.tool, answer: normAns(j.answer) || v.answer, why: String(j.why || v.why).slice(0, 400), changed: !sameAns(j.answer, v.answer) };
      } catch (e) { return { ...v, changed: false, error: String(e.message || e).slice(0, 200) }; }
    }));
    it.rounds.push(next.map(({ tool, answer, why, changed, error }) => ({ tool, answer, why, changed, error })));
    voices.splice(0, voices.length, ...next);
  }
  if (it.rounds.length) {
    it.solves = voices.map(({ tool, answer, why }) => ({ tool, answer, why }));
    it.settled = !split();
    if (it.settled && sameAns(voices[0].answer, it.right)) { it.level = 'red'; it.agree = true; it.by = [...new Set(voices.map(x => x.tool))]; }
    else if (it.settled && sameAns(voices[0].answer, typed.answer)) it.disputed = 'orig';
    else it.disputed = 'mixed';
    rv.level = rv.items.some(x => x.level === 'red') ? 'red' : rv.items.length ? 'yellow' : rv.level;
    return;
  }
  if (got.every(x => sameAns(x.answer, it.right))) { it.level = 'red'; it.agree = true; it.by.push(...got.map(x => x.tool)); }
  else if (got.every(x => sameAns(x.answer, typed.answer))) it.disputed = 'orig';
  else it.disputed = 'mixed';
  rv.level = rv.items.some(x => x.level === 'red') ? 'red' : rv.items.length ? 'yellow' : rv.level;
}

/* AI로 칸 찾기: 쪽 그림을 보고 문제마다 영역(0~1000 비율)·하중상·소제목을 받아 칸(mm)으로 바꿔요 */
const aiBoxTool = () => [PREF.typist, ...AI_FALLBACK].find(aiReady);
function boxPrompt(wb, w, h) {
  return `img1.png 는 한국 고등학교 과학 ${wb ? '내신 문제집' : '시험지'} 한 쪽이야(가로 ${w}, 세로 ${h} 화소). 문제마다 영역을 찾아.
- 문항 번호(${wb ? '001·002 같은 세 자리 큰 숫자' : '1. 2. 같은 번호'})부터 다음 문항 번호 바로 앞까지가 한 문제야. 2단이면 단마다 따로 봐.
- 그림·표·<보기>·선택지·○× 소문항·${wb ? '파란 정답 표시·파란 해설' : '배점'}까지 넣고, 단 사이 세로줄·쪽 머리글·쪽 번호·${wb ? "소제목(예: 'A 해수의 화학적 성질', '염분')·'이 문제에서 볼 수 있는 보기는' 같은 띠" : '시험 제목'}은 빼.
- 한 문제가 다음 단으로 이어지면 이어지는 부분도 같은 번호로 하나 더 적어.
- 선택지 ①~⑤ 는 <보기> 상자 아래에 있어도 꼭 그 문제 칸 안에 넣어(선택지 끝까지).
- '[010~011] 다음은 …' 처럼 여러 문제가 같이 쓰는 공통 지문·그림은 앞 문제 칸에 넣지 말고, 묶인 번호마다(010, 011 둘 다) 그 지문 영역을 같은 번호로 하나씩 더 적어.
- 문제 사이에 있는 짧은 소제목 띠(예: '용존기체')는 어느 칸에도 넣지 말고 다음 문제의 section 으로 적어.
- level: 번호 옆 하·중·상 표시(없으면 ""). section: 그 문제 위에 있는 가장 가까운 소제목(없으면 "").
- 파일을 만들거나 쓰지 말고 답에 바로 써.
아래 JSON 하나만 답해. bbox 는 [왼쪽, 위, 오른쪽, 아래], 0~1000 비율 좌표.
{"items":[{"n":1,"bbox":[0,0,500,400],"level":"","section":""}]}`;
}
async function aiFindBoxes(P, p, wb) {
  const tool = aiBoxTool(); if (!tool) throw new Error('AI 프로그램이 없어요.');
  const full = await bankCrop(P, { x: 0, y: 0, w: P.wMm, h: P.hMm }), s = Math.min(1, 1600 / Math.max(full.c.width, full.c.height));
  const c = document.createElement('canvas'); c.width = Math.round(full.c.width * s); c.height = Math.round(full.c.height * s); c.getContext('2d').drawImage(full.c, 0, 0, c.width, c.height);
  const j = aiJson(await aiRun(tool, boxPrompt(wb, c.width, c.height), [{ name: 'img1.png', data: canvasB64(c) }], 300));
  const out = [];
  for (const it of Array.isArray(j.items) ? j.items.slice(0, 40) : []) {
    let [x0, y0, x1, y1] = (it.bbox || []).map(Number); if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) continue;
    const n = Math.round(+it.n); if (!(n > 0)) continue;
    const x = Math.max(0, x0 / 1000 * P.wMm - 1), y = Math.max(0, y0 / 1000 * P.hMm - 1), w = Math.min(P.wMm - x, (x1 - x0) / 1000 * P.wMm + 2), h = Math.min(P.hMm - y, (y1 - y0) / 1000 * P.hMm + 2);
    const lv = BANK_LEVEL[String(it.level || '').trim()];
    out.push({ p, n, x, y, w, h, ...(lv ? { level: lv } : {}), ...(it.section ? { section: String(it.section).slice(0, 80) } : {}) });
  }
  return out;
}

/* 그림 영역 잘라 내기 (bbox 0~1000) */
function cropFig(canvas, bbox, pxmm) {
  let [x0, y0, x1, y1] = (bbox || [0, 0, 1000, 1000]).map(Number);
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) [x0, y0, x1, y1] = [0, 0, 1000, 1000];
  const W = canvas.width, H = canvas.height, pad = 6;
  const sx = Math.max(0, Math.floor(x0 / 1000 * W) - pad), sy = Math.max(0, Math.floor(y0 / 1000 * H) - pad);
  const sw = Math.min(W - sx, Math.ceil((x1 - x0) / 1000 * W) + pad * 2), sh = Math.min(H - sy, Math.ceil((y1 - y0) / 1000 * H) + pad * 2);
  const c = document.createElement('canvas'); c.width = Math.max(1, sw); c.height = Math.max(1, sh);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return { url: c.toDataURL('image/png'), w_mm: Math.round(sw / pxmm * 10) / 10, h_mm: Math.round(sh / pxmm * 10) / 10 };
}
async function redraw(url) {
  url = await asDataUrl(url); const p = dataUrlParts(url); if (!p) throw new Error('그림이 없어요');
  const first = drawerTool(); if (!first) throw new Error('그림을 그릴 AI 프로그램이 없어요. 설정에서 설치해 주세요.');
  const c = await urlToCanvas(url), img = [{ name: 'img1.png', data: canvasB64(c) }];
  // 고른 AI가 못 그리면(파일 쓰기 권한에 막힘·SVG 없음 등) 다른 AI가 이어서 그려요. 사진 같은 그림이면 바로 멈춰요.
  const order = [first, ...AI_FALLBACK.filter(x => x !== first && aiReady(x))]; let last = null;
  for (const tool of order) {
    try { const svg = svgClean(await aiRun(tool, redrawPrompt(c.width, c.height), img, 600)); return await svgPng(svg, c.width, c.height); }
    catch (e) { if (e.photo) throw e; last = e; }
  }
  throw last;
}

/* 정답 글 맞추기: ③ → 3, '3번' → 3, 2,4 → 2|4 */
const CIRC_NUM = { '①': 1, '②': 2, '③': 3, '④': 4, '⑤': 5, '⑥': 6, '⑦': 7 };
function normAns(a) {
  let t = String(a ?? '').trim().replace(/[①-⑦]/g, c => CIRC_NUM[c]);
  if (/^[\d\s,|/번및와과]+$/.test(t)) t = t.replace(/번/g, '').split(/[\s,|/및와과]+/).filter(Boolean).join('|');
  return t;
}
const sameAns = (a, b) => { const x = normAns(a), y = normAns(b); return !!x && !!y && x.split('|').sort().join('|') === y.split('|').sort().join('|'); };
/* AI 결과 → 저장 형식(typed) 정리 */
function cleanTyped(j, extra = {}) {
  const t = {
    stem: String(j.stem || '').replace(/^\s*\d{1,3}\s*[.)]\s*/, '').trim(),
    choices: Array.isArray(j.choices) ? j.choices.map(c => String(c ?? '').replace(/^\s*[①②③④⑤]\s*/, '').trim()).filter((c, i, a) => c || i < a.length) : [],
    answer: normAns(j.answer), explain: String(j.explain || '').trim(), figs: [], ...extra,
  };
  if (t.choices.every(c => !c)) t.choices = [];
  // 표로 된 선지: 칸이 둘 이상이고 줄마다 칸 수가 맞을 때만 표로 받아요
  const ct = j.choice_table;
  if (ct && typeof ct === 'object' && t.choices.length) {
    const rows = t.choices.map(Hwpx.splitCells), n = rows[0].length;
    if (n >= 2 && n <= 6 && rows.every(r => r.length === n)) {
      const head = (Array.isArray(ct.head) ? ct.head : []).map(x => String(x ?? '').trim());
      if (head.length === n + 1 && !head[0]) head.shift();   // 번호 칸까지 제목으로 넣은 답
      t.choices = rows.map(Hwpx.joinCells); t.choice_table = { head: Array.from({ length: n }, (_, k) => head[k] || ''), line: ct.line !== false };
    }
  }
  return t;
}

/* 문제 하나 타이핑 + 그림 + 검수. 진행은 onStep(글)로 알려요. */
async function aiTypeOne({ qCanvas, sCanvas, pxmm, subject, wb = false, blue = false, hint = null, onStep = () => {} }) {
  await aiRulesLoad();
  const images = [{ name: 'img1.png', data: canvasB64(qCanvas) }];
  if (sCanvas) images.push({ name: 'img2.png', data: canvasB64(sCanvas) });
  const unitNames = unitsOf(subject).map(u => u.name);
  // 고른 타이핑 담당 → 안 되면(로그인 안 됨) 로그인된 다른 AI가 대신해요
  const order = [PREF.typist, ...AI_FALLBACK].filter((x, i, a) => a.indexOf(x) === i && aiHas(x));
  if (!order.length) throw new Error('이 PC에 AI 프로그램(Gemini·Codex·Claude)이 없어요. 설정에서 설치해 주세요.');
  // 한 AI가 다른 이유(빈 답·설정 문제)로 실패해도 다음 AI가 이어서 해요(12-13)
  let j = null, typist = null, firstErr = null; const why = [];
  for (const tool of order) {
    if (AI_LOGIN.has(tool) || quotaOn(tool)) { why.push(tool); continue; }
    onStep(`타이핑 중 (${AI_NAME[tool]})`);
    try { j = aiJson(await aiRun(tool, typingPrompt({ subject, units: unitNames, hasSol: !!sCanvas, wb, blue, hint }), images)); typist = tool; break; }
    catch (e) { if (!e.login && !e.quota) { firstErr = firstErr || e; why.push(tool + ':err'); continue; } why.push(tool); }
  }
  if (!j && firstErr) throw firstErr;
  if (!j) throw new Error(`쓸 수 있는 AI가 없어요: ${why.map(x => quotaOn(x) ? quotaMsg(x) : `${AI_NAME[x]} 로그인 필요`).join(' · ')}. 로그인은 설정에서 '로그인'을 눌러 주세요.`);
  const t = cleanTyped(j, { typist, _hasSol: !!sCanvas });
  // ○× 소문항: 정답을 (1)× (2)○ … 로 모아요
  const ox = (Array.isArray(j.ox) ? j.ox : []).map(v => /^\s*(o|○|참|true)\s*$/i.test(String(v)) ? '○' : /^\s*(x|×|✕|거짓|false)\s*$/i.test(String(v)) ? '×' : '');
  if (j.kind === 'ox' || ox.some(Boolean)) { t.choices = []; delete t.choice_table; t.ox = ox; if (ox.some(Boolean)) t.answer = ox.map((v, i) => `(${i + 1})${v || '?'}`).join(' '); }
  if (hint?.section) t.section = String(hint.section).slice(0, 80);
  t.unit_ai = (Array.isArray(j.units) ? j.units : []).filter(u => unitNames.includes(u)); t.unit_reason = String(j.unit_reason || '').slice(0, 200);
  const figs = Array.isArray(j.figures) ? j.figures.slice(0, 8) : [];
  for (let i = 0; i < figs.length; i++) { const f = cropFig(qCanvas, figs[i].bbox, pxmm); t.figs.push({ orig: f.url, gen: null, use: 'orig', w_mm: f.w_mm, h_mm: f.h_mm, desc: String(figs[i].desc || '') }); }
  // 본문에 없는 그림 표시는 끝에 붙여요
  t.figs.forEach((_, i) => { if (!t.stem.includes(`[[그림${i + 1}]]`)) t.stem += `\n[[그림${i + 1}]]`; });
  const meta = { units: (Array.isArray(j.units) ? j.units : []).filter(u => unitNames.includes(u)), level: hint?.level || toLevel(j.difficulty), feature: String(j.feature || '').slice(0, 200), kind: j.kind === 'sa' || !t.choices.length ? 'sa' : 'mc' };
  if (PREF.redraw && t.figs.length && drawerTool()) {
    for (let i = 0; i < t.figs.length; i++) { onStep(`그림 ${i + 1} 다시 그리는 중 (${AI_NAME[drawerTool()]})`); try { t.figs[i].gen = await redraw(t.figs[i].orig); t.figs[i].use = 'gen'; } catch (e) { t.figs[i].genError = String(e.message || e).slice(0, 200); } }
  }
  onStep('검수 중 (' + PREF.reviewers.filter(aiReady).map(x => AI_NAME[x]).join('·') + ')');
  const review = await aiReview(t, images, onStep);
  delete t._hasSol;
  return { typed: t, review, meta };
}

/* ---------- 한글 옮기기: 단원 자동 넣기 (정서진 12-12) ---------- */
/* 파일 이름·첫 줄(예: '1-1.변화와 다양성_산화와 환원')에서 과목·단원 짐작. 와/과/및/반응 같은 말은 빼고 비교해요. */
const unitCore = s => curNorm(s).replace(/^[ⅰ-ⅻⅠ-Ⅻivx\d-]+/i, '').replace(/와|과|및|의|반응|단원/g, '').replace(/[()_\-,]/g, '');
function guessUnitFromText(text) {
  const fc = unitCore(text); if (!fc) return null;
  let best = null;
  for (const [subj, majors] of (CUR || CURRICULUM_BASE)) {
    const sHit = fc.includes(curNorm(subj).replace(/\s/g, '')) ? 2 : 0;
    for (const [maj, mins] of majors) {
      const mc = unitCore(maj), mHit = mc.length >= 2 && fc.includes(mc) ? 3 : 0;
      for (const m of mins) { const uc = unitCore(m); if (uc.length < 2 || !fc.includes(uc)) continue;
        const sc = 5 + mHit + sHit + uc.length / 100; if (!best || sc > best.sc) best = { subject: subj, unit: m, sc }; }
      if (mHit && (!best || mHit + sHit > best.sc)) best = { subject: subj, unit: null, sc: mHit + sHit };
    }
    if (sHit && (!best || sHit > best.sc)) best = { subject: subj, unit: null, sc: sHit };
  }
  return best;
}
function unitBatchPrompt(subject, units, qs) {
  return `너는 한국 고등학교 과학 문제의 단원을 분류하는 담당이야. 아래 문제들 각각이 어느 단원인지 골라.
과목: ${subject}
단원 목록(이 중에서만, 정확히 같은 글자로 골라): ${units.join(' / ')}
- 한 문제가 여러 단원에 걸치면 여러 개 골라도 돼(최대 3개). 고등학교 교육과정 범위로 판단해.
- 설명 없이 JSON 하나만 답해: {"items":[{"n":문항번호,"units":["단원 이름"]}]}

${qs.map(q => `[${q.n}번] ${q.text}`).join('\n')}`;
}
/* 문제 여러 개를 한 번에(25개씩) AI에게 단원을 물어요. → { 번호: [단원…] } */
async function aiUnitsBatch(subject, qs, onStep) {
  const units = unitsOf(subject).map(u => u.name); if (!units.length) return {};
  const order = [PREF.typist, ...AI_FALLBACK].filter((x, i, a) => a.indexOf(x) === i && aiReady(x));
  if (!order.length) return {};
  const out = {};
  for (let i = 0; i < qs.length; i += 25) {
    const part = qs.slice(i, i + 25); onStep?.(Math.min(qs.length, i + 25), qs.length);
    for (const tool of order) {
      try { const j = aiJson(await aiRun(tool, unitBatchPrompt(subject, units, part), [], 300));
        for (const it of Array.isArray(j.items) ? j.items : []) { const u = (Array.isArray(it.units) ? it.units : []).filter(x => units.includes(x)).slice(0, 3); if (u.length) out[+it.n] = u; }
        break; } catch (e) { console.warn('단원 찾기 실패', tool, e); }
    }
  }
  return out;
}
