// 클리닉 투표 자동 문자 (DB 043, 정서진 요청 2026-12-10: "매 수업시간마다 문자가 나가는 형식")
// public.clinic_vote_auto 에 켜 둔 반마다, 수업 요일·보낼 시각(한국 시간)이 되면
// 그 반의 다음 클리닉(오늘부터 7일 안) 투표 링크를 학생·학부모에게 문자로 보내요.
// 같은 반·같은 수업 날짜에는 한 번만 보내요(ops.clinic_vote_auto_runs). 이미 투표한 학생은 빼요.
// 선생님 번호는 본문에 넣지 않아요.

const WD = '일월화수목금토';
const WINDOW_MIN = 120;   // 보낼 시각부터 2시간 안에 서버가 확인하면 보내요(재시작·지연 대비)

export function kst(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map(x => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, dow: new Date(date + 'T00:00:00Z').getUTCDay(), min: Number(p.hour) * 60 + Number(p.minute) };
}
const hmMin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
const hm = t => t ? String(t).slice(0, 5) : '';
const digits = s => String(s || '').replace(/\D/g, '');
const dayLabel = d => { const [, m, dd] = String(d).split('-'); return `${+m}월 ${+dd}일(${WD[new Date(d + 'T00:00:00Z').getUTCDay()]})`; };
const branchTag = name => { const m = /^러셀\s+(.+)$/.exec(name || ''); return m ? `${m[1]} 러셀` : (name || ''); };
const slotLine = s => `${hm(s.start_time)}${s.end_time ? '~' + hm(s.end_time) : ''} ${s.title || '클리닉'}${s.place ? ` (${s.place})` : ''}`;

export function voteText({ branch, className, name, day, slots, url }) {
  const head = `[${[branchTag(branch), className].filter(Boolean).join('] [')}]`;
  return [`${head} 클리닉 참여 투표`, '',
    `${name} 학생, ${dayLabel(day)} 클리닉에 언제부터 언제까지 있을지 30분 단위로 골라 주세요.`, ...slots.map(s => `- ${slotLine(s)}`), '',
    '▶ 투표하기', url, '', '클리닉 예상 인원을 알기 위한 투표예요. 투표를 못 했거나 고른 시간보다 더 있거나 먼저 가도 괜찮아요. 참여하지 않으면 \'참여하지 않아요\'를 골라 주세요.'].join('\n');
}

/** db: { query(sql, params) → { rows } }, send({ channel, messages }) → 서버 send 결과 */
export function makeClinicAuto({ db, send, publicBase = 'https://5cience-report.up.railway.app/', now = () => new Date(), log = console }) {
  async function runClass(c, today) {
    // 1) 이 수업에 이미 보냈으면 건너뛰어요(먼저 자리를 잡아 두 번 보내지 않게)
    const claim = await db.query(`insert into ops.clinic_vote_auto_runs (class_id, lesson_day, note) values ($1, $2, '보내는 중')
      on conflict (class_id, lesson_day) do nothing returning class_id`, [c.class_id, today]);
    if (!claim.rows.length) return null;
    const done = (fields) => db.query(`update ops.clinic_vote_auto_runs set clinic_day = $3, sent = $4, failed = $5, note = $6, at = now() where class_id = $1 and lesson_day = $2`,
      [c.class_id, today, fields.clinic_day || null, fields.sent || 0, fields.failed || 0, fields.note || null]);
    // 2) 다음 클리닉 날짜 ('모든 반' 클리닉도 포함)
    const nd = await db.query(`select to_char(min(day), 'YYYY-MM-DD') d from public.clinic_sessions
      where (class_id = $1 or class_id is null) and day >= $2::date and day <= $2::date + 7`, [c.class_id, today]);
    const day = nd.rows[0]?.d;
    if (!day) { await done({ note: '7일 안에 클리닉 없음' }); return { class_id: c.class_id, sent: 0, note: 'no clinic' }; }
    const slots = (await db.query(`select title, to_char(start_time,'HH24:MI') start_time, to_char(end_time,'HH24:MI') end_time, place from public.clinic_sessions
      where (class_id = $1 or class_id is null) and day = $2::date order by start_time, id`, [c.class_id, day])).rows;
    // 3) 학생별 링크 (029와 같은 표) — 이미 투표한 학생은 빼요
    await db.query(`insert into ops.clinic_invites (class_id, day, student_id)
      select e.class_id, $2::date, e.student_id from public.enrollments e join public.students s on s.id = e.student_id
      where e.class_id = $1 and s.active on conflict on constraint clinic_invites_pkey do nothing`, [c.class_id, day]);
    const studs = (await db.query(`select i.student_id, s.name, i.token, sc.phone, sc.parent_phone from ops.clinic_invites i
      join public.students s on s.id = i.student_id and s.active
      join public.enrollments e on e.class_id = i.class_id and e.student_id = i.student_id
      left join public.student_contacts sc on sc.student_id = i.student_id
      where i.class_id = $1 and i.day = $2::date and i.responded_at is null order by s.name`, [c.class_id, day])).rows;
    const msgs = [], meta = {};
    for (const s of studs) {
      const text = voteText({ branch: c.branch, className: c.class_name, name: s.name, day, slots, url: publicBase + '?clinic=' + s.token });
      const add = (target, ph) => { const to = digits(ph); if (!to) return; const ref = `${s.student_id}|${target}`;
        msgs.push({ ref, to, text, subject: `[${branchTag(c.branch)}] 클리닉 참여 투표`.slice(0, 40) }); meta[ref] = { student_id: s.student_id, target: target === 'parent' ? '학부모' : '학생', to, text }; };
      if (c.target !== 'student') add('parent', s.parent_phone);
      if (c.target !== 'parent') add('student', s.phone);
    }
    if (!msgs.length) { await done({ clinic_day: day, note: studs.length ? '번호 없음' : '보낼 학생 없음(모두 투표함)' }); return { class_id: c.class_id, sent: 0 }; }
    let r;
    try { r = await send({ channel: 'sms', messages: msgs }); }
    catch (e) { await done({ clinic_day: day, failed: msgs.length, note: '발송 실패: ' + e.message }); throw e; }
    const ok = (r.results || []).filter(x => x.ok), bad = (r.results || []).length - ok.length;
    for (const x of ok) {
      const m = meta[x.ref]; if (!m) continue;
      await db.query(`insert into public.message_log (class_id, student_id, template, target, phone, body, channel, status, provider_id, group_id, sent_by)
        values ($1, $2, '클리닉 투표(자동)', $3, $4, $5, '문자', $6, $7, $8, null)`, [c.class_id, m.student_id, m.target, m.to, m.text, r.dryRun ? 'test' : 'accepted', x.messageId || null, r.groupId || null])
        .catch(e => log.warn('[클리닉 자동] 발송 기록 실패:', e.message));
    }
    const firstBad = (r.results || []).find(x => !x.ok)?.statusMessage;
    await done({ clinic_day: day, sent: ok.length, failed: bad, note: bad ? `실패 ${bad}건: ${firstBad || ''}`.slice(0, 200) : (r.dryRun ? '시험 모드' : '보냄') });
    log.log(`[클리닉 자동] ${c.class_id} 수업 ${today} → 클리닉 ${day}: ${ok.length}건 접수, ${bad}건 실패`);
    return { class_id: c.class_id, clinic_day: day, sent: ok.length, failed: bad };
  }
  async function tick() {
    const k = kst(now());
    const cfg = (await db.query(`select a.class_id, a.weekdays, to_char(a.send_time, 'HH24:MI') send_time, a.target, c.name class_name, b.name branch
      from public.clinic_vote_auto a join public.classes c on c.id = a.class_id and c.active
      left join public.branches b on b.id = c.branch_id where a.enabled`)).rows;
    const due = cfg.filter(c => (c.weekdays || []).map(Number).includes(k.dow) && k.min >= hmMin(c.send_time) && k.min < hmMin(c.send_time) + WINDOW_MIN);
    const out = [];
    for (const c of due) {
      try { const r = await runClass(c, k.date); if (r) out.push(r); }
      catch (e) { log.warn(`[클리닉 자동] ${c.class_id} 실패:`, e.message); }
    }
    return out;
  }
  return { tick };
}

/** 발송 서버에서 5분마다 돌려요. DATABASE_URL 이 없거나 CLINIC_AUTO=0 이면 꺼요 */
export async function startClinicAuto({ env, send, ready }) {
  const url = env('DATABASE_URL');
  if (!url || env('CLINIC_AUTO') === '0') { console.log('[클리닉 자동] 꺼짐 (DATABASE_URL 없음)'); return null; }
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  pool.on('error', e => console.warn('[클리닉 자동] DB 연결 오류:', e.message));
  const auto = makeClinicAuto({ db: pool, send, publicBase: env('PUBLIC_REPORT_URL') || undefined });
  let busy = false, lastErr = '';
  const run = async () => {
    if (busy) return; busy = true;
    try { if (await ready()) await auto.tick(); lastErr = ''; }
    catch (e) { if (e.message !== lastErr) console.warn('[클리닉 자동] 확인 실패:', e.message); lastErr = e.message; }
    finally { busy = false; }
  };
  setTimeout(run, 30000).unref?.();
  setInterval(run, 5 * 60000).unref?.();
  console.log('[클리닉 자동] 켜짐 (5분마다)');
  return auto;
}
