// 조교 정보: 시급·은행·계좌번호·주민등록번호 (정서진 2026-12-28 "운영자 기능으로 … 적게 해줘")
//   POST /staff-private/list    → 직원 목록 + 시급·은행·계좌 뒤 4자리·주민번호가 있는지
//   POST /staff-private/save    → { user_id, wage?, bank?, account?, rrn? }  (없는 칸은 그대로, null 은 지우기)
//   POST /staff-private/reveal  → { user_id, field: 'account'|'rrn' }  한 칸만, 볼 때마다 기록
//   POST /staff-private/erase   → { user_id }  네 가지 모두 지우기
//   POST /staff-private/log     → { user_id }  누가 언제 봤는지·고쳤는지
//   POST /staff-private/contract-add  → { user_id, name, data(PDF base64) }  계약서 넣기 (10MB, 한 사람 10개까지)
//   POST /staff-private/contract-get  → { id }  계약서 받기 { name, data }, 받을 때마다 기록
//   POST /staff-private/contract-del  → { id }  계약서 지우기 (Drive 의 암호 파일은 휴지통으로)
// - 관리자만. DB 의 is_admin()(화면 RLS 와 같은 함수)과 첫 비밀번호를 바꿨는지로 매번 확인해요.
// - 계좌번호·주민번호는 여기서 AES-256-GCM 으로 바꿔 ops.staff_private 에 넣어요. 사람·칸 이름을 함께 묶어서 다른 줄로 옮기면 안 풀려요.
// - 열쇠는 STAFF_DATA_KEY(16진수 64자) 하나. DB·저장소·백업에 두지 않아요. 없거나 처음 쓴 열쇠와 다르면 저장·보기를 멈춰요.
// - 값은 주소(URL)·로그·오류 문구·기록 표 어디에도 넣지 않아요.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PDF = 10 * 1024 * 1024, MAX_CONTRACTS = 10, MAGIC = Buffer.from('5CPDF1');
const SECRET = { account: 'account_enc', rrn: 'rrn_enc' };
const fail = (status, message) => Object.assign(new Error(message), { status });

/* ---------- 암호 ---------- */
export function makeBox(hex) {
  if (!/^[0-9a-f]{64}$/i.test(String(hex || ''))) return null;
  const key = Buffer.from(hex, 'hex');
  const kid = createHmac('sha256', key).update('5cience staff data key id').digest('hex').slice(0, 16);
  const aad = (uid, field) => Buffer.from(`${String(uid).toLowerCase()}|${field}`);
  return {
    kid,
    seal(uid, field, text) {
      const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv); c.setAAD(aad(uid, field));
      const body = Buffer.concat([c.update(String(text), 'utf8'), c.final(), c.getAuthTag()]);
      return `v1.${kid}.${iv.toString('base64url')}.${body.toString('base64url')}`;
    },
    open(uid, field, sealed) {
      const [v, k, iv, body] = String(sealed).split('.');
      if (v !== 'v1' || k !== kid) throw fail(503, '저장할 때 쓴 암호 열쇠와 지금 서버의 열쇠가 달라서 풀 수 없어요');
      const b = Buffer.from(body, 'base64url'), d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
      d.setAAD(aad(uid, field)); d.setAuthTag(b.subarray(-16));
      try { return Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString('utf8'); }
      catch { throw fail(500, '저장된 값이 바뀌었거나 깨져서 풀 수 없어요'); }
    },
    /* 파일: 표시(6) + 열쇠 지문(16) + iv(12) + 암호 + 확인값(16) */
    sealFile(uid, id, buf) {
      const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv); c.setAAD(aad(uid, `contract|${id}`));
      return Buffer.concat([MAGIC, Buffer.from(kid), iv, c.update(buf), c.final(), c.getAuthTag()]);
    },
    openFile(uid, id, b) {
      if (b.length < 51 || !b.subarray(0, 6).equals(MAGIC)) throw fail(500, '저장된 계약서가 바뀌었거나 깨져서 열 수 없어요');
      if (b.subarray(6, 22).toString() !== kid) throw fail(503, '저장할 때 쓴 암호 열쇠와 지금 서버의 열쇠가 달라서 풀 수 없어요');
      const d = createDecipheriv('aes-256-gcm', key, b.subarray(22, 34)); d.setAAD(aad(uid, `contract|${id}`)); d.setAuthTag(b.subarray(-16));
      try { return Buffer.concat([d.update(b.subarray(34, -16)), d.final()]); }
      catch { throw fail(500, '저장된 계약서가 바뀌었거나 깨져서 열 수 없어요'); }
    },
  };
}

/* ---------- 형식 확인 (틀려도 문구에 값을 넣지 않아요) ---------- */
export function cleanRrn(v) {
  const d = String(v).replace(/[\s-]/g, '');
  if (!/^\d{13}$/.test(d)) throw fail(400, '주민번호는 숫자 13자리예요');
  // 2020년 10월부터 뒤 번호가 임의 번호라 끝자리 검산은 하지 않고, 생년월일과 7번째 숫자만 봐요 (5~8 은 외국인등록번호)
  const g = +d[6], y = ([1, 2, 5, 6].includes(g) ? 1900 : [3, 4, 7, 8].includes(g) ? 2000 : 1800) + +d.slice(0, 2), m = +d.slice(2, 4), day = +d.slice(4, 6), t = new Date(Date.UTC(y, m - 1, day));
  if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== day || t > new Date()) throw fail(400, '주민번호 앞 6자리(생년월일)와 7번째 숫자를 다시 확인해 주세요');
  return `${d.slice(0, 6)}-${d.slice(6)}`;
}
export function cleanAccount(v) {
  const s = String(v).trim().replace(/\s+/g, '');
  if (!/^\d[\d-]*\d$/.test(s) || /--/.test(s)) throw fail(400, '계좌번호는 숫자와 - 만 적어 주세요');
  const n = s.replace(/-/g, '').length;
  if (n < 8 || n > 16) throw fail(400, '계좌번호 자릿수를 확인해 주세요 (숫자 8~16자리)');
  return s;
}
export function cleanWage(v) {
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,\s원]/g, ''));
  if (!Number.isInteger(n) || n < 1 || n > 1000000) throw fail(400, '시급은 1원부터 100만 원까지 숫자로 적어 주세요');
  return n;
}
export function cleanBank(v) {
  const s = String(v).trim();
  if (s.length > 30 || /\d{4,}/.test(s)) throw fail(400, '은행 칸에는 은행 이름만 적어 주세요');
  return s;
}
export function cleanPdf(data, name) {
  if (typeof data !== 'string' || !data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw fail(400, 'PDF 파일을 골라 주세요');
  const buf = Buffer.from(data, 'base64');
  if (buf.length > MAX_PDF) throw fail(413, 'PDF가 너무 커요 (10MB까지)');
  if (!buf.subarray(0, 1024).includes('%PDF-')) throw fail(400, 'PDF 파일만 넣을 수 있어요');
  if (!buf.subarray(-4096).includes('%%EOF')) throw fail(400, 'PDF가 끝까지 저장되지 않은 파일이에요. PDF를 다시 만들어 넣어 주세요');
  const n = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\p{Nd}(?:[^\p{L}\p{Nd}]*\p{Nd}){9,}/gu, '').replace(/\s+/g, ' ').trim().replace(/\.pdf$/i, '').slice(0, 110).trim();
  return { buf, name: `${n || '계약서'}.pdf` };
}
const blank = v => v === null || String(v).trim() === '';

/* ---------- 요청 처리 ---------- */
export function makeStaffPrivate({ db, key, log = console, files = null }) {
  const box = makeBox(key);
  if (!box) log.warn('조교 정보: 암호 열쇠(STAFF_DATA_KEY)가 없거나 모양이 달라요. 계좌번호·주민번호는 저장하지 않아요');

  // 처음 쓴 열쇠의 지문과 지금 열쇠가 같은지. 지문은 처음 저장할 때 한 번 남겨요
  async function keyState(c, claim = false) {
    if (!box) return 'missing';
    if (claim) await c.query(`insert into ops.staff_private_key(id, kid) values (1, $1) on conflict (id) do update set kid = excluded.kid, made_at = now()
      where not exists (select 1 from ops.staff_private where account_enc is not null or rrn_enc is not null) and not exists (select 1 from ops.staff_contracts)`, [box.kid]);   // 암호로 저장한 값이 하나도 없을 때만 새 열쇠로 다시 시작
    const { rows: [k] } = await c.query('select kid from ops.staff_private_key where id = 1');
    return !k || k.kid === box.kid ? 'ok' : 'changed';
  }
  const keyError = s => fail(503, s === 'missing' ? '서버에 암호 열쇠가 없어서 계좌번호·주민번호를 다룰 수 없어요' : '서버의 암호 열쇠가 처음과 달라요. 예전 열쇠로 되돌리거나, 저장된 계좌번호·주민번호를 지우고 다시 적어 주세요');

  /** 로그인한 사람으로 바꿔 관리자인지 확인하고, 한 트랜잭션에서 fn 을 실행해요 */
  async function asAdmin(uid, fn) {
    if (!UUID.test(uid || '')) throw fail(401, '운영실에 다시 로그인해 주세요');
    const c = await db.connect(); let sent = false;
    try {
      await c.query('begin');
      await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' }), uid]);
      const { rows: [me] } = await c.query('select p.id, p.name, public.is_admin() as admin, public.must_change_initial_password() as must from public.profiles p where p.id = $1', [uid]);
      if (!me || me.admin !== true) throw fail(403, '관리자만 할 수 있어요');
      if (me.must) throw fail(403, '새 비밀번호로 바꾼 뒤에 할 수 있어요');
      const out = await fn(c, me);
      sent = true; await c.query('commit');
      return out;
    } catch (e) { if (sent) e.unsure = true; await c.query('rollback').catch(() => {}); throw e; }   // unsure: 저장을 보낸 뒤 끊겨서 됐는지 몰라요
    finally { c.release(); }
  }
  const target = async (c, id) => {
    if (!UUID.test(id || '')) throw fail(400, '조교를 골라 주세요');
    const { rows: [p] } = await c.query('select id, name from public.profiles where id = $1', [id]);
    if (!p) throw fail(404, '없는 계정이에요');
    return p;
  };
  const note = (c, me, who, action, fields) => c.query('insert into ops.staff_private_log(actor_id, actor_name, user_id, user_name, action, fields) values ($1,$2,$3,$4,$5,$6)', [me.id, me.name || '', who.id, who.name || '', action, fields]);

  /* 계약서: Drive 를 기다리는 동안 DB 연결을 붙잡지 않게 '확인 → Drive → 적기'로 나눠요 (한 트랜잭션에 넣으면 여럿이 쓸 때 연결이 모자라 서로 기다려요) */
  const drive = async fn => {
    if (!files) throw fail(503, '서버에 Google Drive가 연결되지 않아서 계약서를 다룰 수 없어요');
    try { return await fn(); } catch (e) { log.warn(`조교 계약서 Drive 실패: ${e.status || e.name}`); if (e.status === 404) throw fail(502, 'Google Drive에서 계약서 파일을 찾지 못했어요. 연결된 Google 계정이 바뀌었는지 확인해 주세요'); throw fail(502, 'Google Drive에 닿지 못했어요. 잠시 뒤 다시 해 주세요. 계속 안 되면 \'기록 내보내기 → 밤 백업\'에서 Drive를 다시 연결해 주세요'); }
  };
  const contract = async (c, id) => {
    if (!UUID.test(id || '')) throw fail(400, '계약서를 골라 주세요');
    const { rows: [d] } = await c.query('select id, user_id, name, sha256, drive_id from ops.staff_contracts where id = $1', [id]);
    if (!d) throw fail(404, '없는 계약서예요. 화면을 새로 열어 주세요');
    return { d, who: await target(c, d.user_id) };
  };
  const room = async (c, who) => {
    const { rows: [n] } = await c.query('select count(*)::int n from ops.staff_contracts where user_id = $1', [who.id]);
    if (n.n >= MAX_CONTRACTS) throw fail(400, `한 사람에 ${MAX_CONTRACTS}개까지 넣을 수 있어요. 안 쓰는 것을 지워 주세요`);
  };
  const DOC = {
    async 'contract-add'(uid, b) {
      const { who, pdf } = await asAdmin(uid, async c => {
        const who = await target(c, b.user_id), pdf = cleanPdf(b.data, b.name), s = await keyState(c, true);
        if (s !== 'ok') throw keyError(s);
        await room(c, who); return { who, pdf };
      });
      const id = randomUUID(), sum = createHash('sha256').update(pdf.buf).digest('hex');
      const driveId = await drive(() => files.put(`${id}.bin`, box.sealFile(who.id, id, pdf.buf))).catch(e => { log.warn(`조교 계약서: Drive에 올렸는지 몰라요. 암호 파일이 남았을 수 있어요 (${id}.bin)`); throw e; });   // Drive 에는 이름도 내용도 알아볼 수 없게
      try {
        await asAdmin(uid, async (c, me) => {
          await c.query('select pg_advisory_xact_lock(hashtext($1))', ['staff_contracts ' + who.id]);   // 동시에 넣어도 개수를 넘지 않게
          await room(c, who);
          const s = await keyState(c, true); if (s !== 'ok') throw keyError(s);
          await c.query('insert into ops.staff_contracts(id, user_id, name, bytes, sha256, drive_id, created_by) values ($1,$2,$3,$4,$5,$6,$7)', [id, who.id, pdf.name, pdf.buf.length, sum, driveId, me.id]);
          await note(c, me, who, 'save', ['contract']);
        });
      } catch (e) {
        // 저장을 보내기 전에 실패했을 때만 Drive 파일을 치워요. 보낸 뒤 끊겼으면 늦게라도 저장될 수 있어서 절대 치우지 않고 로그만 남겨요
        if (!e.unsure) { await files.trash(driveId).catch(() => log.warn(`조교 계약서: 저장하지 못한 암호 파일이 Drive에 남았어요 (${id}.bin)`)); throw e; }
        const saved = await db.query('select 1 from ops.staff_contracts where id = $1', [id]).then(r => r.rowCount > 0, () => false);
        if (saved) return { ok: true, id };
        log.warn(`조교 계약서: 저장됐는지 몰라서 Drive 파일을 남겼어요 (${id}.bin)`);
        throw fail(503, '저장됐는지 확인하지 못했어요. 화면을 새로 열어 계약서가 있는지 본 뒤, 없으면 다시 넣어 주세요');
      }
      return { ok: true, id };
    },
    async 'contract-get'(uid, b) {
      const { d, who } = await asAdmin(uid, async c => { const r = await contract(c, b.id), s = await keyState(c); if (s !== 'ok') throw keyError(s); return r; });
      const buf = box.openFile(who.id, d.id, await drive(() => files.get(d.drive_id)));
      if (createHash('sha256').update(buf).digest('hex') !== d.sha256) throw fail(500, '저장된 계약서가 바뀌었거나 깨져서 열 수 없어요');
      await asAdmin(uid, (c, me) => note(c, me, who, 'view', ['contract']));   // 기록이 남아야 파일이 나가요
      return { name: d.name, data: buf.toString('base64') };
    },
    async 'contract-del'(uid, b) {
      const { d, who } = await asAdmin(uid, c => contract(c, b.id));
      await drive(() => files.trash(d.drive_id));   // Drive 에서 못 치우면 줄도 그대로 둬요. 이미 휴지통이어도 괜찮아요
      await asAdmin(uid, async (c, me) => { const r = await c.query('delete from ops.staff_contracts where id = $1', [d.id]); if (r.rowCount) await note(c, me, who, 'erase', ['contract']); });
      return { ok: true };
    },
  };

  const ACT = {
    async list(c) {
      const state = await keyState(c);
      const { rows } = await c.query(`select p.id, p.name, p.role, p.active, s.hourly_wage, s.bank, s.account_enc, s.rrn_enc, s.updated_at
        from public.profiles p left join ops.staff_private s on s.user_id = p.id order by p.active desc, p.name, p.id`);
      const { rows: docs } = await c.query('select id, user_id, name, bytes, created_at from ops.staff_contracts order by created_at desc, id');
      return { key: state, people: rows.map(r => {
        let last4 = null;
        if (r.account_enc && state === 'ok') { try { last4 = box.open(r.id, 'account', r.account_enc).replace(/\D/g, '').slice(-4); } catch {} }
        return { id: r.id, name: r.name, role: r.role, active: r.active, wage: r.hourly_wage, bank: r.bank, account: !!r.account_enc, account_last4: last4, rrn: !!r.rrn_enc, updated_at: r.updated_at,
          contracts: docs.filter(d => d.user_id === r.id).map(({ user_id, ...d }) => d) };
      }) };
    },
    async save(c, me, b) {
      const who = await target(c, b.user_id), has = k => Object.hasOwn(b, k), v = {}, fields = [];
      if (has('wage')) { v.hourly_wage = blank(b.wage) ? null : cleanWage(b.wage); fields.push('wage'); }
      if (has('bank')) { v.bank = blank(b.bank) ? null : cleanBank(b.bank); fields.push('bank'); }
      if (has('account')) { v.account_enc = blank(b.account) ? null : cleanAccount(b.account); fields.push('account'); }
      if (has('rrn')) { v.rrn_enc = blank(b.rrn) ? null : cleanRrn(b.rrn); fields.push('rrn'); }
      if (!fields.length) throw fail(400, '바꾼 칸이 없어요');
      if (v.account_enc || v.rrn_enc) {
        const s = await keyState(c, true); if (s !== 'ok') throw keyError(s);
        for (const [f, col] of Object.entries(SECRET)) if (v[col]) v[col] = box.seal(who.id, f, v[col]);
      }
      const cols = Object.keys(v);
      const { rows: [r] } = await c.query(`insert into ops.staff_private(user_id, updated_by, ${cols.join(', ')}) values ($1, $2, ${cols.map((_, i) => `$${i + 3}`).join(', ')})
        on conflict (user_id) do update set updated_at = now(), updated_by = excluded.updated_by, ${cols.map(k => `${k} = excluded.${k}`).join(', ')} returning *`, [who.id, me.id, ...cols.map(k => v[k])]);
      if (r.account_enc && !r.bank) throw fail(400, '어느 은행 계좌인지 은행도 골라 주세요');
      if (r.hourly_wage == null && !r.bank && !r.account_enc && !r.rrn_enc) await c.query('delete from ops.staff_private where user_id = $1', [who.id]);
      await note(c, me, who, 'save', fields);
      return { ok: true };
    },
    async reveal(c, me, b) {
      const col = Object.hasOwn(SECRET, String(b.field)) ? SECRET[b.field] : null;
      if (!col) throw fail(400, '볼 칸을 골라 주세요');
      const who = await target(c, b.user_id);
      const { rows: [r] } = await c.query(`select ${col} as v from ops.staff_private where user_id = $1`, [who.id]);
      if (!r?.v) throw fail(404, '적어 둔 값이 없어요');
      const s = await keyState(c); if (s !== 'ok') throw keyError(s);
      const value = box.open(who.id, b.field, r.v);
      await note(c, me, who, 'view', [b.field]);   // 기록이 남지 않으면 값도 안 나가요(같은 트랜잭션)
      return { value };
    },
    async erase(c, me, b) {
      const who = await target(c, b.user_id);
      const { rowCount } = await c.query('delete from ops.staff_private where user_id = $1', [who.id]);
      if (rowCount) await note(c, me, who, 'erase', ['wage', 'bank', 'account', 'rrn']);
      return { ok: true, erased: rowCount };
    },
    async log(c, me, b) {
      const who = await target(c, b.user_id);
      const { rows } = await c.query('select at, actor_name, action, fields from ops.staff_private_log where user_id = $1 order by at desc, id desc limit 30', [who.id]);
      return { log: rows };
    },
  };

  return {
    async handle(uid, action, body) {
      const b = body && typeof body === 'object' ? body : {};
      if (!Object.hasOwn(ACT, action) && !Object.hasOwn(DOC, action)) throw fail(404, '없는 주소예요');
      try { return await (Object.hasOwn(DOC, action) ? DOC[action](uid, b) : asAdmin(uid, (c, me) => ACT[action](c, me, b))); }
      catch (e) {
        if (e.status) throw e;
        log.warn(`조교 정보 ${action} 실패: ${e.code || e.name}`);   // DB 오류 문구에는 값이 섞일 수 있어서 코드만 남겨요
        throw fail(e.code === '42P01' ? 503 : 500, e.code === '42P01' ? '서버 업데이트가 끝나면 쓸 수 있어요' : '처리하지 못했어요. 잠시 뒤 다시 해 주세요');
      }
    },
    /** 서버가 켜질 때 열쇠가 그대로인지 로그로 남겨요 (값은 안 찍어요) */
    async check() {
      const c = await db.connect();
      try { const s = await keyState(c), { rows: [n] } = await c.query('select count(*)::int n from ops.staff_private'); log.log(`조교 정보: 암호 열쇠 ${{ ok: '정상', missing: '없음', changed: '처음과 다름(확인 필요)' }[s]} · 지문 ${box ? box.kid : '-'} · 저장된 사람 ${n.n}명`); return s; }
      finally { c.release(); }
    },
  };
}
