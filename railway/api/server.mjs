// 5CIENCE 운영실 API 입구 서버 (Railway)
// Supabase 와 같은 주소 모양을 만들어서, 화면 코드(supabase-js)는 서버 주소만 바꾸면 그대로 동작해요.
//   /auth/v1/*                 → 로그인 서버 GoTrue (AUTH_URL)
//   /rest/v1/*                 → 자동 API PostgREST (REST_URL)
//   /functions/v1/admin-users  → 이 서버가 직접 처리 (admin-users.mjs, 예전 Edge Function)
//   /config                    → 웹·앱이 시작할 때 읽는 서버 주소 스위치
//   /backup/drive-link, /backup/run → 밤 백업 Drive 연결·지금 백업 (관리자, backup.mjs)
//   /files, /files/<id>, /files/status, /files/copy → 문제은행 그림·한글·화면 사진을 Drive에만 두고 주소만 DB에 (files.mjs)
//   /ppt/<8자>                → 전 과목 수업 PPT 통합본, 강의실 컴퓨터에서 설치 없이 열기 (files.mjs, DB 104)
//   /s/<16자>                 → 첫 수업 설문, 반마다 다른 링크·로그인 없는 학생 화면 (survey.mjs, DB 106)
//   /staff-private/*           → 조교 정보(시급·은행·계좌번호·주민번호), 계약서 PDF, 관리자만·암호로 저장 (staff-private.mjs)
//   /health                    → Railway 상태 확인
//
// 환경 변수
//   JWT_SECRET    GoTrue·PostgREST 와 같은 값 (32자 이상)
//   AUTH_URL      예: http://auth.railway.internal:9999
//   REST_URL      예: http://rest.railway.internal:3000
//   PORT          Railway 가 정해 줌
//   SWITCH_URL, SWITCH_KEY       /config 가 알려 줄 서버 주소·공개 키 (비우면 이 서버 자신)
//   SWITCH_MAINTENANCE           1 이면 직원 앱에 '점검 중' 표시
//   STAFF_DATA_KEY  조교 계좌번호·주민번호 암호 열쇠(16진수 64자). 바꾸거나 잃어버리면 저장된 값을 못 풀어요
//   PUBLIC_URL    이 서버의 공개 주소 (예: https://api-5cience.up.railway.app)
import { wrongNoteSelfTest, readonlyCount } from './selftest.mjs';
import { createServer, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { createHmac } from 'node:crypto';
import { adminUsers } from './admin-users.mjs';
import { startNotionTodos } from './notion-todos.mjs';
import { startNotionRecords } from './notion-records.mjs';
import { startBackup } from './backup.mjs';
import { makeFiles, filesRoute } from './files.mjs';
import { makeStaffPrivate } from './staff-private.mjs';
import { makeSurvey } from './survey.mjs';

const env = k => (process.env[k] ?? '').trim();
export const CFG = {
  jwtSecret: env('JWT_SECRET'),
  authUrl: env('AUTH_URL').replace(/\/+$/, ''),
  restUrl: env('REST_URL').replace(/\/+$/, ''),
  publicUrl: env('PUBLIC_URL').replace(/\/+$/, ''),
};

/* ---------- JWT (HS256): anon·service_role 키를 JWT_SECRET 으로 만들어요 ---------- */
const b64u = b => Buffer.from(b).toString('base64url');
export function signJwt(payload, secret = CFG.jwtSecret) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
export function verifyJwt(token, secret = CFG.jwtSecret) {
  const [h, p, s] = String(token).split('.');
  if (!h || !p || !s) return null;
  const want = createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  if (want !== s) return null;
  try {
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (claims.exp && claims.exp * 1000 < Date.now()) return null;
    return claims;
  } catch { return null; }
}
const keyClaims = role => ({ role, iss: '5cience', iat: 1765152000, exp: 2080512000 }); // 2026-12 ~ 2035-12
export const anonKey = () => signJwt(keyClaims('anon'));
export const serviceKey = () => signJwt(keyClaims('service_role'));

/* ---------- 공통 ---------- */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, accept-profile, content-profile, prefer, range, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Expose-Headers': 'content-range, content-location, x-total-count',
  'Access-Control-Max-Age': '86400',
};
export const json = (res, status, body) => {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

// 요청의 Authorization 이 이 서버가 서명한 JWT 가 아니면(없거나, 공개 키 문자열이면) anon 으로 바꿔요.
// supabase-js 는 로그인 전에 공개 키를 Authorization 에 넣어 보내요.
export function bearerFor(req) {
  const raw = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  if (raw && verifyJwt(raw)) return raw;
  return anonKey();
}

const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host', 'proxy-connection', 'te', 'trailer']);
function proxy(req, res, base, path) {
  const target = new URL(base + path);
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k)) headers[k] = v;
  headers.authorization = `Bearer ${bearerFor(req)}`;
  delete headers.apikey;
  headers['x-forwarded-host'] = req.headers.host ?? '';
  headers['x-forwarded-proto'] = 'https';
  const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
  const up = send(target, { method: req.method, headers }, r => {
    const h = { ...CORS };
    for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k) && !k.startsWith('access-control-')) h[k] = v;
    res.writeHead(r.statusCode ?? 502, h);
    r.pipe(res);
  });
  up.on('error', e => { if (!res.headersSent) json(res, 502, { error: '서버에 연결하지 못했어요', detail: e.code }); else res.destroy(); });
  req.pipe(up);
}

export function switchConfig() {
  return {
    url: env('SWITCH_URL') || CFG.publicUrl,
    key: env('SWITCH_URL') ? env('SWITCH_KEY') : anonKey(),
    maintenance: env('SWITCH_MAINTENANCE') === '1',
    message: env('SWITCH_MESSAGE') || '',
  };
}

async function readJson(req, max = 1e6) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw Object.assign(new Error('요청이 너무 커요'), { status: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); }
  catch { throw Object.assign(new Error('요청 형식이 잘못됐어요'), { status: 400 }); }
}

/* ---------- 밤 백업 (backup.mjs) : 관리자만 ---------- */
let BACKUP = null; // startBackup 결과 (DATABASE_URL 이 있을 때)
export const setBackup = b => { BACKUP = b; };
/* 부른 사람. must = 첫 비밀번호를 아직 안 바꿈 (표시만 봐요, DB 109) */
const WHO_SQL = `select p.id, p.name, p.role, p.active, exists (select 1 from auth.users u where u.id = p.id and u.raw_app_meta_data->>'ops_initial_password' = 'true') as must from public.profiles p where p.id = $1`;
async function backupRoute(req, res, p) {
  if (!BACKUP) return json(res, 503, { error: '이 서버에서 밤 백업이 꺼져 있어요' });
  const claims = verifyJwt(String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
  if (!claims?.sub) return json(res, 401, { error: '운영실에 다시 로그인해 주세요' });
  const { rows: [me] } = await BACKUP.db.query(WHO_SQL, [claims.sub]);
  if (!me || me.role !== 'admin' || !me.active) return json(res, 403, { error: '관리자만 할 수 있어요' });
  if (me.must) return json(res, 403, { error: '새 비밀번호로 바꾼 뒤에 할 수 있어요' });
  if (p === '/backup/drive-link') {
    if (req.method === 'DELETE') { await BACKUP.unlink(); return json(res, 200, { ok: true }); }
    if (req.method !== 'POST') return json(res, 405, { error: 'POST만 돼요' });
    try { return json(res, 200, await BACKUP.link(await readJson(req), me)); }
    catch (e) { return json(res, e.status ?? 400, { error: e.message }); }
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 돼요' });
  const r = await BACKUP.run('manual');
  BACKUP.runBank('manual').catch(e => console.warn('문제은행 백업 실패:', e.message)); // 뒤에서 이어서(결과는 backup_runs 에)
  return json(res, r.ok ? 200 : 500, r.ok ? r : { error: r.error });
}

/* ---------- 파일 (files.mjs) ---------- */
let FILES = null;
export const setFiles = f => { FILES = f; };
async function staffOf(req) {
  const claims = verifyJwt(String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
  if (!claims?.sub || !BACKUP) return null;
  const { rows: [me] } = await BACKUP.db.query(WHO_SQL, [claims.sub]);
  return me && me.active && !me.must ? me : null;   // 첫 비밀번호를 바꾸기 전에는 파일도 못 봐요
}
/* ---------- 조교 정보 (staff-private.mjs) : 관리자만. 값은 응답 본문에만 있고 로그·주소에는 없어요 ---------- */
let STAFF = null;
export const setStaffPrivate = x => { STAFF = x; };
async function staffPrivateRoute(req, res, p) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 돼요' });
  const claims = verifyJwt(String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
  if (!claims?.sub) return json(res, 401, { error: '운영실에 다시 로그인해 주세요' });
  if (!STAFF) return json(res, 503, { error: '서버가 준비되는 중이에요. 잠시 뒤 다시 해 주세요' });
  return json(res, 200, await STAFF.handle(claims.sub, p.slice('/staff-private/'.length), await readJson(req, p === '/staff-private/contract-add' ? 14.5e6 : 1e4)));   // 계약서 PDF 10MB = base64 로 약 14MB
}

let SURVEY = null;   // 첫 수업 설문 (survey.mjs)
export const setSurvey = x => { SURVEY = x; };

const publicBase = req => CFG.publicUrl || `https://${req.headers['x-forwarded-host'] || req.headers.host}`;

export const server = createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    const url = new URL(req.url ?? '/', 'http://x');
    const p = url.pathname;
    if (p === '/' || p === '/health') {
      const missing = ['JWT_SECRET', 'AUTH_URL', 'REST_URL'].filter(k => !env(k));
      return json(res, missing.length ? 503 : 200, { ok: !missing.length, missing });
    }
    if (p === '/config') return json(res, 200, switchConfig());
    if (p.startsWith('/auth/v1/')) {
      // 관리자 API 는 서버 안에서만 (service_role 키는 밖으로 안 나가요)
      if (p.startsWith('/auth/v1/admin/')) return json(res, 403, { error: '허용되지 않은 주소예요' });
      return proxy(req, res, CFG.authUrl, p.slice('/auth/v1'.length) + url.search);
    }
    if (p.startsWith('/rest/v1/')) return proxy(req, res, CFG.restUrl, p.slice('/rest/v1'.length) + url.search);
    if (p === '/functions/v1/admin-users') {
      if (req.method !== 'POST') return json(res, 405, { error: 'POST만 돼요' });
      const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
      const body = await readJson(req);
      const out = await adminUsers({ token, body, cfg: CFG, serviceKey: serviceKey() });
      return json(res, out.status, out.body);
    }
    if (p === '/backup/drive-link' || p === '/backup/run') return await backupRoute(req, res, p);
    if (p === '/files' || p.startsWith('/files/') || p.startsWith('/ppt/')) return await filesRoute(req, res, p, { FILES, staffOf, readBody: readJson, json, CORS, publicBase });
    if (p.startsWith('/s/')) return SURVEY ? await SURVEY(req, res, p, { json, readBody: readJson }) : json(res, 503, { error: '서버가 준비되는 중이에요. 잠시 뒤 다시 열어 주세요' });
    if (p.startsWith('/staff-private/')) return await staffPrivateRoute(req, res, p);   // await 가 있어야 거절(403 등)이 아래 catch 로 가요
    return json(res, 404, { error: '없는 주소예요' });
  } catch (e) {
    return json(res, e.status ?? 500, { error: e.message ?? '처리하지 못했어요' });
  }
});

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  if (CFG.jwtSecret.length < 32) console.warn('경고: JWT_SECRET 이 비었거나 32자보다 짧아요');
  const port = Number(env('PORT') || 8080);
  // Railway 는 IPv6(::)로 듣는 게 기본. IPv6 가 없는 곳(로컬 docker 등)은 0.0.0.0 으로
  const host = env('HOST') || '::';
  server.once('error', e => {
    if (e.code !== 'EAFNOSUPPORT' || host !== '::') throw e;
    server.listen(port, '0.0.0.0', () => console.log(`API 입구 서버: 0.0.0.0:${port}`));
  });
  server.listen(port, host, () => console.log(`API 입구 서버: ${host} ${port} · 공개 키(anon, 화면·앱용): ${anonKey()}`));
  // 할 일 → 선생님 노션 (NOTION_TOKEN·NOTION_TODO_PAGE 가 있을 때만)
  startNotionTodos(env).catch(e => console.warn('노션 할 일 동기화를 켜지 못했어요:', e.message));
  // 운영실 기록(반·학생·수업·출결·숙제·성적·클리닉·월말 평가) → 같은 노션 페이지 아래 분야별 데이터베이스
  startNotionRecords(env).catch(e => console.warn('노션 운영실 기록 동기화를 켜지 못했어요:', e.message));
  // 매일 밤 전체 기록 엑셀 → 선생님 Google Drive
  startBackup(env).then(b => { setBackup(b); if (!b) return; setFiles(makeFiles({ db: b.db })); setSurvey(makeSurvey({ db: b.db, secret: CFG.jwtSecret }));
    setStaffPrivate(makeStaffPrivate({ db: b.db, key: env('STAFF_DATA_KEY'), files: FILES.sealed })); STAFF.check().catch(e => console.warn('조교 정보 확인 실패:', e.code || e.name));
    // FILES_COPY_ON_START=1 이면 시작 20초 뒤 예전 DB 그림·한글·화면 사진을 Drive로 '복사만' 해요(원본은 그대로, 이미 확인된 사본은 건너뜀). 진행은 로그로 봐요
    if (env('FILES_COPY_ON_START') === '1') setTimeout(() => { try { FILES.startCopy({ name: '서버 시작(FILES_COPY_ON_START)' }); } catch (e) { console.warn('Drive 복사를 시작하지 못했어요:', e.message); } }, 20e3);
    // WRONG_NOTE_SELFTEST=1 이면 시작 15초 뒤 오답노트 081(다시 만들어도 푼 기록 유지)을 실제 DB에서 시험하고 되돌려요
    if (env('READONLY_COUNT') === '1') setTimeout(() => readonlyCount(b.db).catch(e => console.warn('개수 세기:', e.message)), 10e3);
    if (env('WRONG_NOTE_SELFTEST') === '1') setTimeout(() => wrongNoteSelfTest(b.db).catch(e => console.warn('오답노트 시험:', e.message)), 15e3);
    // 통합본(104)은 켤 때마다 자료실 줄을 맞추고 미리 받아 둬요(첫 사람이 기다리지 않게)
    setTimeout(() => { FILES.linkPpt(CFG.publicUrl || (env('RAILWAY_PUBLIC_DOMAIN') ? `https://${env('RAILWAY_PUBLIC_DOMAIN')}` : '')).catch(e => console.warn('통합본 준비 실패:', e.message)); }, 5e3);
    // FILES_CLEAR_ON_START=1 이면 시작 30초 뒤 DB 비우기(Drive 사본이 확인된 값만 주소로) + VACUUM FULL 을 한 번 해요. 끝나면 0 으로 돌려 두세요
    // 수업 HTML: 아직 못 가져온 강의(done_at 이 빈 줄)가 있으면 켤 때 저절로 가져와요. LESSON_IMPORT_ON_START=1 이면 기다리는 것이 없어도 다시 대조해요
    setTimeout(async () => { try { const all = env('LESSON_IMPORT_ON_START') === '1'; if (!all && !(await FILES.lessonsWaiting())) return;
      FILES.startLessonImport(CFG.publicUrl || (env('RAILWAY_PUBLIC_DOMAIN') ? `https://${env('RAILWAY_PUBLIC_DOMAIN')}` : ''), all); } catch (e) { console.warn('수업 HTML 가져오기를 시작하지 못했어요:', e.message); } }, 20e3);
if (env('FILES_CLEAR_ON_START') === '1') setTimeout(() => { try { const base = CFG.publicUrl || (env('RAILWAY_PUBLIC_DOMAIN') ? `https://${env('RAILWAY_PUBLIC_DOMAIN')}` : ''); console.log('DB 비우기 주소:', base); FILES.startClear(base); } catch (e) { console.warn('DB 비우기를 시작하지 못했어요:', e.message); } }, 30e3); }).catch(e => console.warn('밤 백업을 켜지 못했어요:', e.message));
  // 시작하고 몇 초 뒤 내부망으로 auth·rest 가 닿는지 로그에 남겨요 (밖에서 못 볼 때 확인용)
  setTimeout(async () => {
    for (const [name, u] of [['auth', CFG.authUrl + '/health'], ['rest', CFG.restUrl + '/']]) {
      try { const r = await fetch(u, { signal: AbortSignal.timeout(5000) }); console.log(`내부 연결 확인 ${name}: ${r.status}`); }
      catch (e) { console.warn(`내부 연결 확인 ${name}: 실패 (${e.cause?.code || e.message})`); }
    }
  }, 3000).unref();
}
