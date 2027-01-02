// 5CIENCE 발송 서버 (솔라피 알림톡·문자)
// - Railway(고정 IP)에서 돌리는 걸 전제로 해요. 솔라피 API 키는 허용 IP가 있어야 해서 Supabase Edge Function에서는 못 써요.
// - 의존 패키지 없음: Node 20 이상만 있으면 `node server.mjs`로 떠요.
// - 운영실 앱은 '발송 서버 주소'(app_settings.messaging.server)로만 이 서버를 찾아요. 주소만 바꾸면 어디서든 돌아가요.
//
// 환경 변수 (Railway Variables에만 넣고, 저장소·앱에는 절대 넣지 않아요)
//   SOLAPI_API_KEY, SOLAPI_API_SECRET   솔라피 API 키 (권한: 메시지 발송 + 조회만)
//   SOLAPI_PFID                          카카오 채널 pfId (KA01PF…)
//   SOLAPI_SENDER                        솔라피에 등록된 발신번호
//   SUPABASE_URL, SUPABASE_ANON_KEY      로그인 확인용 (앱과 같은 주소·공개 키)
//   PORT                                 Railway가 넣어 줘요 (기본 8080)
//   ALLOWED_ORIGINS                      (선택) 쉼표로 구분한 허용 출처. 비우면 모두 허용(로그인 토큰으로 막아요)
//   SOLAPI_BASE                          (테스트용) 기본 https://api.solapi.com
//   DRY_RUN=1                            (선택) 솔라피로 보내지 않고 접수된 척만 해요. 연결 점검용
//
// 요청 (모두 Authorization: Bearer <운영실 로그인 토큰>, 따로 적지 않으면 관리자만)
//   GET  /health                 → 준비 상태 (토큰 없이도 돼요, 비밀 값은 안 보여요)
//   GET  /templates              → 솔라피에 승인된 알림톡 템플릿 목록
//   POST /send                   → { channel: "ata"|"sms", messages: [{ ref, to, text?, templateId?, variables?, subject? }] }
//   GET  /status?groupId=G4V…    → 보낸 묶음의 건별 결과(도착·실패). 알림톡이 실패해도 문자로 대신 보내지 않아요
// 조교도 쓰는 요청 (담당 반만, 번호는 받지도 돌려주지도 않아요. class-send.mjs, DATABASE_URL 필요)
//   GET  /templates              → 위와 같아요
//   GET  /class/contacts?class_id=…  → 학생마다 학부모·학생 번호가 있는지만
//   POST /class/send             → { class_id, template, channel, items: [{ student_id, target: "parent"|"student", text?, subject?, templateId?, variables? }] }
//   GET  /class/status?groupId=… → 내가 보낸 묶음의 결과
import { createServer } from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import { TEMPLATES } from './alimtalk-templates.mjs';
import { startClinicAuto } from './clinic-auto.mjs';
import { makeClassSend } from './class-send.mjs';
import { makeSendOnce } from './once.mjs';

const env = k => (process.env[k] || '').trim();
const CFG = {
  key: env('SOLAPI_API_KEY'), secret: env('SOLAPI_API_SECRET'), pfId: env('SOLAPI_PFID'), sender: env('SOLAPI_SENDER').replace(/\D/g, ''),
  supabaseUrl: env('SUPABASE_URL').replace(/\/+$/, ''), anonKey: env('SUPABASE_ANON_KEY'),
  base: (env('SOLAPI_BASE') || 'https://api.solapi.com').replace(/\/+$/, ''),
  origins: env('ALLOWED_ORIGINS').split(',').map(s => s.trim()).filter(Boolean),
  dryRun: env('DRY_RUN') === '1', port: +env('PORT') || 8080,
};
const VERSION = '1.2.0';
const MAX_MESSAGES = 1000;

/* ---------- 솔라피 ---------- */
function solapiAuth() {
  const date = new Date().toISOString(), salt = randomBytes(16).toString('hex');
  const signature = createHmac('sha256', CFG.secret).update(date + salt).digest('hex');
  return `HMAC-SHA256 apiKey=${CFG.key}, date=${date}, salt=${salt}, signature=${signature}`;
}
async function solapi(method, path, body) {
  let r, text;
  try {
    r = await fetch(CFG.base + path, {
      method, headers: { Authorization: solapiAuth(), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000),
    });
    text = await r.text();
  } catch { throw Object.assign(new Error('솔라피 답을 받지 못했어요. 이미 갔을 수도 있으니 솔라피 발송 내역을 먼저 확인해 주세요'), { status: 504, unknown: true }); }
  let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!r.ok) {
    const msg = data?.errorMessage || data?.message || text || `솔라피 응답 ${r.status}`;
    const e = new Error(explainSolapi(data?.errorCode, msg)); e.status = 502; e.code = data?.errorCode; e.unknown = r.status >= 500; throw e;
  }
  return data;
}
function explainSolapi(code, msg) {
  if (/IP/i.test(code || '') || /허용되지 않은 IP|not allowed ip|whitelist/i.test(msg)) return `솔라피가 이 서버 IP를 막았어요. 솔라피 API 키의 허용 IP에 Railway 고정 IP를 넣어 주세요. (${msg})`;
  if (/InvalidApiKey|Unauthorized|SignatureDoesNotMatch/i.test(code || '')) return `솔라피 API 키·시크릿이 맞지 않아요. (${msg})`;
  if (/Forbidden|Permission/i.test(code || '')) return `이 API 키에 이 작업 권한이 없어요. 솔라피 > 개발 > API Key > 권한에서 필요한 권한(발송·조회, 템플릿 신청이면 카카오 알림톡 템플릿 관리)을 켜 주세요. (${msg})`;
  return msg;
}

/* ---------- 로그인 확인 ---------- */
const authCache = new Map(); // token → { until, user } (관리자만 기억해요)
const tokenOf = req => { const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, ''); if (!t) throw httpError(401, '로그인이 필요해요'); return t; };
async function whoIs(token) {
  if (!CFG.supabaseUrl || !CFG.anonKey) throw httpError(503, '발송 서버에 SUPABASE_URL·SUPABASE_ANON_KEY가 설정되지 않았어요');
  const h = { apikey: CFG.anonKey, Authorization: `Bearer ${token}` };
  const u = await fetch(`${CFG.supabaseUrl}/auth/v1/user`, { headers: h, signal: AbortSignal.timeout(10000) });
  if (!u.ok) throw httpError(401, '로그인이 만료됐어요. 다시 로그인해 주세요');
  const user = await u.json();
  const [p, c] = await Promise.all([
    fetch(`${CFG.supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role,active,name`, { headers: h, signal: AbortSignal.timeout(10000) }),
    fetch(`${CFG.supabaseUrl}/rest/v1/rpc/must_change_initial_password`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) })]);
  if (!c.ok) throw httpError(503, '계정 상태를 확인하지 못했어요. 잠시 뒤 다시 해 주세요');
  if (await c.json() === true) throw httpError(403, '새 비밀번호로 바꾼 뒤에 쓸 수 있어요');
  const me = p.ok ? (await p.json())[0] : null;
  return { id: user.id, name: me?.name || '', role: me && me.active !== false ? me.role : null };
}
async function requireAdmin(req) {
  const token = tokenOf(req), hit = authCache.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  const { role, ...who } = await whoIs(token);
  if (role !== 'admin') throw httpError(403, '관리자만 보낼 수 있어요');
  authCache.set(token, { until: Date.now() + 60_000, user: who });
  if (authCache.size > 200) authCache.delete(authCache.keys().next().value);
  return who;
}
/* 켜져 있는 직원 계정(관리자·조교). 권한이 바뀌면 바로 막히게 기억해 두지 않아요. 담당 반 확인은 class-send.mjs */
async function requireStaff(req) {
  const { role, ...who } = await whoIs(tokenOf(req));
  if (role !== 'admin' && role !== 'ta') throw httpError(403, '쓸 수 없는 계정이에요. 관리자에게 물어봐 주세요');
  return who;
}
const httpError = (status, message) => Object.assign(new Error(message), { status });

/* ---------- 상태 ---------- */
function missing() {
  const m = [];
  if (!CFG.dryRun) { if (!CFG.key) m.push('SOLAPI_API_KEY'); if (!CFG.secret) m.push('SOLAPI_API_SECRET'); }
  if (!CFG.sender) m.push('SOLAPI_SENDER');
  if (!CFG.supabaseUrl) m.push('SUPABASE_URL'); if (!CFG.anonKey) m.push('SUPABASE_ANON_KEY');
  return m;
}
/* 발신번호가 솔라피에 등록(ACTIVE)돼 있는지: true / false / null(확인 못 함). 5분 동안 기억해요 */
/* 보내는 번호: SOLAPI_SENDER(업무용)가 솔라피에 ACTIVE면 그 번호, 아니면 솔라피에 등록된 다른 ACTIVE 번호로 대신 보내요.
   (2026-12-09 정서진: 업무용 번호 등록 전까지 등록된 개인 번호로 실험. 업무용이 등록되면 자동으로 그 번호로 돌아가요.
    대신 보내기를 끄려면 Railway 변수 SOLAPI_SENDER_FALLBACK=0) 번호는 로그·응답에 가려서만 보여요. */
const FALLBACK = env('SOLAPI_SENDER_FALLBACK') !== '0';
let senderCache = { at: 0, v: null, from: '' };
export const resetSenderCache = () => { senderCache = { at: 0, v: null, from: '' }; };
const mask = n => n ? n.replace(/^(\d{3})\d+(\d{4})$/, '$1-****-$2') : '';
const fromNumber = () => senderCache.from || CFG.sender;
async function senderRegistered(force) {
  if (!CFG.key || !CFG.secret || !CFG.sender) return null;
  if (!force && Date.now() - senderCache.at < 300_000) return senderCache.v;
  let v = null;
  try {
    const data = await solapi('GET', '/senderid/v1/numbers/active');
    const list = Array.isArray(data) ? data : data.senderIdList || data.list || data.numbers || [];
    const nums = list.map(x => digits(x.phoneNumber || x.number)).filter(Boolean);
    if (nums.includes(CFG.sender)) { v = true; senderCache = { at: Date.now(), v, from: CFG.sender }; }
    else if (FALLBACK && nums.length) { v = true; senderCache = { at: Date.now(), v, from: nums[0] }; console.log(`[발신번호] ${mask(CFG.sender)} 미등록 → 등록된 ${mask(nums[0])}로 대신 보내요`); }
    else { v = false; senderCache = { at: Date.now(), v, from: '' }; }
    return v;
  } catch (e) { console.error('[발신번호 확인 실패]', e.message); }
  senderCache = { at: Date.now(), v, from: '' };
  return v;
}
async function health() {
  const miss = missing(), reg = miss.length || CFG.dryRun ? null : await senderRegistered();
  const masked = mask(CFG.sender), substitute = senderCache.from && senderCache.from !== CFG.sender;
  return { ok: true, version: VERSION, ready: !miss.length && reg !== false, missing: miss, alimtalk: !!CFG.pfId, dryRun: CFG.dryRun,
    sender: substitute ? mask(senderCache.from) : masked, senderRegistered: reg, senderSubstitute: !!substitute,
    note: substitute ? `업무용 번호 ${masked}가 솔라피에 등록되기 전까지 등록된 번호 ${mask(senderCache.from)}로 보내요.` : '',
    problem: reg === false ? `발신번호 ${masked}가 솔라피에 등록돼 있지 않아요. 솔라피 콘솔 > 발신번호 관리에서 이 번호를 등록(번호 주인 휴대폰 인증)해야 알림톡·문자가 나가요.` : '' };
}

/* ---------- 보내기 ---------- */
const digits = v => String(v ?? '').replace(/\D/g, '');
function buildMessages(channel, list) {
  if (!Array.isArray(list) || !list.length) throw httpError(400, '보낼 메시지가 없어요');
  if (list.length > MAX_MESSAGES) throw httpError(400, `한 번에 ${MAX_MESSAGES}건까지 보낼 수 있어요`);
  if (channel === 'ata' && !CFG.pfId) throw httpError(400, '발송 서버에 카카오 채널(SOLAPI_PFID)이 설정되지 않았어요');
  const bad = [], out = [];
  list.forEach((m, i) => {
    const ref = String(m?.ref ?? i).slice(0, 100), to = digits(m?.to);
    if (!/^0\d{8,10}$/.test(to)) { bad.push({ ref, ok: false, statusMessage: '전화번호가 올바르지 않아요' }); return; }
    const msg = { to, from: fromNumber(), customFields: { ref } };
    if (channel === 'ata') {
      if (!m.templateId) { bad.push({ ref, ok: false, statusMessage: '알림톡 템플릿이 정해지지 않았어요' }); return; }
      const variables = {};
      Object.entries(m.variables || {}).forEach(([k, v]) => { const key = /^#\{.+\}$/.test(k) ? k : `#{${k}}`; variables[key] = String(v ?? ''); });
      msg.kakaoOptions = { pfId: CFG.pfId, templateId: String(m.templateId), variables, disableSms: true };   // 카톡이 안 가면 문자로 대신 보내지 않고 실패로만 알려요 (대표 결정 2027-01-02)
    } else {
      const text = String(m.text ?? '').trim();
      if (!text) { bad.push({ ref, ok: false, statusMessage: '문자 내용이 비어 있어요' }); return; }
      msg.text = text;
      if (m.subject) msg.subject = String(m.subject).slice(0, 40);
    }
    out.push(msg);
  });
  return { out, bad };
}
// 승인된 알림톡 템플릿 정보 (변수·버튼). 5분 동안 기억해요
let tplCache = { until: 0, map: new Map() };
async function templateInfo(id) {
  if (CFG.dryRun && !CFG.key) return null;
  if (tplCache.until < Date.now()) {
    const q = CFG.pfId ? `?channelId=${encodeURIComponent(CFG.pfId)}` : '';
    const data = await solapi('GET', `/kakao/v2/templates/sendable${q}`);
    const list = Array.isArray(data) ? data : data.templateList || data.list || [];
    tplCache = { until: Date.now() + 300_000, map: new Map(list.map(t => [t.templateId, t])) };
  }
  return tplCache.map.get(id) || null;
}
// 템플릿에 맞춰 변수 점검: 빠진 변수는 실패로, 버튼 주소가 https://#{변수} 이면 값의 https:// 를 떼요
export async function fitTemplate(msgs, bad, getInfo = templateInfo) {
  const ok = [];
  for (const m of msgs) {
    const ko = m.kakaoOptions; if (!ko) { ok.push(m); continue; }
    let info = null; try { info = await getInfo(ko.templateId); } catch {}
    if (!info) { ok.push(m); continue; }
    const need = (info.variables || []).map(v => /^#\{.+\}$/.test(v.name) ? v.name : `#{${v.name}}`);
    // 버튼 주소에만 있는 변수(본문엔 없음)는 앱이 모를 수 있어요 → 보낸 값 중 링크(https://…)가 하나면 그걸 써요
    const inButtons = new Set((info.buttons || []).flatMap(b => [b.linkMo, b.linkPc, b.linkAnd, b.linkIos]).filter(Boolean).flatMap(l => [...String(l).matchAll(/#\{[^}]+\}/g)].map(x => x[0])));
    const urls = [...new Set(Object.values(ko.variables).map(v => String(v).trim()).filter(v => /^https?:\/\/\S+$/i.test(v)))];
    for (const n of need) if (!(n in ko.variables) && inButtons.has(n) && urls.length === 1) ko.variables[n] = urls[0];
    const missing = need.filter(n => !(n in ko.variables));
    if (missing.length) { bad.push({ ref: m.customFields.ref, ok: false, statusMessage: `알림톡 변수 ${missing.join(', ')}에 넣을 값이 없어요. '발송 설정'에서 템플릿을 다시 고르고 값을 정해 주세요` }); continue; }
    let empty = '';
    for (const b of info.buttons || []) for (const link of [b.linkMo, b.linkPc, b.linkAnd, b.linkIos]) {
      if (!link) continue;
      for (const [, name] of String(link).matchAll(/(#\{[^}]+\})/g)) {
        const key = name;
        if (/^https?:\/\/#\{/.test(link) && link.indexOf(key) === link.indexOf('#{')) ko.variables[key] = String(ko.variables[key] ?? '').replace(/^https?:\/\//i, '');
        const v = String(ko.variables[key] ?? '').trim();
        if (!v || v === '-') empty = key;
      }
    }
    if (empty) { bad.push({ ref: m.customFields.ref, ok: false, statusMessage: `버튼 주소에 쓰는 ${empty} 값이 비어 있어요. '발송 설정'에서 링크로 정해 주세요` }); continue; }
    ok.push(m);
  }
  return ok;
}
/* 예약 발송: 솔라피 scheduledDate(ISO 8601). 지금부터 1분 이후 ~ 30일 이내만 받아요. 비우면 바로 보내요 */
export function reserveAt(v, now = Date.now()) {
  if (v == null || v === '') return null;
  const t = Date.parse(String(v));
  if (!Number.isFinite(t)) throw httpError(400, '예약 시각이 올바르지 않아요');
  if (t < now + 60e3) throw httpError(400, '예약 시각은 지금보다 1분 이상 뒤여야 해요');
  if (t > now + 30 * 864e5) throw httpError(400, '예약은 30일 안쪽으로만 할 수 있어요');
  return new Date(t).toISOString();
}
async function send(body) {
  const channel = body?.channel === 'sms' ? 'sms' : 'ata';
  const built = buildMessages(channel, body?.messages), bad = built.bad;
  const out = channel === 'ata' ? await fitTemplate(built.out, bad) : built.out;
  if (!out.length) return { groupId: null, channel, results: bad, count: { total: bad.length, registered: 0, failed: bad.length } };
  const scheduledDate = reserveAt(body?.scheduledDate);
  let data;
  if (CFG.dryRun) {
    data = { groupInfo: { _id: 'DRYRUN' + Date.now() }, failedMessageList: [],
      messageList: out.map((m, i) => ({ messageId: `DRY${i}`, statusCode: '2000', statusMessage: '정상 접수(시험 모드, 실제로 보내지 않음)', customFields: m.customFields })) };
  } else {
    data = await solapi('POST', '/messages/v4/send-many/detail', { messages: out, showMessageList: true, allowDuplicates: true, ...(scheduledDate ? { scheduledDate } : {}) });
  }
  const results = [...bad];
  (data.messageList || []).forEach(m => results.push({ ref: m.customFields?.ref, ok: String(m.statusCode) === '2000', messageId: m.messageId, statusCode: String(m.statusCode || ''), statusMessage: m.statusMessage || '' }));
  (data.failedMessageList || []).forEach(m => results.push({ ref: m.customFields?.ref, ok: false, messageId: m.messageId, statusCode: String(m.statusCode || ''), statusMessage: m.statusMessage || '접수 실패' }));
  const seen = new Set(results.map(r => r.ref));
  out.forEach(m => { if (!seen.has(m.customFields.ref)) results.push({ ref: m.customFields.ref, ok: false, unknown: true, statusMessage: '솔라피 응답에 결과가 없어요. 솔라피 콘솔에서 확인해 주세요' }); });
  const gid = data.groupInfo?._id || data.groupInfo?.groupId || data.groupId || null;
  if (results.some(r => r.statusCode === '3040')) resetSenderCache();
  return { groupId: gid, channel, dryRun: CFG.dryRun, scheduledDate, results, count: { total: results.length, registered: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length } };
}
/* 사람이 누르는 발송은 모두 이 길로: 같은 사람에게 같은 내용을 잇달아 보내지 않아요 (once.mjs) */
const sendOnce = makeSendOnce(send);
const STATUS = { '2000': '접수됨', '3000': '보내는 중', '4000': '도착' };
async function status(groupId) {
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(groupId || '')) throw httpError(400, 'groupId가 필요해요');
  if (CFG.dryRun || groupId.startsWith('DRYRUN')) return { groupId, messages: [], dryRun: true };
  // 솔라피 목록은 한 번에 500건까지라 nextKey 로 이어서 읽어요 (한 묶음 최대 1000건)
  const list = []; let startKey = '';
  for (let page = 0; page < 5; page++) {
    const data = await solapi('GET', `/messages/v4/list?groupId=${encodeURIComponent(groupId)}&limit=500${startKey ? `&startKey=${encodeURIComponent(startKey)}` : ''}`);
    list.push(...(Array.isArray(data.messageList) ? data.messageList : Object.values(data.messageList || {})));
    if (!data.nextKey || data.nextKey === startKey) break;
    startKey = data.nextKey;
  }
  sendOnce.forget(list.filter(m => !['2000', '3000', '4000', ''].includes(String(m.statusCode || ''))).map(m => m.messageId || m._id));   // 안 간 것은 바로 다시 보낼 수 있게
  return { groupId, messages: list.map(m => {
    const code = String(m.statusCode || ''), done = code === '4000', pending = code === '2000' || code === '3000';
    return { ref: m.customFields?.ref, messageId: m.messageId || m._id, to: m.to, type: m.type, statusCode: code,
      state: done ? 'delivered' : pending ? 'pending' : 'failed', replaced: !!m.replacement,
      statusMessage: STATUS[code] || m.statusMessage || m.reason || code };
  }) };
}

/* ---------- 알림톡 템플릿 검수 신청 (관리자가 앱에서 누를 때만) ----------
   alimtalk-templates.mjs의 템플릿마다: 같은 이름이 없으면 만들고 검수 요청, 검수 전(PENDING)이면 검수 요청, 승인·검수 중이면 그대로 둬요.
   키에 '카카오 템플릿 관리' 권한이 있어야 해요. */
const KIND = { PENDING: '검수 전', INSPECTING: '검수 중', APPROVED: '승인됨', REJECTED: '반려됨' };
async function listMyTemplates() {
  const all = []; let startKey = '';
  for (let i = 0; i < 10; i++) {
    const q = new URLSearchParams({ limit: '100' }); if (CFG.pfId) q.set('channelId', CFG.pfId); if (startKey) q.set('startKey', startKey);
    const d = await solapi('GET', `/kakao/v2/templates?${q}`);
    all.push(...(d.templateList || d.list || []));
    if (!d.nextKey) break; startKey = d.nextKey;
  }
  return all;
}
async function educationCategory() {
  if (env('SOLAPI_TEMPLATE_CATEGORY')) return env('SOLAPI_TEMPLATE_CATEGORY');
  const d = await solapi('GET', '/kakao/v2/templates/categories');
  const list = (Array.isArray(d) ? d : d.categories || d.list || []).flatMap(c => [c, ...(c.subCategories || c.children || [])]);
  const pick = list.find(c => /학습|수강|교육/.test(c.name || '') && String(c.code || '').length >= 6) || list.find(c => /교육/.test(c.name || ''));
  if (!pick) throw httpError(502, `교육 카테고리를 찾지 못했어요. 카테고리: ${list.slice(0, 30).map(c => `${c.code} ${c.name}`).join(', ')}`);
  return pick.code;
}
async function templateStatus() {
  const mine = await listMyTemplates();
  return TEMPLATES.map(t => { const m = mine.filter(x => x.name === t.name).sort((a, b) => String(b.dateUpdated || '').localeCompare(String(a.dateUpdated || '')))[0];
    return { name: t.name, templateId: m?.templateId || null, status: m?.status || 'NONE', label: m ? KIND[m.status] || m.status : '신청 안 함', reason: m?.comments?.slice?.(-1)?.[0]?.content || m?.rejectReason || '' }; });
}
async function applyTemplates() {
  if (!CFG.pfId) throw httpError(400, '발송 서버에 카카오 채널(SOLAPI_PFID)이 없어요');
  const mine = await listMyTemplates();
  let category = null;
  const out = [];
  for (const t of TEMPLATES) {
    const m = mine.find(x => x.name === t.name && x.status !== 'REJECTED') || mine.find(x => x.name === t.name);
    try {
      if (m && (m.status === 'APPROVED' || m.status === 'INSPECTING')) { out.push({ name: t.name, templateId: m.templateId, status: m.status, label: KIND[m.status], action: '그대로' }); continue; }
      let id = m && m.status === 'PENDING' ? m.templateId : null;
      if (!id) {
        category ||= await educationCategory();
        const body = { channelId: CFG.pfId, name: t.name, content: t.content, categoryCode: category, messageType: 'BA', emphasizeType: 'NONE' };
        if (t.button) body.buttons = [{ buttonType: 'WL', buttonName: t.button, linkMo: 'https://#{리포트링크}', linkPc: 'https://#{리포트링크}' }];
        const c = await solapi('POST', '/kakao/v2/templates', body); id = c.templateId;
      }
      await solapi('PUT', `/kakao/v2/templates/${encodeURIComponent(id)}/inspection`);
      out.push({ name: t.name, templateId: id, status: 'INSPECTING', label: '검수 중', action: m?.status === 'REJECTED' ? '반려돼서 새로 신청' : '신청함' });
    } catch (e) { out.push({ name: t.name, templateId: m?.templateId || null, status: 'ERROR', label: '신청 실패', action: e.message }); }
  }
  console.log('[템플릿 검수 신청]', JSON.stringify(out.map(x => [x.name, x.label, x.action])));
  return out;
}

/* ---------- 조교 발송 (담당 반만) ---------- */
let classSend = null;
async function classApi() {
  if (classSend) return classSend;
  const url = env('DATABASE_URL');
  if (!url) throw httpError(503, '조교 발송이 아직 준비되지 않았어요. 관리자에게 알려 주세요');
  const { default: pg } = await import('pg');
  const db = new pg.Pool({ connectionString: url, max: 3 });
  db.on('error', e => console.warn('[조교 발송] DB 연결 오류:', e.message));
  return classSend ||= makeClassSend({ db, send: sendOnce, status, templateInfo });
}

/* ---------- HTTP ---------- */
function cors(req, res) {
  const o = req.headers.origin;
  if (o && (!CFG.origins.length || CFG.origins.includes(o))) { res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '600');
}
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > 2_000_000) throw httpError(413, '요청이 너무 커요'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw httpError(400, '요청 형식이 잘못됐어요'); }
}
const needReady = () => { const m = missing(); if (m.length) throw httpError(503, `발송 서버 설정이 덜 됐어요: ${m.join(', ')}`); };

export const server = createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  let url; try { url = new URL(req.url, 'http://x'); } catch { return json(res, 400, { error: '주소가 올바르지 않아요' }); }   // '//' 같은 주소에 서버가 꺼지지 않게
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) return json(res, 200, await health());
    if (req.method === 'GET' && url.pathname === '/templates/review') {
      await requireAdmin(req); needReady(); if (!CFG.key) return json(res, 200, { templates: [] });
      return json(res, 200, { templates: await templateStatus() });
    }
    if (req.method === 'POST' && url.pathname === '/templates/review') {
      await requireAdmin(req); needReady(); if (!CFG.key) throw httpError(503, '솔라피 키가 없어요');
      return json(res, 200, { templates: await applyTemplates() });
    }
    if (req.method === 'GET' && url.pathname === '/templates') {
      await requireStaff(req); needReady();
      if (CFG.dryRun && !CFG.key) return json(res, 200, { templates: [] });
      const q = CFG.pfId ? `?channelId=${encodeURIComponent(CFG.pfId)}` : '';
      const data = await solapi('GET', `/kakao/v2/templates/sendable${q}`);
      const list = Array.isArray(data) ? data : data.templateList || data.list || [];
      console.log(`[templates] 보낼 수 있는 ${list.length}개: ${list.map(t => `'${t.name}'`).join(', ')}`);
      return json(res, 200, { templates: list.map(t => ({ templateId: t.templateId, name: t.name, content: t.content, variables: (t.variables || []).map(v => v.name), buttons: t.buttons || [] })) });
    }
    if (req.method === 'POST' && url.pathname === '/send') {
      const who = await requireAdmin(req); needReady();
      if (!CFG.dryRun && await senderRegistered(senderCache.v === false) === false) throw httpError(503, (await health()).problem);
      const body = await readJson(req);
      const r = await sendOnce(body);
      console.log(`[send] ${new Date().toISOString()} by=${who.id} channel=${r.channel} total=${r.count.total} ok=${r.count.registered} group=${r.groupId}${r.dryRun ? ' (dry-run)' : ''}`);
      return json(res, 200, r);
    }
    if (req.method === 'GET' && url.pathname === '/status') {
      await requireAdmin(req); needReady();
      return json(res, 200, await status(url.searchParams.get('groupId')));
    }
    if (req.method === 'GET' && url.pathname === '/class/contacts') {
      const who = await requireStaff(req);
      return json(res, 200, await (await classApi()).contacts(who.id, url.searchParams.get('class_id')));
    }
    if (req.method === 'POST' && url.pathname === '/class/send') {
      const who = await requireStaff(req); needReady();
      if (!CFG.dryRun && await senderRegistered(senderCache.v === false) === false) throw httpError(503, (await health()).problem);
      const r = await (await classApi()).sendToClass(who.id, await readJson(req));
      console.log(`[class/send] ${new Date().toISOString()} by=${who.id} channel=${r.channel} total=${r.count.total} ok=${r.count.registered} group=${r.groupId} logged=${r.logged}${r.dryRun ? ' (dry-run)' : ''}`);
      return json(res, 200, r);
    }
    if (req.method === 'GET' && url.pathname === '/class/status') {
      const who = await requireStaff(req); needReady();
      return json(res, 200, await (await classApi()).myStatus(who.id, url.searchParams.get('groupId')));
    }
    json(res, 404, { error: '없는 주소예요' });
  } catch (e) {
    if (!e.status || e.status >= 500) console.error('[error]', e.message);
    json(res, e.status || 500, { error: e.message || '발송 서버 오류', code: e.code, ...(e.unknown ? { unknown: true } : {}) });
  }
});

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  server.listen(CFG.port, () => { console.log(`5CIENCE 발송 서버 v${VERSION} :${CFG.port}`); health().then(h => console.log("[상태]", JSON.stringify(h))); });
  // 클리닉 투표 자동 문자: 반마다 수업 시각에 다음 클리닉 투표 링크를 보내요 (DB 043, clinic-auto.mjs)
  startClinicAuto({ env, send: async body => { const r = await send(body); console.log(`[send] ${new Date().toISOString()} by=clinic-auto channel=${r.channel} total=${r.count.total} ok=${r.count.registered} group=${r.groupId}`); return r; },
    ready: async () => { const h = await health(); return h.ready && !h.problem; } }).catch(e => console.warn('[클리닉 자동] 시작 실패:', e.message));
  // 시작할 때 솔라피 연결을 읽기만 해서 확인하고 로그에 남겨요 (키·허용 IP 점검용, 아무것도 안 보내요)
  if (CFG.key && CFG.secret && !process.env.SKIP_SELF_CHECK) setTimeout(async () => {
    try { const r = await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(5000) }); console.log(`[점검] 나가는 IP: ${await r.text()}`); } catch {}
    try {
      const q = CFG.pfId ? `?channelId=${encodeURIComponent(CFG.pfId)}` : '';
      const data = await solapi('GET', `/kakao/v2/templates/sendable${q}`);
      const list = Array.isArray(data) ? data : data.templateList || data.list || [];
      console.log(`[점검] 솔라피 연결 정상: 보낼 수 있는 알림톡 템플릿 ${list.length}개`);
      for (const t of list) console.log(`[점검] 템플릿 ${t.templateId} '${t.name}' 변수 [${(t.variables || []).map(v => v.name).join(', ')}] 버튼 ${JSON.stringify((t.buttons || []).map(b => ({ type: b.buttonType, name: b.buttonName, mo: b.linkMo, pc: b.linkPc })))} 강조 ${t.emphasizeType || '-'} 상태 ${t.status || ''} 본문 ${JSON.stringify(t.content || '')}`);
    } catch (e) { console.warn(`[점검] 솔라피 연결 실패: ${e.message}`); }
    // 보낼 수 있는 목록에 없는 템플릿(검수 중·반려·다른 채널 등)도 이름·상태만 남겨요
    try {
      const all = await listMyTemplates();
      console.log(`[점검] 전체 알림톡 템플릿 ${all.length}개: ${all.map(t => `'${t.name}' ${t.status || ''} ${t.templateId} 채널 ${t.channelId || t.channelGroupId || '-'}`).join(' | ')}`);
    } catch (e) { console.warn(`[점검] 전체 템플릿 조회 실패: ${e.message}`); }
    try { const b = await solapi('GET', '/cash/v1/balance'); console.log(`[점검] 솔라피 잔액: ${b.balance ?? '?'}원, 포인트 ${b.point ?? 0}`); }
    catch (e) { console.warn(`[점검] 잔액 조회 실패: ${e.message}`); }
    try {
      const d = await solapi('GET', '/messages/v4/list?limit=10');
      const list = Array.isArray(d.messageList) ? d.messageList : Object.values(d.messageList || {});
      for (const m of list) console.log(`[점검] 최근 발송 변수 [${Object.keys(m.kakaoOptions?.variables || {}).join(', ')}] 값길이 [${Object.values(m.kakaoOptions?.variables || {}).map(v => String(v).length).join(', ')}] 버튼 ${JSON.stringify(m.kakaoOptions?.buttons || [])} 오류 ${m.log ? JSON.stringify(m.log).slice(-300) : ''}`);
      for (const m of list) console.log(`[점검] 최근 발송 ${m.dateCreated || ''} ${m.type} ${String(m.to || '').replace(/^(\d{3})\d+(\d{4})$/, '$1-****-$2')} 상태 ${m.statusCode} ${m.statusMessage || m.reason || ''}${m.replacement ? ' (문자 대체)' : ''} 템플릿 ${m.kakaoOptions?.templateId || '-'}`);
    } catch (e) { console.warn(`[점검] 최근 발송 조회 실패: ${e.message}`); }
  }, 2000).unref();
}
