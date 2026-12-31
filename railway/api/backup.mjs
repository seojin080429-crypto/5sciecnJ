// 매일 밤 자동 백업 (정서진·선생님 합의 2026-12-09: 출결·성적 등 전체 기록을 엑셀로 선생님 구글 드라이브에)
//
// - 엑셀 모양은 앱 '기록 내보내기'(#export)에서 모든 기록을 고르고 기간 '전체'로 받은 것과 같아요(시트 17개, 상담 기록 포함 — 선생님 본인 Drive 라서).
// - 올리는 곳: 연결한 Google 계정의 내 Drive '5CIENCE 백업/2026-12' 폴더, 파일 이름 '운영실_기록_전체_2026-12-12.xlsx'.
// - Drive 연결: 선생님이 데스크톱 앱(이미 Drive 연결된 앱)의 '기록 내보내기 → 밤 백업' 카드에서 '이 앱의 Drive로 연결'을 누르면
//   앱이 갱신 토큰을 이 서버로 한 번 보내요(POST /backup/drive-link). 토큰은 ops.backup_drive 에만 있고 화면·조교는 못 봐요.
// - 언제: 매일 한국 시각 BACKUP_HOUR(기본 5)시 이후 첫 확인 때 하루 한 번. 서버가 다시 켜져도 그날 성공 기록이 있으면 건너뛰어요.
// - 결과는 public.backup_runs 에 남고(관리자만 봄), 앱 카드에 마지막 백업이 보여요.
// - 문제은행은 엑셀이 끝난 뒤 따로 저장해요(bank-backup.mjs, backup_runs.kind = 'bank'). 서로 실패해도 영향이 없어요.
// 변수: DATABASE_URL(필수), BACKUP=0 이면 끔, BACKUP_HOUR(0~23)
import { workbook } from './xlsx.mjs';
import { dumpBank, uploadBank } from './bank-backup.mjs';

const GOOGLE = { token: 'https://oauth2.googleapis.com/token', drive: 'https://www.googleapis.com/drive/v3', upload: 'https://www.googleapis.com/upload/drive/v3' };
const ROOT = '5CIENCE 백업';
const FOLDER = 'application/vnd.google-apps.folder';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PUBLIC_BASE = 'https://5cience-report.up.railway.app/'; // index.html PUBLIC_BASE 와 같아요

const ATT = { present: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유' };
const CLN = { booked: '예약', attended: '참석', absent: '불참', canceled: '취소' };
const HW = { good: '양호', poor: '미흡', missing: '미제출' };
const GOAL = { pending: '확인 전', done: '달성', partial: '일부 달성' };
const TODO_AUTO = { attend: '출결', homework: '숙제 검사', grade: '채점', message: '문자 발송' };
const isRight = (key, a) => a !== '' && a != null && String(key || '').split('|').includes(String(a));
const fmtPhone = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : String(p || ''); };
const kst = d => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString(); // '2026-12-12T03:00:00.000Z' 모양의 한국 시각
const kstText = d => (d ? kst(d).slice(0, 19).replace('T', ' ') : '');
const num = v => (v == null || v === '' ? '' : Number(v));

async function q(db, sql, args) {
  try { return (await db.query(sql, args)).rows; }
  catch (e) { if (e.code === '42P01' || e.code === '42703') return null; throw e; } // 아직 없는 표·칸
}

/** DB 전체 → 시트 목록 (앱 #export 와 같은 시트·칸) */
export async function buildSheets(db) {
  const sheets = [], skipped = [];
  const add = (name, rows, widths) => sheets.push({ name, rows, widths });
  const classes = (await q(db, `select c.id, c.name, c.branch_id, b.name as branch from public.classes c left join public.branches b on b.id = c.branch_id`)) || [];
  const cls = new Map(classes.map(c => [c.id, c]));
  const br = id => cls.get(id)?.branch || '';
  const cn = id => cls.get(id)?.name || (id ? '지난 반' : '');
  const clsName = id => { const c = cls.get(id); return c ? `${String(c.branch || '').replace('러셀 ', '')} ${c.name}`.trim() : '지난 반'; };
  const stuAll = (await q(db, `select s.*, to_char(s.created_at at time zone 'Asia/Seoul','YYYY-MM-DD') as reg, to_jsonb(s)->>'enrolled_on' as enr, to_jsonb(s)->>'left_on' as lft, to_jsonb(s)->>'pause_until' as pau from public.students s order by s.name`)) || [];
  const stu = new Map(stuAll.map(s => [s.id, s]));
  const sn = id => stu.get(id)?.name || '', ss = id => stu.get(id)?.school || '';
  const byName = (a, b) => sn(a.student_id).localeCompare(sn(b.student_id), 'ko');

  const att = await q(db, `select class_id, student_id, to_char(day,'YYYY-MM-DD') as day, status, memo from public.attendance order by day`);
  if (att) {
    add('출결', [['날짜', '지점', '반', '이름', '학교', '출결', '메모'], ...att.map(a => [a.day, br(a.class_id), cn(a.class_id), sn(a.student_id), ss(a.student_id), ATT[a.status] || '', a.memo || ''])], [11, 10, 16, 10, 10, 7, 24]);
    const g = new Map();
    for (const a of att) { const k = a.class_id + '|' + a.student_id; if (!g.has(k)) g.set(k, { c: a.class_id, s: a.student_id, n: {} }); const x = g.get(k); x.n[a.status] = (x.n[a.status] || 0) + 1; }
    add('출결 요약', [['지점', '반', '이름', '출석', '지각', '조퇴', '결석', '사유 결석', '체크한 날', '출석률(%)'], ...[...g.values()].sort((a, b) => (cn(a.c) + sn(a.s)).localeCompare(cn(b.c) + sn(b.s), 'ko')).map(x => {
      const tot = Object.values(x.n).reduce((p, v) => p + v, 0), pres = (x.n.present || 0) + (x.n.late || 0) + (x.n.early || 0);
      return [br(x.c), cn(x.c), sn(x.s), x.n.present || 0, x.n.late || 0, x.n.early || 0, x.n.absent || 0, x.n.excused || 0, tot, tot ? Math.round(pres / tot * 100) : ''];
    })], [10, 16, 10, 6, 6, 6, 6, 8, 9, 9]);
  } else skipped.push('출결');

  const rounds = (await q(db, `select r.id, r.class_id, r.round_no, to_char(r.held_on,'YYYY-MM-DD') as held_on, t.title, t.answers from public.rounds r left join public.tests t on t.id = r.test_id order by r.held_on, r.round_no`)) || [];
  const res = (await q(db, `select round_id, student_id, answers, correct, score::float8 as score, absent from public.results`)) || [];
  const by = new Map(); for (const r of res) { if (!by.has(r.round_id)) by.set(r.round_id, []); by.get(r.round_id).push(r); }
  {
    const rows = [['날짜', '지점', '반', '회차', '시험지', '이름', '학교', '점수', '맞은 수', '문항 수', '결시', '반 평균', '석차', '응시 인원']];
    for (const r of rounds) {
      const rs = (by.get(r.id) || []).slice().sort(byName), tk = rs.filter(x => !x.absent && x.score != null);
      const av = tk.length ? Math.round(tk.reduce((a, b) => a + Number(b.score), 0) / tk.length * 10) / 10 : '';
      for (const x of rs) rows.push([r.held_on, br(r.class_id), cn(r.class_id), r.round_no, r.title || '', sn(x.student_id), ss(x.student_id),
        x.absent ? '' : num(x.score), x.absent ? '' : num(x.correct), (r.answers || []).length, x.absent ? '결시' : '', av, x.absent ? '' : tk.filter(y => Number(y.score) > Number(x.score)).length + 1, tk.length]);
    }
    add('성적', rows, [11, 10, 16, 6, 28, 10, 10, 7, 8, 8, 6, 8, 6, 9]);
    const maxN = Math.max(0, ...rounds.map(r => (r.answers || []).length));
    const ans = [['날짜', '반', '회차', '이름', '구분', ...Array.from({ length: maxN }, (_, i) => `${i + 1}번`)]];
    for (const r of rounds) {
      const key = r.answers || [];
      ans.push([r.held_on, cn(r.class_id), r.round_no, '(정답)', '정답', ...key]);
      for (const x of (by.get(r.id) || []).filter(x => !x.absent).sort(byName)) { const a = x.answers || []; ans.push([r.held_on, cn(r.class_id), r.round_no, sn(x.student_id), '답', ...key.map((k, i) => (a[i] ? (isRight(k, a[i]) ? a[i] : a[i] + ' ✕') : '-'))]); }
    }
    add('문항별 답안', ans, [11, 16, 6, 10, 6, ...Array(maxN).fill(5)]);
  }

  const ses = await q(db, `select *, to_char(day,'YYYY-MM-DD') as d, to_char(start_time,'HH24:MI') as st, to_char(end_time,'HH24:MI') as et from public.clinic_sessions order by day, start_time`);
  if (ses) {
    const bk = (await q(db, `select session_id, student_id, status, note from public.clinic_bookings`)) || [];
    const bs = new Map(); for (const b of bk) { if (!bs.has(b.session_id)) bs.set(b.session_id, []); bs.get(b.session_id).push(b); }
    const WD = '일월화수목금토';
    const rows = [['날짜', '요일', '시작', '끝', '지점', '반', '내용', '장소', '담당', '정원', '이름', '학교', '상태', '메모']];
    for (const x of ses) {
      const base = [x.d, WD[new Date(x.d + 'T00:00:00Z').getUTCDay()], x.st || '', x.et || '', x.class_id ? br(x.class_id) : '', x.class_id ? cn(x.class_id) : '모든 반', x.title || '', x.place || '', x.staff_name || '', num(x.capacity)];
      const list = (bs.get(x.id) || []).slice().sort(byName);
      if (!list.length) rows.push([...base, '', '', '예약 없음', x.memo || '']);
      for (const b of list) rows.push([...base, sn(b.student_id), ss(b.student_id), CLN[b.status] || '', b.note || '']);
    }
    add('클리닉', rows, [11, 4, 6, 6, 10, 16, 22, 12, 10, 6, 10, 10, 7, 20]);
  } else skipped.push('클리닉');

  const ms = await q(db, `select * from public.message_log order by sent_at`);
  if (ms) add('문자 발송 기록', [['보낸 시각', '반', '이름', '받는 사람', '번호', '템플릿', '내용'], ...ms.map(m => [kstText(m.sent_at), m.class_id ? clsName(m.class_id) : '', sn(m.student_id), m.target || '', fmtPhone(m.phone), m.template || '', m.body || ''])], [20, 16, 10, 8, 14, 14, 60]);
  else skipped.push('문자 발송 기록');

  {
    const ct = new Map(((await q(db, `select * from public.student_contacts`)) || []).map(x => [x.student_id, x]));
    const ens = new Map(); for (const e of (await q(db, `select class_id, student_id from public.enrollments`)) || []) { if (!ens.has(e.student_id)) ens.set(e.student_id, []); ens.get(e.student_id).push(e.class_id); }
    const ST = { active: '재원', paused: '휴원', left: '퇴원' };
    add('학생 명부', [['이름', '학교', '학년', '학생 번호', '학부모 번호', '보호자 이름', '관계', '수강 반', '상태', '등록일', '퇴원일', '휴원 복귀 예정', '특이사항'], ...stuAll.map(s => [s.name, s.school || '', s.grade || '', fmtPhone(ct.get(s.id)?.phone), fmtPhone(ct.get(s.id)?.parent_phone), ct.get(s.id)?.parent_name || '', ct.get(s.id)?.parent_relation || '', (ens.get(s.id) || []).map(clsName).join(', '), ST[s.status] || (s.active ? '재원' : '퇴원'), s.enr || s.reg || '', s.lft || '', s.pau || '', s.memo || ''])], [10, 10, 6, 15, 15, 10, 7, 30, 6, 11, 11, 11, 24]);
  }

  const pay = await q(db, `select to_char(x.day,'YYYY-MM-DD') as day, x.user_id, p.name, left(x.start_time::text, 5) as s, left(x.end_time::text, 5) as e, (extract(epoch from x.end_time - x.start_time) / 60)::int as min, x.amount, x.note from public.staff_payroll x left join public.profiles p on p.id = x.user_id order by x.day, x.start_time, x.id`);
  if (pay) {
    const old = pay.some(x => x.amount != null), hrs = n => Math.round(n / 60 * 100) / 100, sum = new Map();
    for (const x of pay) if (x.s) { const o = sum.get(x.user_id) || { name: x.name || '', days: new Set(), min: 0 }; o.days.add(x.day); o.min += x.min; sum.set(x.user_id, o); }
    add('근무 기록', [['날짜', '조교', '시작', '끝', '근무 시간(숫자)', '메모', ...(old ? ['예전 금액(원)'] : [])], ...pay.map(x => [x.day, x.name || '', x.s || '', x.e || '', x.s ? hrs(x.min) : '', x.note || '', ...(old ? [x.amount == null ? '' : num(x.amount)] : [])])], [12, 16, 8, 8, 14, 35, ...(old ? [14] : [])]);
    add('조교별 근무 합계', [['조교', '근무한 날', '합계 시간(숫자)'], ...[...sum.values()].map(o => [o.name, o.days.size, hrs(o.min)])], [16, 10, 16]);
  } else skipped.push('근무 기록');

  const hw = await q(db, `select class_id, student_id, to_char(day,'YYYY-MM-DD') as day, title, completed, status from public.homework_records order by day, student_id, title`);
  if (hw) add('숙제 이행 기록', [['날짜', '반', '학생', '숙제', '이행도'], ...hw.map(x => [x.day, clsName(x.class_id), sn(x.student_id), x.title, HW[x.status || (x.completed ? 'good' : 'missing')]])], [12, 20, 14, 32, 12]); else skipped.push('숙제 이행 기록');

  const sc = await q(db, `select class_id, student_id, to_char(day,'YYYY-MM-DD') as day, subject, title, score::float8 as score, max_score::float8 as max_score from public.school_exam_scores order by day, id`);
  if (sc) add('내신 성적', [['날짜', '반', '학생', '과목', '시험', '원점수', '만점'], ...sc.map(x => [x.day, clsName(x.class_id), sn(x.student_id), x.subject, x.title, num(x.score), num(x.max_score)])], [12, 20, 14, 14, 24, 10, 10]); else skipped.push('내신 성적');

  const ll = await q(db, `select *, to_char(day,'YYYY-MM-DD') as d from public.lesson_logs order by day, class_id`);
  if (ll) add('수업 기록', [['날짜', '반', '주차', '배운 내용', '다음 과제', '공지'], ...ll.map(r => [r.d, clsName(r.class_id), num(r.week), r.learned || '', r.next_task || '', r.notice || ''])], [12, 20, 14, 32, 32, 32]); else skipped.push('수업 기록');

  const ln = await q(db, `select *, to_char(day,'YYYY-MM-DD') as d from public.student_learning_notes order by day, class_id, student_id`);
  if (ln) add('학생 학습 기록', [['날짜', '반', '학생', '피드백', '목표', '이행 상태'], ...ln.map(r => [r.d, clsName(r.class_id), sn(r.student_id), r.feedback || '', r.goal || '', GOAL[r.goal_status] || ''])], [12, 20, 14, 32, 32, 14]); else skipped.push('학생 학습 기록');

  const mr = await q(db, `select *, to_char(month,'YYYY-MM') as m from public.monthly_reports order by month, class_id, student_id`);
  if (mr) add('월말 평가 리포트', [['달', '반', '학생', '선생님 코멘트', '리포트 링크', '보낸 시각'], ...mr.map(x => [x.m, clsName(x.class_id), sn(x.student_id), x.comment || '', x.token ? PUBLIC_BASE + '?m=' + encodeURIComponent(x.token) : '', kstText(x.sent_at)])], [9, 20, 12, 50, 40, 20]); else skipped.push('월말 평가 리포트');
  const wr = await q(db, `select *, to_char(day,'YYYY-MM-DD') as d from public.weekly_reports order by day, class_id, student_id`);
  if (wr) add('주차별 리포트', [['수업 날짜', '반', '학생', '리포트 링크', '보낸 시각'], ...wr.map(x => [x.d, clsName(x.class_id), sn(x.student_id), x.token ? PUBLIC_BASE + '?w=' + encodeURIComponent(x.token) : '', kstText(x.sent_at)])], [11, 20, 12, 50, 20]); else skipped.push('주차별 리포트');

  const td = await q(db, `select *, to_char(day,'YYYY-MM-DD') as d from public.todos order by day, class_id, sort`);
  if (td) add('할 일', [['날짜', '지점', '반', '할 일', '자동 체크', '완료', '끝낸 사람', '끝낸 시각'], ...td.map(x => [x.d, br(x.class_id), cn(x.class_id), x.title, x.auto ? TODO_AUTO[x.auto] || '' : '', x.done_at ? 'O' : '', x.done_by_name || '', kstText(x.done_at)])], [11, 10, 16, 24, 10, 6, 10, 20]); else skipped.push('할 일');
  const nt = await q(db, `select *, to_char(day,'YYYY-MM-DD') as d from public.student_notices order by day, class_id, id`);
  if (nt) add('학생 전달사항', [['전할 날', '지점', '반', '이름', '전할 것', '맡은 사람', '전달', '전한 사람', '전한 시각', '적은 사람'], ...nt.map(x => [x.d, br(x.class_id), cn(x.class_id), sn(x.student_id), x.body, x.owner || '', x.done_at ? 'O' : '', x.done_by_name || '', kstText(x.done_at), x.created_by_name || ''])], [11, 10, 16, 10, 40, 10, 6, 10, 20, 10]); else skipped.push('학생 전달사항');

  const bn = await q(db, `select n.student_id, n.title, n.items, n.created_at, n.opened_at, n.token, r.class_id from public.bank_notes n left join public.rounds r on r.id = n.round_id order by n.created_at`);
  if (bn) add('오답노트', [['만든 날', '지점', '반', '이름', '제목', '문제 수', '열어 본 시각', '링크'], ...bn.map(x => [kst(x.created_at).slice(0, 10), br(x.class_id), x.class_id ? cn(x.class_id) : '', sn(x.student_id), x.title || '', (x.items || []).length, kstText(x.opened_at).slice(0, 16), PUBLIC_BASE + '?n=' + x.token])], [11, 10, 16, 10, 24, 8, 17, 50]); else skipped.push('오답노트');

  const cs = await q(db, `select *, to_char(day,'YYYY-MM-DD') as d, to_char(follow_on,'YYYY-MM-DD') as fo from public.student_consultations order by day, created_at`);
  const CT = { student: '학생', parent: '학부모', both: '학생·학부모' }, CM = { meet: '대면', phone: '전화', message: '문자·카톡', online: '온라인' };
  const ev = await q(db, `select student_id, to_char(day,'YYYY-MM-DD') as d, kind, content, by_name from public.student_events order by day, created_at`);
  const EV = { join: '등록', status: '상태', school: '학교·학년', class_in: '반 들어감', class_out: '반 빠짐', note: '메모' };
  if (ev) add('학생 이력', [['날짜', '이름', '학교', '종류', '내용', '남긴 사람'], ...ev.map(x => [x.d, sn(x.student_id), ss(x.student_id), EV[x.kind] || x.kind, x.content || '', x.by_name || ''])], [11, 10, 12, 10, 50, 10]); else skipped.push('학생 이력');
  if (cs) add('상담 기록', [['날짜', '지점', '반', '이름', '학교', '대상', '방법', '주제', '내용', '후속 조치', '후속 날짜', '후속 끝냄', '상담한 사람'], ...cs.map(x => [x.d, br(x.class_id), cn(x.class_id), sn(x.student_id), ss(x.student_id), CT[x.target] || '', CM[x.method] || '', x.topic || '', x.content || '', x.follow_up || '', x.fo || '', x.fo || x.follow_up ? (x.follow_done ? 'O' : '') : '', x.counselor || ''])], [11, 10, 16, 10, 12, 9, 9, 12, 60, 30, 11, 8, 10]); else skipped.push('상담 기록');
  const si = await q(db, `select i.*, to_char(i.birthday,'YYYY-MM-DD') as bd from public.student_info i`);
  if (si && si.length) add('인적사항', [['이름', '학교', '메가스터디 아이디', '다른 인강·사이트 아이디', '생년월일', '성별', '계열', '선택과목·희망 과목', '선행', '목표', '다른 학원·과외', '형제·자매', '등록 경로', '두 번째 보호자', '관계', '번호', '건강·주의사항', '관리자 메모'],
    ...si.map(x => [sn(x.student_id), ss(x.student_id), x.megastudy_id || '', x.other_ids || '', x.bd || '', x.gender || '', x.track || '', x.electives || '', x.prior_study || '', x.goal || '', x.other_academy || '', x.siblings || '', x.referral || '', x.parent2_name || '', x.parent2_relation || '', fmtPhone(x.parent2_phone), x.health || '', x.note || ''])], [10, 12, 16, 24, 11, 5, 7, 18, 24, 18, 18, 16, 16, 10, 7, 14, 24, 30]);
  else if (!si) skipped.push('인적사항');
  const sv = await q(db, `select * from public.survey_answers order by submitted_at, id`);
  const SL = { name: '이름', cls: '반', school: '학교', grade: '학년', phone: '학생 번호', parent_name: '보호자 이름', parent_relation: '관계', parent_phone: '보호자 번호', megastudy_id: '메가스터디 아이디', prior_study: '선행' };
  const sd = (o, b) => Object.entries(o || {}).map(([k, v]) => `${SL[k] || k}: ${b?.[k] || '비어 있음'} → ${v || '비어 있음'}`).join('\n');
  if (sv && sv.length) add('첫 수업 설문', [['낸 시각', '지점', '반', '이름', '바뀐 것', '확인할 것', '확인 결과', '쌤께 하고 싶은 말', '선택 동의', '1년 보관 동의'], ...sv.map(x => [kstText(x.submitted_at), br(x.class_id), cn(x.class_id), sn(x.student_id), sd(x.changes, x.before), sd(x.hold, x.before), { wait: '확인 전', ok: x.hold?.cls ? '확인함(반은 따로)' : '반영', no: '그대로 둠' }[x.hold_state] || '', x.message || '', x.consent?.more ? 'O' : 'X', x.consent?.year ? 'O' : 'X'])], [20, 10, 16, 10, 40, 34, 10, 50, 9, 22]); else if (!sv) skipped.push('첫 수업 설문');

  return { sheets, skipped };
}

/* ---------- Google ---------- */
export function googleApi({ fetchImpl = fetch, ep = GOOGLE } = {}) {
  async function call(url, opt = {}) {
    const r = await fetchImpl(url, { ...opt, signal: AbortSignal.timeout(60000) });
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!r.ok) throw Object.assign(new Error(data?.error?.message || data?.error_description || data?.error || `Google HTTP ${r.status}`), { status: r.status, gerr: data?.error });
    return data;
  }
  async function accessToken({ refresh_token, client_id, client_secret }) {
    const form = new URLSearchParams({ grant_type: 'refresh_token', refresh_token, client_id, ...(client_secret ? { client_secret } : {}) });
    try { return (await call(ep.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })).access_token; }
    catch (e) {
      if (e.gerr === 'invalid_grant') throw Object.assign(new Error('Google이 Drive 연결을 끝냈어요(권한 해제·비밀번호 변경·테스트 앱 7일 만료). 앱에서 Drive를 다시 연결한 뒤 밤 백업을 다시 연결해 주세요.'), { expired: true });
      throw e;
    }
  }
  const auth = tok => ({ Authorization: `Bearer ${tok}` });
  async function email(tok) { return (await call(`${ep.drive}/about?fields=user(emailAddress)`, { headers: auth(tok) }))?.user?.emailAddress || ''; }
  async function folder(tok, name, parent) {
    const qq = `name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and mimeType = '${FOLDER}' and trashed = false and '${parent}' in parents`;
    const found = await call(`${ep.drive}/files?q=${encodeURIComponent(qq)}&fields=files(id)&pageSize=1&spaces=drive`, { headers: auth(tok) });
    if (found?.files?.[0]?.id) return found.files[0].id;
    return (await call(`${ep.drive}/files?fields=id`, { method: 'POST', headers: { ...auth(tok), 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) })).id;
  }
  async function exists(tok, id) {
    try { const f = await call(`${ep.drive}/files/${encodeURIComponent(id)}?fields=id,trashed`, { headers: auth(tok) }); return f && !f.trashed; }
    catch (e) { if (e.status === 404) return false; throw e; }
  }
  async function upload(tok, parent, name, buf, mime = XLSX_MIME) {
    const b = 'bk' + Math.random().toString(36).slice(2);
    const body = Buffer.concat([
      Buffer.from(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent], mimeType: mime })}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n`),
      buf, Buffer.from(`\r\n--${b}--`),
    ]);
    return call(`${ep.upload}/files?uploadType=multipart&fields=id,webViewLink,size,md5Checksum`, { method: 'POST', headers: { ...auth(tok), 'Content-Type': `multipart/related; boundary=${b}` }, body });
  }
  /** Drive 파일 내용을 그대로 받아요(문제은행 그림·한글을 서버가 대신 보여 줄 때, 올린 뒤 대조할 때) */
  async function download(tok, id) {
    const r = await fetchImpl(`${ep.drive}/files/${encodeURIComponent(id)}?alt=media`, { headers: auth(tok), signal: AbortSignal.timeout(120000) });
    if (!r.ok) { let m = `Google HTTP ${r.status}`; try { m = (await r.json())?.error?.message || m; } catch {} throw Object.assign(new Error(m), { status: r.status }); }
    return Buffer.from(await r.arrayBuffer());
  }
  /** 'DB 파일/문제 DB/화학/그림'처럼 이름 줄을 따라 폴더를 찾거나 만들어요. cache: Map(경로 → id) */
  async function folderPath(tok, names, cache = new Map(), parent = 'root') {
    let id = parent, key = '';
    for (const n of names) { key += '/' + n; if (!cache.has(key)) cache.set(key, await folder(tok, n, id)); id = cache.get(key); }
    return id;
  }
  /** 우리가 올린 파일을 휴지통으로 (영구 삭제 아님). 못 찾으면(404) 다른 계정에 연결된 것일 수 있어서 실패로 알려요 */
  async function trash(tok, id) {
    await call(`${ep.drive}/files/${encodeURIComponent(id)}?fields=id`, { method: 'PATCH', headers: { ...auth(tok), 'Content-Type': 'application/json' }, body: '{"trashed":true}' });
  }
  return { accessToken, email, folder, folderPath, exists, upload, download, trash };
}

/* ---------- 백업 한 번 / 연결 ---------- */
export function makeBackup({ db, google = googleApi(), log = console, now = () => new Date() }) {
  const getLink = async () => (await q(db, `select * from ops.backup_drive where id = 1`))?.[0] || null;

  async function link({ refresh_token, client_id, client_secret }, user) {
    if (!/^[\w./-]{20,600}$/.test(String(refresh_token || ''))) throw Object.assign(new Error('Drive 연결 정보가 올바르지 않아요'), { status: 400 });
    if (!/\.apps\.googleusercontent\.com$/.test(String(client_id || '')) || String(client_id).length > 200) throw Object.assign(new Error('Google 클라이언트 정보가 올바르지 않아요'), { status: 400 });
    const cred = { refresh_token, client_id, client_secret: client_secret ? String(client_secret).slice(0, 200) : null };
    const tok = await google.accessToken(cred);
    const mail = await google.email(tok);
    const root = await google.folder(tok, ROOT, 'root');
    await db.query(`insert into ops.backup_drive(id, refresh_token, client_id, client_secret, email, folder_id, linked_by, linked_by_name, linked_at)
      values (1,$1,$2,$3,$4,$5,$6,$7,now()) on conflict (id) do update set refresh_token=excluded.refresh_token, client_id=excluded.client_id,
      client_secret=excluded.client_secret, email=excluded.email, folder_id=excluded.folder_id, linked_by=excluded.linked_by, linked_by_name=excluded.linked_by_name, linked_at=now()`,
    [cred.refresh_token, cred.client_id, cred.client_secret, mail, root, user?.id || null, user?.name || null]);
    log.log?.(`밤 백업 Drive 연결: ${mail}`);
    return { email: mail };
  }

  async function unlink() { await db.query(`delete from ops.backup_drive where id = 1`); }

  let running = null;
  async function run(trigger = 'nightly') {
    if (running) return running;
    running = (async () => {
      const started = now();
      const { rows: [r] } = await db.query(`insert into public.backup_runs(trigger, started_at) values ($1, $2) returning id`, [trigger, started]);
      const finish = (ok, o = {}) => db.query(`update public.backup_runs set finished_at = now(), ok = $2, file_name = $3, file_link = $4, sheets = $5, row_count = $6, bytes = $7, message = $8 where id = $1`,
        [r.id, ok, o.name || null, o.link || null, o.sheets ?? null, o.rows ?? null, o.bytes ?? null, o.message || null]);
      try {
        const cred = await getLink();
        if (!cred) throw new Error('Google Drive가 아직 연결되지 않았어요. 앱 \'기록 내보내기\'의 밤 백업 카드에서 연결해 주세요.');
        const { sheets, skipped } = await buildSheets(db);
        const buf = workbook(sheets);
        const rowsN = sheets.reduce((a, s) => a + s.rows.length - 1, 0);
        const day = kst(started).slice(0, 10), name = `운영실_기록_전체_${day}.xlsx`;
        const tok = await google.accessToken(cred);
        let root = cred.folder_id;
        if (!root || !(await google.exists(tok, root))) { root = await google.folder(tok, ROOT, 'root'); await db.query(`update ops.backup_drive set folder_id = $1 where id = 1`, [root]); }
        const month = await google.folder(tok, day.slice(0, 7), root);
        const up = await google.upload(tok, month, name, buf);
        const msg = skipped.length ? `DB에 아직 없는 기록은 뺐어요: ${skipped.join(', ')}` : '';
        await finish(true, { name, link: up.webViewLink || `https://drive.google.com/file/d/${up.id}/view`, sheets: sheets.length, rows: rowsN, bytes: buf.length, message: msg });
        log.log?.(`밤 백업 완료: ${name} · 시트 ${sheets.length} · ${rowsN}줄 · ${Math.round(buf.length / 1024)}KB → ${cred.email}`);
        return { ok: true, name, sheets: sheets.length, rows: rowsN };
      } catch (e) {
        await finish(false, { message: String(e.message || e).slice(0, 500) }).catch(() => {});
        log.warn?.('밤 백업 실패:', e.message);
        return { ok: false, error: e.message };
      }
    })().finally(() => { running = null; });
    return running;
  }

  /* 문제은행 백업: 위 run 과 표·폴더만 같이 쓰고 따로 돌아요 */
  let bankRunning = null;
  async function runBank(trigger = 'nightly') {
    if (bankRunning) return bankRunning;
    bankRunning = (async () => {
      const started = now();
      const { rows: [r] } = await db.query(`insert into public.backup_runs(trigger, started_at, kind) values ($1, $2, 'bank') returning id`, [trigger, started]);
      try {
        const cred = await getLink();
        if (!cred) throw new Error('Google Drive가 아직 연결되지 않았어요.');
        const { buf, counts } = await dumpBank(db, { now: started });
        const questions = counts['public.bank_questions'], rowsN = Object.values(counts).reduce((a, b) => a + b, 0);
        const day = kst(started).slice(0, 10), name = `문제은행_전체_${day}.jsonl.gz`;
        const tok = await google.accessToken(cred);
        const root = cred.folder_id && await google.exists(tok, cred.folder_id) ? cred.folder_id : await google.folder(tok, ROOT, 'root');
        const month = await google.folder(tok, day.slice(0, 7), root);
        const up = await uploadBank({ google, tok, parent: month, name, buf });
        await db.query(`update public.backup_runs set finished_at = now(), ok = true, file_name = $2, file_link = $3, sheets = $4, row_count = $5, bytes = $6, message = $7 where id = $1`,
          [r.id, name, up.webViewLink || `https://drive.google.com/file/d/${up.id}/view`, Object.keys(counts).length, rowsN, buf.length, `문제 ${questions}개`]);
        log.log?.(`문제은행 백업 완료: ${name} · 문제 ${questions}개 · 전체 ${rowsN}줄 · ${Math.round(buf.length / 1024)}KB · Drive에서 다시 받아 확인함 · ${JSON.stringify(counts)}`);
        return { ok: true, name, questions, rows: rowsN };
      } catch (e) {
        await db.query(`update public.backup_runs set finished_at = now(), ok = false, message = $2 where id = $1`, [r.id, `문제은행: ${String(e.message || e)}`.slice(0, 500)]).catch(() => {});
        log.warn?.('문제은행 백업 실패:', e.message);
        return { ok: false, error: e.message };
      }
    })().finally(() => { bankRunning = null; });
    return bankRunning;
  }

  /** 오늘(한국 날짜) 밤 백업을 해야 하나: 정한 시각이 지났고, 오늘 성공한 밤 백업이 없으면. 실패했으면 1시간 뒤 다시. kind 마다 따로 세요. */
  async function due(hour = 5, kind = 'records') {
    const n = now(), k = kst(n);
    if (Number(k.slice(11, 13)) < hour) return false;
    if (!(await getLink())) return false; // Drive 연결 전에는 조용히 기다려요
    const day = k.slice(0, 10);
    const { rows } = await db.query(`select ok, started_at from public.backup_runs where trigger = 'nightly' and kind = $2 and (started_at at time zone 'Asia/Seoul')::date = $1::date order by started_at desc limit 5`, [day, kind]);
    if (rows.some(x => x.ok)) return false;
    if (rows.length >= 3) return false; // 하루 세 번 실패하면 다음 날까지 쉬어요
    if (rows[0] && n - new Date(rows[0].started_at) < 3600e3) return false;
    return true;
  }
  return { run, runBank, due, link, unlink, getLink };
}

/** api 서버에서 켜요. 10분마다 '해야 하나' 확인. */
export async function startBackup(env) {
  const url = env('DATABASE_URL');
  if (!url || env('BACKUP') === '0') { console.log('밤 백업: 꺼짐'); return null; }
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  pool.on('error', e => console.warn('밤 백업 DB 연결 오류:', e.message));
  const bk = makeBackup({ db: pool });
  const hour = Math.min(23, Math.max(0, Number(env('BACKUP_HOUR') || 5) || 0));
  const check = async () => {
    try { if (await bk.due(hour)) await bk.run('nightly'); } catch (e) { console.warn('밤 백업 확인 실패:', e.message); }
    try { if (await bk.due(hour, 'bank')) await bk.runBank('nightly'); } catch (e) { console.warn('문제은행 백업 확인 실패:', e.message); }
  };
  setTimeout(check, 60000).unref?.();
  setInterval(check, 600000).unref?.();
  console.log(`밤 백업: 켜짐 (매일 한국 시각 ${hour}시 이후)`);
  return { ...bk, db: pool };
}
