// 조교 정보: 시급·은행·계좌번호·주민등록번호 (정서진 2026-12-28 "운영자 기능으로 … 적게 해줘")
//   POST /staff-private/list    → 직원 목록 + 시급·은행·계좌 뒤 4자리·주민번호가 있는지
//   POST /staff-private/save    → { user_id, wage?, bank?, account?, rrn? }  (없는 칸은 그대로, null 은 지우기)
//   POST /staff-private/reveal  → { user_id, field: 'account'|'rrn' }  한 칸만, 볼 때마다 기록
//   POST /staff-private/erase   → { user_id }  네 가지 모두 지우기
//   POST /staff-private/log     → { user_id }  누가 언제 봤는지·고쳤는지
// - 관리자만. DB 의 is_admin()(화면 RLS 와 같은 함수)과 첫 비밀번호를 바꿨는지로 매번 확인해요.
// - 계좌번호·주민번호는 여기서 AES-256-GCM 으로 바꿔 ops.staff_private 에 넣어요. 사람·칸 이름을 함께 묶어서 다른 줄로 옮기면 안 풀려요.
// - 열쇠는 STAFF_DATA_KEY(16진수 64자) 하나. DB·저장소·백업에 두지 않아요. 없거나 처음 쓴 열쇠와 다르면 저장·보기를 멈춰요.
// - 값은 주소(URL)·로그·오류 문구·기록 표 어디에도 넣지 않아요.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
const blank = v => v === null || String(v).trim() === '';

/* ---------- 요청 처리 ---------- */
export function makeStaffPrivate({ db, key, log = console }) {
  const box = makeBox(key);
  if (!box) log.warn('조교 정보: 암호 열쇠(STAFF_DATA_KEY)가 없거나 모양이 달라요. 계좌번호·주민번호는 저장하지 않아요');

  // 처음 쓴 열쇠의 지문과 지금 열쇠가 같은지. 지문은 처음 저장할 때 한 번 남겨요
  async function keyState(c, claim = false) {
    if (!box) return 'missing';
    if (claim) await c.query(`insert into ops.staff_private_key(id, kid) values (1, $1) on conflict (id) do update set kid = excluded.kid, made_at = now()
      where not exists (select 1 from ops.staff_private where account_enc is not null or rrn_enc is not null)`, [box.kid]);   // 암호로 저장한 값이 하나도 없을 때만 새 열쇠로 다시 시작
    const { rows: [k] } = await c.query('select kid from ops.staff_private_key where id = 1');
    return !k || k.kid === box.kid ? 'ok' : 'changed';
  }
  const keyError = s => fail(503, s === 'missing' ? '서버에 암호 열쇠가 없어서 계좌번호·주민번호를 다룰 수 없어요' : '서버의 암호 열쇠가 처음과 달라요. 예전 열쇠로 되돌리거나, 저장된 계좌번호·주민번호를 지우고 다시 적어 주세요');

  /** 로그인한 사람으로 바꿔 관리자인지 확인하고, 한 트랜잭션에서 fn 을 실행해요 */
  async function asAdmin(uid, fn) {
    if (!UUID.test(uid || '')) throw fail(401, '운영실에 다시 로그인해 주세요');
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' }), uid]);
      const { rows: [me] } = await c.query('select p.id, p.name, public.is_admin() as admin, public.must_change_initial_password() as must from public.profiles p where p.id = $1', [uid]);
      if (!me || me.admin !== true) throw fail(403, '관리자만 할 수 있어요');
      if (me.must) throw fail(403, '새 비밀번호로 바꾼 뒤에 할 수 있어요');
      const out = await fn(c, me);
      await c.query('commit');
      return out;
    } catch (e) { await c.query('rollback').catch(() => {}); throw e; }
    finally { c.release(); }
  }
  const target = async (c, id) => {
    if (!UUID.test(id || '')) throw fail(400, '조교를 골라 주세요');
    const { rows: [p] } = await c.query('select id, name from public.profiles where id = $1', [id]);
    if (!p) throw fail(404, '없는 계정이에요');
    return p;
  };
  const note = (c, me, who, action, fields) => c.query('insert into ops.staff_private_log(actor_id, actor_name, user_id, user_name, action, fields) values ($1,$2,$3,$4,$5,$6)', [me.id, me.name || '', who.id, who.name || '', action, fields]);

  const ACT = {
    async list(c) {
      const state = await keyState(c);
      const { rows } = await c.query(`select p.id, p.name, p.role, p.active, s.hourly_wage, s.bank, s.account_enc, s.rrn_enc, s.updated_at
        from public.profiles p left join ops.staff_private s on s.user_id = p.id order by p.active desc, p.name, p.id`);
      return { key: state, people: rows.map(r => {
        let last4 = null;
        if (r.account_enc && state === 'ok') { try { last4 = box.open(r.id, 'account', r.account_enc).replace(/\D/g, '').slice(-4); } catch {} }
        return { id: r.id, name: r.name, role: r.role, active: r.active, wage: r.hourly_wage, bank: r.bank, account: !!r.account_enc, account_last4: last4, rrn: !!r.rrn_enc, updated_at: r.updated_at };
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
      if (!Object.hasOwn(ACT, action)) throw fail(404, '없는 주소예요');
      try { return await asAdmin(uid, (c, me) => ACT[action](c, me, body && typeof body === 'object' ? body : {})); }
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
