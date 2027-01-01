// 첫 수업 설문 (정서진 2026-12-31, DB 106). 반마다 다른 링크 /s/<16자>, 로그인 없는 학생용 화면이에요.
//   GET  /s/<16자>        → 화면 (survey-page.mjs)
//   POST /s/<16자>/login  → { name, phone }  이름 + 학생 또는 보호자 번호가 그 반 명부와 맞으면 { key, info }. 번호는 가운데를 가려서 줘요
//   POST /s/<16자>/send   → { key, need, more, year, items, mega, megaNone, prior, message }  바로 명부에 반영해요
// - 명단은 어디에도 보여 주지 않아요. 틀린 이유도 나눠서 알려 주지 않아요(누가 다니는지 알아낼 수 없게).
// - 이름·반·학생 번호·보호자 번호를 고친 것은 hold 에 두고 관리자가 확인해야 바뀌어요.
// - 학원에는 만 14세부터 등록해서 나이를 따로 묻지 않아요(대표 결정 2026-12-31). 명부 생일이 만 14세 미만일 때만 막아요.
// - 링크가 열려 있는 동안 학생이 다시 낼 수 있어요(대표 결정 2027-01-01). 예전 답은 reopened 로 남고, 아직 확인 안 한 것은 새 답으로 이어져요.
// - 보호자 이름은 묻지 않아요(대표 결정 2027-01-01). 명부에 있는 이름은 그대로 둬요.
// - 값은 주소·로그에 넣지 않아요.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { page } from './survey-page.mjs';

const fail = (status, message) => Object.assign(new Error(message), { status });
const digits = v => String(v ?? '').replace(/\D/g, '');
const one = v => String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
const bare = v => one(v).replace(/\s/g, '');
const SENT = '방금 낸 설문이 이미 들어왔어요. 더 고치려면 링크를 다시 열어 주세요';
const YOUNG = '만 14세가 안 됐으면 보호자 동의가 필요해요. 쌤께 말해 주세요';
export const GRADES = ['중1', '중2', '중3', '고1', '고2', '고3', 'N수'];
export const RELS = ['어머니', '아버지', '할머니', '할아버지', '기타'];
export const PRIORS = ['통합과학1', '통합과학2', '물리학', '화학', '생명과학', '지구과학'];
export const maskPhone = v => { const d = digits(v); return d.length < 9 ? '' : `${d.slice(0, 3)}-${'*'.repeat(d.length - 7)}-${d.slice(-4)}`; };
export const maskId = v => { const a = [...one(v)]; return a.slice(0, 2).join('') + '***'; };

// [칸, 이름, 화면에 보일 값, 확인(틀리면 문구), 관리자 확인이 필요한지]
const text = (max, l) => v => { v = one(v); if (!v) throw fail(400, `${l}을(를) 적어 주세요`); if (v.length > max) throw fail(400, `${l}이(가) 너무 길어요`); return v; };
const pick = (list, l) => v => { if (!list.includes(v)) throw fail(400, `${l}을(를) 골라 주세요`); return v; };
const phone = l => v => { const d = digits(v); if (!/^01\d{8,9}$/.test(d)) throw fail(400, `${l}를 다시 확인해 주세요`); return d; };
export const ITEMS = [
  ['name', '이름', v => one(v), text(20, '이름'), true],
  ['cls', '반', v => one(v), text(40, '반'), true],
  ['school', '학교', v => one(v), text(40, '학교'), false],
  ['grade', '학년', v => one(v), pick(GRADES, '학년'), false],
  ['phone', '학생 휴대전화', maskPhone, phone('학생 휴대전화 번호'), true],
  ['parent_phone', '보호자 휴대전화', maskPhone, phone('보호자 휴대전화 번호'), true],
  ['parent_relation', '보호자와의 관계', v => one(v), pick(RELS, '보호자와의 관계'), false],   // 화면에서는 보호자 휴대전화 옆에 나란히
];
// 보관 기간 (정서진 2026-12-31): 메가 아이디·선행·하고 싶은 말은 수강이 끝나면 바로, 이름·연락처는 3개월, 성적·상담 기록은 동의한 학생만 1년(아니면 3개월). 휴원은 끝난 것이 아니에요
export const consentText = (owner, ask) => {
  const who = `받는 곳: ${owner} · 문의: ${ask}`;
  return {
    need: `${who}\n모으는 것: 이름, 반, 학교, 학년, 학생·보호자 휴대전화, 보호자와의 관계\n쓰는 곳: 학생 관리, 수업·출결·성적 안내, 수강이 끝난 뒤 마지막 안내와 환불 문의\n보관 기간: 수강이 끝난 뒤 3개월까지. 아래 '1년 보관'에도 동의하면 이름, 반, 학교, 학년만 1년까지 보관하고, 휴대전화 번호와 보호자와의 관계는 그때도 3개월 뒤에 지워요\n동의하지 않을 수 있지만, 그러면 이 설문을 낼 수 없고 안내를 받기 어려워요.`,
    more: `${who}\n모으는 것: 메가스터디 아이디, 선행 여부, 쌤께 하고 싶은 말\n쓰는 곳: 인강 수강 확인, 학습 상담\n보관 기간: 수강이 끝날 때까지. 끝나면 바로 지워요\n동의하지 않아도 불이익은 없어요.`,
    year: `${who}\n보관하는 것: 이름, 반, 학교, 학년, 성적, 상담 기록\n쓰는 곳: 다시 등록했을 때 이어서 공부를 돕기\n보관 기간: 수강이 끝난 뒤 1년까지. 동의하지 않으면 3개월 뒤에 지워요. 휴대전화 번호와 보호자와의 관계는 동의해도 3개월 뒤에 지워요\n동의하지 않아도 불이익은 없어요.`,
  };
};

export function makeSurvey({ db, secret, log = console, now = () => Date.now() }) {
  const mac = s => createHmac('sha256', createHmac('sha256', secret).update('5cience survey key').digest()).update(s).digest('base64url');   // 직원 로그인 토큰과 섞이지 않게 따로 만든 열쇠
  const makeKey = (link, sid, last) => { const b = `${link}.${sid}.${last || 0}.${now() + 60 * 60e3}`;   // last: 마지막 답. 두 번 누르거나 창 두 개로 내면 하나만 받아요
    return `${b}.${mac(b)}`; };
  function readKey(k, link) {
    const [l, sid, last, exp, sig] = String(k ?? '').split('.'), want = Buffer.from(mac(`${l}.${sid}.${last}.${exp}`)), got = Buffer.from(String(sig ?? ''));
    if (want.length !== got.length || !timingSafeEqual(want, got) || l !== link || Number(exp) < now()) throw fail(401, '시간이 지났어요. 이름과 번호를 다시 넣어 주세요');
    return { sid, last };
  }
  // 틀린 횟수만 세요. 같은 와이파이를 쓰는 한 반이 막히지 않게 접속 주소는 넉넉히, 같은 이름은 좁게
  const miss = new Map();
  const count = (k, max, ms) => { const t = now(), a = (miss.get(k) || []).filter(x => t - x < ms); a.length ? miss.set(k, a) : miss.delete(k); if (a.length >= max) throw fail(429, '여러 번 틀려서 잠시 막았어요. 10분 뒤에 다시 하거나 쌤께 말해 주세요'); };
  const add = k => { miss.set(k, [...(miss.get(k) || []), now()]); if (miss.size > 5000) miss.delete(miss.keys().next().value); };

  async function linkOf(c, token) {
    const { rows: [l] } = await c.query(`select l.id, l.class_id, l.owner_text, l.ask_text, l.open and l.closes_on >= (now() at time zone 'Asia/Seoul')::date and k.active as live,
      concat_ws(' ', b.name, k.name) as cls from public.survey_links l join public.classes k on k.id = l.class_id left join public.branches b on b.id = k.branch_id where l.token = $1`, [token]);
    return l;
  }
  const liveLink = async (c, token) => { const l = await linkOf(c, token); if (!l) throw fail(404, '없는 주소예요. 받은 링크를 다시 눌러 주세요'); if (!l.live) throw fail(410, '설문이 끝났어요. 쌤께 말해 주세요'); return l; };
  const SQL = `select s.id, s.name, s.school, s.grade, c.phone, c.parent_phone, c.parent_name, c.parent_relation, i.megastudy_id, i.prior_study,
      i.birthday > ((now() at time zone 'Asia/Seoul')::date - interval '14 years') as young
    from public.students s join public.enrollments e on e.student_id = s.id and e.class_id = $1
    left join public.student_contacts c on c.student_id = s.id left join public.student_info i on i.student_id = s.id where s.active`;
  const lastOf = async (c, l, sid) => (await c.query('select id, reopened, hold, hold_state, message from public.survey_answers where class_id = $1 and student_id = $2 order by submitted_at desc, id desc limit 1', [l.class_id, sid])).rows[0];
  const waiting = a => a && !a.reopened && a.hold_state === 'wait' ? a.hold : {};   // 관리자가 아직 확인 안 한 것. 다시 낼 때는 이 값을 보여 주고 이어 가요

  async function login(token, b, ip) {
    const l = await liveLink(db, token), name = bare(b.name), ph = digits(b.phone);
    if (!name || name.length > 40 || !/^01\d{8,9}$/.test(ph)) throw fail(400, '이름과 휴대전화 번호를 적어 주세요');
    const keys = [[`i:${ip}`, 60], [`n:${l.id}:${name}`, 8], [`l:${l.id}`, 300]];
    for (const [k, max] of keys) count(k, max, 10 * 60e3);
    const { rows } = await db.query(SQL, [l.class_id]);
    const me = rows.filter(s => bare(s.name) === name && [s.phone, s.parent_phone].some(p => p && digits(p) === ph));
    if (me.length !== 1) { for (const [k] of keys) add(k); throw fail(403, '이 반에서 맞는 정보를 찾지 못했어요. 이름과 번호를 다시 확인하고, 그래도 안 되면 쌤께 말해 주세요'); }
    const s = me[0];
    if (s.young) throw fail(403, YOUNG);
    const last = await lastOf(db, l, s.id), again = !!last && !last.reopened, cur = { ...s, cls: l.cls, ...waiting(last) };
    return { key: makeKey(l.id, s.id, last?.id), again, info: { items: ITEMS.map(([k, label, show]) => ({ k, label, v: show(cur[k]) })), mega: s.megastudy_id ? maskId(s.megastudy_id) : '', prior: again && !!s.prior_study, said: again && !!last.message }, consent: consentText(l.owner_text, l.ask_text) };
  }

  async function submit(token, b) {
    const c = await db.connect();
    try {
      await c.query('begin');
      const l = await liveLink(c, token), { sid, last: seen } = readKey(b.key, l.id);
      await c.query('select 1 from public.survey_answers where class_id = $1 and student_id = $2 and not reopened for update', [l.class_id, sid]);   // 답 → 학생 순서로 잠가요. survey_hold 와 같은 순서라 서로 기다리다 멈추지 않아요
      await c.query('select 1 from public.students where id = $1 for update', [sid]);
      const s = (await c.query(`${SQL} and s.id = $2`, [l.class_id, sid])).rows[0];
      if (!s) throw fail(403, '이 반 명부에서 찾지 못했어요. 쌤께 말해 주세요');
      const last = await lastOf(c, l, sid), again = !!last && !last.reopened, wait = waiting(last);
      if ((last?.id || '0') !== seen) throw fail(409, SENT);
      if (s.young) throw fail(403, YOUNG);
      if (b.need !== true) throw fail(400, '필수 동의가 있어야 낼 수 있어요');
      if (typeof b.more !== 'boolean') throw fail(400, '선택 동의에 예, 아니요 중 하나를 골라 주세요');
      if (typeof b.year !== 'boolean') throw fail(400, '1년 보관 동의에 예, 아니요 중 하나를 골라 주세요');
      const cur = { ...s, cls: l.cls }, before = {}, changes = {}, hold = {};
      for (const [k, label, show, clean, held] of ITEMS) {
        const a = b.items?.[k], had = !!show(wait[k] ?? cur[k]);
        if (a?.ok === true) { if (!had) throw fail(400, `${label}이(가) 비어 있어요. 적어 주세요`); if (k in wait) { before[k] = cur[k] ?? null; hold[k] = wait[k]; } continue; }
        if (a?.v === undefined) throw fail(400, `${label}을(를) 확인해 주세요`);
        const v = clean(a.v), old = k.endsWith('phone') ? digits(cur[k]) : one(cur[k]); if (v === old) continue;
        before[k] = cur[k] ?? null; (held ? hold : changes)[k] = v;
      }
      const final = k => hold[k] ?? digits(s[k]);
      if (final('phone') === final('parent_phone')) throw fail(400, '학생 번호와 보호자 번호가 같아요. 다시 확인해 주세요');
      let message = null;
      if (b.more) {   // 선택 동의를 안 하면 보내 와도 버려요
        const mega = one(b.mega), pr = Array.isArray(b.prior?.list) ? PRIORS.filter(x => b.prior.list.includes(x)) : [], memo = one(b.prior?.memo);
        if (mega) { if (mega.length > 60 || !/^[\w.@+-]+$/.test(mega)) throw fail(400, '메가스터디 아이디는 영어와 숫자로 적어 주세요'); if (mega !== s.megastudy_id) { before.megastudy_id = s.megastudy_id; changes.megastudy_id = mega; } }
        else if (b.megaNone === true && s.megastudy_id) { before.megastudy_id = s.megastudy_id; changes.megastudy_id = null; }
        if (memo.length > 200) throw fail(400, '선행 설명은 200자까지 적을 수 있어요');
        if (again && s.prior_study && memo && !pr.length && b.prior?.none !== true) throw fail(400, '선행 설명을 고치려면 과목도 다시 골라 주세요');
        const prior = b.prior?.none === true && !pr.length ? '선행 안 함' : [pr.join(', '), memo].filter(Boolean).join(' / ');
        if (prior && prior !== s.prior_study) { before.prior_study = s.prior_study; changes.prior_study = prior; }
        message = String(b.message ?? '').normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, '').trim() || null;
        if (!message && again) message = last.message;   // 비워 두면 전에 적은 말을 이어 가요(화면에도 그렇게 적혀 있어요)
        if (message && message.length > 1000) throw fail(400, '하고 싶은 말은 1000자까지 적을 수 있어요');
      }
      const has = ks => ks.filter(k => k in changes);
      const st = has(['school', 'grade']); if (st.length) await c.query(`update public.students set ${st.map((k, i) => `${k} = $${i + 2}`)} where id = $1`, [sid, ...st.map(k => changes[k])]);
      for (const [t, ks] of [['student_contacts', has(['parent_name', 'parent_relation'])], ['student_info', has(['megastudy_id', 'prior_study'])]])
        if (ks.length) await c.query(`insert into public.${t} (student_id, ${ks}) values ($1, ${ks.map((_, i) => `$${i + 2}`)}) on conflict (student_id) do update set ${ks.map(k => `${k} = excluded.${k}`)}`, [sid, ...ks.map(k => changes[k])]);
      if (again) await c.query(`update public.survey_answers set reopened = true, hold_state = case when hold_state = 'wait' then 'no' else hold_state end where id = $1`, [last.id]);
      const need = Object.keys(hold).length > 0, tx = consentText(l.owner_text, l.ask_text);
      await c.query(`insert into public.survey_answers (link_id, class_id, student_id, before, changes, hold, hold_state, message, consent) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [l.id, l.class_id, sid, before, changes, hold, need ? 'wait' : null, message, { need: true, more: b.more, year: b.year, owner: l.owner_text, ask: l.ask_text, text: [tx.need, ...(b.more ? [tx.more] : []), ...(b.year ? [tx.year] : [])] }]);
      await c.query(`insert into public.student_events (student_id, kind, content, by_name) values ($1, 'note', $2, '학생 설문')`, [sid, `첫 수업 설문 ${again ? '다시 ' : ''}제출 · ${Object.keys(changes).length ? `바뀐 칸 ${Object.keys(changes).length}개` : '바뀐 것 없음'}${need ? ` · 확인할 것 ${Object.keys(hold).length}개` : ''}`]);
      await c.query('commit'); return { ok: true, hold: need };
    } catch (e) {
      await c.query('rollback').catch(() => {});
      if (e.code === '23505') throw fail(409, SENT);
      if (!e.status) { log.warn('설문 저장 실패:', e.code || e.name); throw fail(500, '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요'); }
      throw e;
    } finally { c.release(); }
  }

  return async function route(req, res, p, { json, readBody }) {
    const m = /^\/s\/([0-9a-f]{16})(?:\/(login|send))?$/.exec(p); if (!m) return json(res, 404, { error: '없는 주소예요. 받은 링크를 다시 눌러 주세요' });
    const [, token, act] = m;
    if (!act) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: '열 수 없는 방법이에요' });
      const l = await linkOf(db, token), nonce = randomBytes(16).toString('base64');
      res.writeHead(l ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
      return res.end(req.method === 'HEAD' ? '' : page({ nonce, cls: l?.cls || '', state: !l ? 'none' : l.live ? 'open' : 'shut', grades: GRADES, rels: RELS, priors: PRIORS }));
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'POST만 돼요' });
    const b = await readBody(req, 2e4), ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
    return json(res, 200, act === 'login' ? await login(token, b || {}, ip) : await submit(token, b || {}));
  };
}
