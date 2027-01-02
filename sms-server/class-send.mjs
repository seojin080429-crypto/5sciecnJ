// 조교 공지사항 발송 (정서진 2026-12-28 "조교한테도 열어줘")
// 조교 앱은 전화번호를 볼 수도, 보낼 수도 없어요. 반·학생·받는 사람(학부모/학생)만 보내면
// 이 서버가 담당 반인지 확인하고(DB의 can_see_class 그대로), 번호를 직접 찾아 보내고, message_log 에 보낸 사람까지 남겨요.
// 응답·로그·오류 문구에는 번호가 들어가지 않아요. 관리자 발송(/send)은 그대로예요.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE = /^0\d{8,10}$/;
const LABEL = { parent: '학부모', student: '학생' };
const MAX_ITEMS = 500;
const digits = v => String(v ?? '').replace(/\D/g, '');
const fail = (status, message) => Object.assign(new Error(message), { status });
const varName = k => (/^#\{.+\}$/.test(k) ? k : `#{${k}}`);
/** 솔라피 오류 문구에 번호가 섞여 와도 조교에게는 가려요 */
export const hidePhones = s => String(s ?? '').replace(/(?:\+?82[-\s]?|0)\d{1,2}[-\s]?\d{3,4}[-\s]?\d{4}(?!\d)/g, '(번호)');

/** 알림톡 기록용 본문: 앱이 보낸 글을 믿지 않고 승인된 템플릿에 변수를 채워 만들어요 */
export function renderTemplate(info, templateId, variables) {
  const v = Object.fromEntries(Object.entries(variables || {}).map(([k, x]) => [varName(k), String(x ?? '')]));
  if (!info?.content) return [`[알림톡 ${templateId}]`, ...Object.entries(v).map(([k, x]) => `${k} ${x}`)].join('\n');
  return String(info.content).replace(/#\{[^}]+\}/g, k => v[k] ?? '');
}

/** db: pg Pool, send(body) → 서버 send 결과, status(groupId) → 서버 status 결과, templateInfo(id) → 승인 템플릿 */
export function makeClassSend({ db, send, status, templateInfo = async () => null, log = console }) {
  /** 로그인한 사람의 눈으로 DB를 읽어요: 앱의 RLS가 쓰는 함수(can_see_class 등)를 그대로 써서 기준이 갈라지지 않게 */
  async function asUser(userId, fn) {
    if (!UUID.test(userId || '')) throw fail(401, '로그인이 필요해요');
    const c = await db.connect();
    try {
      await c.query('begin read only');
      await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify({ sub: userId, role: 'authenticated' }), userId]);
      return await fn(c);
    } finally { await c.query('rollback').catch(() => {}); c.release(); }
  }
  async function guardStaff(c, userId) {
    const me = (await c.query(`select role, active, public.must_change_initial_password() must from public.profiles where id = $1`, [userId])).rows[0];
    if (!me || !me.active || !['ta', 'admin'].includes(me.role)) throw fail(403, '쓸 수 없는 계정이에요. 관리자에게 물어봐 주세요');
    if (me.must) throw fail(403, '새 비밀번호로 바꾼 뒤에 보낼 수 있어요');
  }
  async function guardClass(c, userId, classId) {
    await guardStaff(c, userId);
    if (typeof classId !== 'string' || !classId || classId.length > 100) throw fail(400, '반을 골라 주세요');
    if ((await c.query('select public.can_see_class($1) ok', [classId])).rows[0].ok !== true) throw fail(403, '담당 반 학생에게만 보낼 수 있어요');
  }
  const roster = (c, classId, ids = null) => c.query(`select s.id, sc.phone, sc.parent_phone from public.enrollments e
      join public.students s on s.id = e.student_id and s.active
      left join public.student_contacts sc on sc.student_id = s.id
      where e.class_id = $1 and ($2::uuid[] is null or s.id = any($2::uuid[]))`, [classId, ids]).then(r => r.rows);

  /** 번호가 있는지만 (번호 자체는 안 돌려줘요) */
  async function contacts(userId, classId) {
    return asUser(userId, async c => { await guardClass(c, userId, classId);
      return { contacts: (await roster(c, classId)).map(s => ({ student_id: s.id, student: PHONE.test(digits(s.phone)), parent: PHONE.test(digits(s.parent_phone)) })) }; });
  }

  async function sendToClass(userId, body) {
    const classId = body?.class_id, channel = body?.channel, items = body?.items;
    if (channel !== 'ata' && channel !== 'sms') throw fail(400, '보내는 방법이 올바르지 않아요');
    if (!Array.isArray(items) || !items.length) throw fail(400, '보낼 학생이 없어요');
    if (items.length > MAX_ITEMS) throw fail(400, `한 번에 ${MAX_ITEMS}건까지 보낼 수 있어요`);
    const seen = new Set();
    for (const m of items) {
      if (!m || typeof m !== 'object' || !UUID.test(m.student_id || '') || !Object.hasOwn(LABEL, m.target)) throw fail(400, '받는 사람이 올바르지 않아요');
      if ('to' in m || 'phone' in m) throw fail(400, '번호를 직접 넣어 보낼 수 없어요');
      const ref = `${m.student_id.toLowerCase()}|${m.target}`;
      if (seen.has(ref)) throw fail(400, '같은 사람이 두 번 들어 있어요'); seen.add(ref);
      if (channel === 'ata' && !(typeof m.templateId === 'string' && m.templateId)) throw fail(400, '알림톡 템플릿이 정해지지 않았어요');
      if (channel === 'sms' && !String(m.text ?? '').trim()) throw fail(400, '문자 내용이 비어 있어요');
    }
    const ids = [...new Set(items.map(m => m.student_id.toLowerCase()))];
    const people = await asUser(userId, async c => { await guardClass(c, userId, classId); return roster(c, classId, ids); });
    const by = new Map(people.map(s => [s.id, s]));
    if (ids.some(id => !by.has(id))) throw fail(403, '이 반 학생이 아닌 사람이 들어 있어서 아무에게도 보내지 않았어요');

    const messages = [], meta = new Map(), results = [];
    for (const m of items) {
      const sid = m.student_id.toLowerCase(), ref = `${sid}|${m.target}`, s = by.get(sid), to = digits(m.target === 'parent' ? s.parent_phone : s.phone);
      if (!PHONE.test(to)) { results.push({ ref, ok: false, statusMessage: '번호가 없어요' }); continue; }
      const text = channel === 'ata' ? renderTemplate(await templateInfo(m.templateId).catch(() => null), m.templateId, m.variables) : String(m.text).trim();
      messages.push(channel === 'ata' ? { ref, to, templateId: m.templateId, variables: m.variables || {} } : { ref, to, text, ...(m.subject ? { subject: m.subject } : {}) });
      meta.set(ref, { student_id: sid, target: LABEL[m.target], phone: to, body: text });
    }
    let r = { groupId: null, results: [] };
    if (messages.length) { try { r = await send({ channel, messages }); } catch (e) { throw Object.assign(e, { message: hidePhones(e.message) }); } }
    const rows = (r.results || []).filter(x => x.ok && !x.dup && meta.has(x.ref)).map(x => ({ ...meta.get(x.ref), provider_id: x.messageId || null }));
    let logged = true;
    if (rows.length) {
      try {
        await db.query(`insert into public.message_log (class_id, student_id, template, target, phone, body, channel, status, provider_id, group_id, sent_by)
          select $1, x.student_id, $2, x.target, x.phone, x.body, $3, $4, x.provider_id, $5, $6 from jsonb_to_recordset($7::jsonb) x(student_id uuid, target text, phone text, body text, provider_id text)`,
          [classId, String(body.template || '').slice(0, 100) || null, channel === 'ata' ? '알림톡' : '문자', r.dryRun ? 'test' : 'accepted', r.groupId || null, userId, JSON.stringify(rows)]);
      } catch (e) { logged = false; log.error('[조교 발송] 발송 기록 실패:', hidePhones(e.message)); }
    }
    results.push(...(r.results || []).map(x => ({ ref: x.ref, ok: x.ok, statusMessage: hidePhones(x.statusMessage), ...(x.dup ? { dup: true, groupId: x.groupId } : {}), ...(x.unknown ? { unknown: true } : {}) })));
    return { groupId: r.groupId || null, channel, dryRun: !!r.dryRun, logged, results, count: { total: results.length, registered: results.filter(x => x.ok).length, failed: results.filter(x => !x.ok).length } };
  }

  /** 내가 보낸 묶음의 결과만. 도착·실패는 서버가 기록에 적어요 */
  async function myStatus(userId, groupId) {
    await asUser(userId, c => guardStaff(c, userId));
    const mine = (await db.query(`select provider_id from public.message_log where group_id = $1 and sent_by = $2`, [String(groupId || ''), userId])).rows;
    if (!mine.length) throw fail(404, '내가 보낸 기록이 없어요');
    const own = new Set(mine.map(x => x.provider_id)), r = await status(groupId);
    const list = (r.messages || []).filter(m => own.has(m.messageId));
    for (const state of ['delivered', 'failed']) {
      const pids = list.filter(m => m.state === state).map(m => m.messageId);
      if (pids.length) await db.query(`update public.message_log set status = $1 where group_id = $2 and sent_by = $3 and provider_id = any($4)`, [state, groupId, userId, pids]).catch(e => log.error('[조교 발송] 결과 기록 실패:', hidePhones(e.message)));
    }
    return { groupId, dryRun: !!r.dryRun, messages: list.map(m => ({ ref: m.ref, state: m.state, replaced: m.replaced, statusMessage: hidePhones(m.statusMessage) })) };
  }
  return { contacts, sendToClass, myStatus };
}
