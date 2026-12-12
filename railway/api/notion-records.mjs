// 운영실 기록 → 선생님 노션 (정서진 요청 2026-12-09 "웬만한 운영실 기록은 다 옮겨두렴")
//
// 할 일 동기화(notion-todos.mjs)와 같은 변수를 써요: NOTION_TOKEN, NOTION_TODO_PAGE(= '5CIENCE 운영' 페이지)
// 처음 한 번 그 페이지 안에 '5CIENCE 운영실 기록' 페이지를 만들고, 그 안에 분야별 데이터베이스 10개를 만들어요.
//   분야별: 반 · 학생 · 수업 기록 · 출결 · 숙제 검사 · 주간 요약 · 시험 성적 · 학교 시험 · 클리닉 · 월말 평가 · 받은 문제(052)
// 3분마다 DB 를 읽어 노션 줄 내용을 만들고, 지난번 보낸 내용과 달라진 줄만 보내요(ops.notion_rows 의 hash).
// 앱에서 지운 기록은 노션에서도 보관(archive)해요. 한 방향이에요: 노션에서 고친 내용은 앱으로 돌아오지 않아요.
//
// 넣지 않는 것(일부러): 학생·학부모·직원 전화번호, 리포트·투표 링크 토큰, 학생 메모, 상담 기록, 문자 기록, 급여.

import { createHash } from 'node:crypto';
import { notionCaller, pageIdOf } from './notion-todos.mjs';

const MAX_WRITES = 150; // 한 번에 노션에 쓰는 최대 줄 수 (초당 3건 제한 → 약 1분)

// ---------- 노션 값 만들기 ----------
const chunks = s => {
  const str = String(s ?? '');
  const out = [];
  for (let i = 0; i < str.length && out.length < 50; i += 1900) out.push({ type: 'text', text: { content: str.slice(i, i + 1900) } });
  return out;
};
const T = s => ({ title: chunks(String(s ?? '').slice(0, 1900)) });
const R = s => ({ rich_text: chunks(s) });
const S = s => ({ select: s ? { name: String(s).replace(/,/g, ' ').slice(0, 100) } : null });
const M = arr => ({ multi_select: [...new Set((arr || []).filter(Boolean).map(s => String(s).replace(/,/g, ' ').slice(0, 100)))].map(name => ({ name })) });
const N = v => ({ number: v == null || v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 10) / 10 });
const D = (start, end) => ({ date: start ? { start, ...(end && end !== start ? { end } : {}) } : null });
const C = v => ({ checkbox: !!v });

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const byKey = (rows, f) => { const m = new Map(); for (const r of rows) { const k = f(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };

const ATT = { present: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유결석' };
const HW = { good: '잘함', poor: '미흡', missing: '안 함' };
const GOAL = { pending: '진행 중', done: '달성', partial: '일부' };
const LEVEL = { easy: '쉬움', normal: '보통', hard: '어려움' };
const BOOK = { booked: '예약', attended: '참석', absent: '결석', canceled: '취소' };
const hwLabel = h => HW[h.status] || (h.completed ? '완료' : '미완료');
const hwDone = h => (h.status ? h.status === 'good' : !!h.completed);
const unitsText = u => {
  if (!Array.isArray(u)) return '';
  // 문항 하나에 단원이 여러 개면 배열(044). 같은 단원은 한 번만 적어요
  const one = x => (typeof x === 'string' ? x : x && (x.name || x.unit || x.title)) || '';
  return [...new Set(u.flatMap(x => (Array.isArray(x) ? x : [x]).map(one).map(s => String(s).trim())).filter(Boolean))].join(', ');
};

// ---------- 데이터베이스 모양 ----------
const DESC_TAIL = ' 운영실 앱에서 3분마다 자동으로 채워져요. 여기서 고쳐도 앱에는 돌아가지 않아요.';
export const KINDS = {
  classes: {
    title: '반', icon: '🏫', desc: '한 줄 = 반 하나. 담당 직원, 지금 다니는 학생 명단, 반 전체 누적 요약(수업 수·출석률·숙제 완료율·시험 평균)과 최근 주차 흐름.',
    schema: { '반': { title: {} }, '지점': { select: {} }, '과목': { select: {} }, '운영 중': { checkbox: {} }, '시작일': { date: {} }, '담당': { rich_text: {} }, '학생 수': { number: {} }, '학생 명단': { rich_text: {} },
      '수업 수': { number: {} }, '마지막 수업': { date: {} }, '누적 출석률(%)': { number: {} }, '누적 숙제 완료율(%)': { number: {} }, '시험 평균': { number: {} }, '최근 주차 요약': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  students: {
    title: '학생', icon: '🧑‍🎓', desc: '한 줄 = 학생 하나. 출결·숙제·시험 누적 요약. 연락처는 넣지 않아요.',
    schema: { '이름': { title: {} }, '반': { multi_select: {} }, '학교': { rich_text: {} }, '학년': { select: {} }, '재원': { checkbox: {} }, '등록일': { date: {} }, '출석': { number: {} }, '지각·조퇴': { number: {} }, '결석': { number: {} }, '사유결석': { number: {} }, '숙제 완료율(%)': { number: {} }, '시험 평균': { number: {} }, '최근 시험': { rich_text: {} }, '최근 목표·피드백': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  lessons: {
    title: '수업 기록', icon: '📝', desc: '한 줄 = 반 하나의 수업 하루. 배운 내용·다음 과제·공지·시험 난이도와 학생별 목표·피드백.',
    schema: { '수업': { title: {} }, '반': { select: {} }, '지점': { select: {} }, '날짜': { date: {} }, '주차': { number: {} }, '배운 내용': { rich_text: {} }, '다음 과제': { rich_text: {} }, '공지': { rich_text: {} }, '시험 난이도': { select: {} }, '학생별 목표·피드백': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  attendance: {
    title: '출결', icon: '✅', desc: '한 줄 = 반 하나의 하루 출결. 상태별 인원과 학생별 출결.',
    schema: { '출결': { title: {} }, '반': { select: {} }, '지점': { select: {} }, '날짜': { date: {} }, '주차': { number: {} }, '출석': { number: {} }, '지각': { number: {} }, '조퇴': { number: {} }, '결석': { number: {} }, '사유결석': { number: {} }, '출석률(%)': { number: {} }, '결석·지각 학생': { rich_text: {} }, '학생별 출결': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  homework: {
    title: '숙제 검사', icon: '📒', desc: '한 줄 = 반 하나의 하루 숙제(과제) 하나. 잘함·미흡·안 함 인원과 학생별 결과.',
    schema: { '숙제': { title: {} }, '반': { select: {} }, '지점': { select: {} }, '날짜': { date: {} }, '과제': { rich_text: {} }, '검사 인원': { number: {} }, '잘함': { number: {} }, '미흡': { number: {} }, '안 함': { number: {} }, '완료율(%)': { number: {} }, '못 한 학생': { rich_text: {} }, '학생별 결과': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  weeks: {
    title: '주간 요약', icon: '📅', desc: '한 줄 = 반 하나의 한 주차. 그 주 수업 날짜·배운 내용·출석률·숙제 완료율·시험 평균.',
    schema: { '주차': { title: {} }, '반': { select: {} }, '지점': { select: {} }, '주차 번호': { number: {} }, '기간': { date: {} }, '수업 날짜': { rich_text: {} }, '배운 내용': { rich_text: {} }, '출석률(%)': { number: {} }, '숙제 완료율(%)': { number: {} }, '시험': { rich_text: {} }, '결석 학생': { rich_text: {} }, '숙제 못 한 학생': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  tests: {
    title: '시험 성적', icon: '💯', desc: '한 줄 = 반 하나의 시험 한 회차. 평균·최고·최저와 학생별 점수.',
    schema: { '시험': { title: {} }, '반': { select: {} }, '지점': { select: {} }, '날짜': { date: {} }, '시험지': { rich_text: {} }, '과목': { select: {} }, '회차': { number: {} }, '단원': { rich_text: {} }, '응시': { number: {} }, '결시': { number: {} }, '평균': { number: {} }, '최고': { number: {} }, '최저': { number: {} }, '학생별 점수': { rich_text: {} }, '결시 학생': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  school: {
    title: '학교 시험', icon: '🏆', desc: '한 줄 = 학생 한 명의 학교 시험 점수 하나.',
    schema: { '시험': { title: {} }, '학생': { select: {} }, '반': { select: {} }, '날짜': { date: {} }, '과목': { select: {} }, '점수': { number: {} }, '만점': { number: {} }, '운영실 ID': { rich_text: {} } },
  },
  clinic: {
    title: '클리닉', icon: '🩺', desc: '한 줄 = 클리닉 한 번. 시간·장소·담당과 예약·참석·결석 학생.',
    schema: { '클리닉': { title: {} }, '반': { select: {} }, '날짜': { date: {} }, '장소': { rich_text: {} }, '담당': { rich_text: {} }, '정원': { number: {} }, '예약': { number: {} }, '참석': { number: {} }, '학생별': { rich_text: {} }, '메모': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
  monthly: {
    title: '월말 평가', icon: '✉️', desc: '한 줄 = 학생 한 명의 한 달 종합 평가 코멘트. 링크는 넣지 않아요.',
    schema: { '평가': { title: {} }, '학생': { select: {} }, '반': { select: {} }, '월': { date: {} }, '코멘트': { rich_text: {} }, '보냄': { checkbox: {} }, '보낸 날': { date: {} }, '운영실 ID': { rich_text: {} } },
  },
  issues: {
    title: '받은 문제', icon: '🚩', desc: '한 줄 = 직원이 앱의 "문제 보내기"로 보낸 문제 하나. 화면·버전·설명·최근 오류. 화면 사진은 운영실 앱 "받은 문제"에서만(학생 정보가 찍힐 수 있어서).',
    schema: { '문제': { title: {} }, '받은 때': { date: {} }, '앱': { select: {} }, '버전': { rich_text: {} }, '컴퓨터': { rich_text: {} }, '화면': { rich_text: {} }, '설명': { rich_text: {} }, '최근 오류': { rich_text: {} }, '상태': { select: {} }, '보낸 사람': { select: {} }, '사진': { checkbox: {} }, '관리자 메모': { rich_text: {} }, '운영실 ID': { rich_text: {} } },
  },
};
for (const k of Object.values(KINDS)) k.desc += DESC_TAIL;

// ---------- DB 읽기 ----------
const Q = {
  classes: `select c.id, c.name, c.subject, c.active, to_char(c.start_day,'YYYY-MM-DD') as start_day, b.name as branch, c.sort, coalesce(b.sort,0) as bsort
              from public.classes c left join public.branches b on b.id = c.branch_id`,
  staff: `select s.class_id, p.name from public.class_staff s join public.profiles p on p.id = s.user_id where coalesce(p.name,'') <> ''`,
  students: `select id, name, school, grade, active, to_char(created_at at time zone 'Asia/Seoul','YYYY-MM-DD') as reg from public.students`,
  enroll: `select class_id, student_id from public.enrollments`,
  attendance: `select class_id, student_id, to_char(day,'YYYY-MM-DD') as day, status, week from public.attendance`,
  homework: `select class_id, student_id, to_char(day,'YYYY-MM-DD') as day, title, completed, status from public.homework_records`,
  lessons: `select * , to_char(day,'YYYY-MM-DD') as d from public.lesson_logs`,
  notes: `select class_id, student_id, to_char(day,'YYYY-MM-DD') as day, feedback, goal, goal_status from public.student_learning_notes`,
  rounds: `select r.id, r.class_id, r.round_no, to_char(r.held_on,'YYYY-MM-DD') as day, t.title, t.subject, t.units from public.rounds r join public.tests t on t.id = r.test_id`,
  results: `select round_id, student_id, correct, score::float8 as score, absent from public.results`,
  school: `select id, class_id, student_id, to_char(day,'YYYY-MM-DD') as day, subject, title, score::float8 as score, max_score::float8 as max_score from public.school_exam_scores`,
  clinics: `select id, class_id, to_char(day,'YYYY-MM-DD') as day, to_char(start_time,'HH24:MI') as st, to_char(end_time,'HH24:MI') as et, title, place, capacity, staff_name, memo from public.clinic_sessions`,
  bookings: `select session_id, student_id, status, note from public.clinic_bookings`,
  issues: `select id, to_char(created_at at time zone 'Asia/Seoul','YYYY-MM-DD"T"HH24:MI:SS+09:00') as at, reporter_name, app, app_version, os, route, note, errors, status, admin_note, screenshot is not null as shot from public.problem_reports`,
  monthly: `select id, class_id, student_id, to_char(month,'YYYY-MM-DD') as month, comment, to_char(sent_at at time zone 'Asia/Seoul','YYYY-MM-DD') as sent from public.monthly_reports`,
};

async function load(db) {
  const out = {};
  for (const [k, sql] of Object.entries(Q)) {
    try { out[k] = (await db.query(sql)).rows; }
    catch (e) { if (e.code === '42P01' || e.code === '42703') out[k] = []; else throw e; } // 아직 없는 표·칸은 빈 것으로
  }
  return dropPractice(out, await practiceLessons(db));
}

// 연습용 가상 데이터(DB 051: id가 5eed로 시작, 수업 기록은 ops.practice_lessons)는 노션에 보내지 않아요
const isPractice = id => String(id || '').startsWith('5eed');
const isPracticeClass = id => String(id || '').startsWith('practice-'); // 연습 전용 반 (DB 055)
async function practiceLessons(db) {
  try { return new Set((await db.query(`select class_id || '|' || to_char(day,'YYYY-MM-DD') as k from ops.practice_lessons`)).rows.map(r => r.k)); }
  catch (e) { if (e.code === '42P01') return new Set(); throw e; }
}
export function dropPractice(d, lessonKeys = new Set()) {
  const rounds = new Set((d.rounds || []).filter(r => isPractice(r.id)).map(r => r.id));
  const clinics = new Set((d.clinics || []).filter(c => isPractice(c.id)).map(c => c.id));
  const keep = (k, f) => { if (d[k]) d[k] = d[k].filter(f); };
  keep('classes', c => !isPracticeClass(c.id));
  for (const k of ['staff', 'enroll', 'attendance', 'homework', 'lessons', 'notes', 'rounds', 'school', 'clinics', 'monthly']) keep(k, r => !isPracticeClass(r.class_id));
  keep('students', s => !isPractice(s.id));
  for (const k of ['enroll', 'attendance', 'homework', 'notes', 'school', 'monthly']) keep(k, r => !isPractice(r.student_id) && !isPractice(r.id));
  keep('rounds', r => !rounds.has(r.id));
  keep('results', r => !rounds.has(r.round_id) && !isPractice(r.student_id));
  keep('clinics', c => !clinics.has(c.id));
  keep('bookings', b => !clinics.has(b.session_id) && !isPractice(b.student_id));
  keep('lessons', l => !lessonKeys.has(`${l.class_id}|${l.d}`));
  return d;
}

/** DB 기록 → 종류별 노션 줄 { kind: [{ key, props }] } */
export function buildRows(d) {
  const cls = new Map(d.classes.map(c => {
    const branch = c.branch ? String(c.branch).replace(/^러셀 /, '') : '';
    return [c.id, { ...c, branchShort: branch, label: [branch, c.name].filter(Boolean).join(' ') }];
  }));
  const clsLabel = id => cls.get(id)?.label || (id ? '지난 반' : '');
  const stu = new Map(d.students.map(s => [s.id, s]));
  const sname = id => stu.get(id)?.name || '(지운 학생)';
  const byName = (a, b) => sname(a.student_id).localeCompare(sname(b.student_id), 'ko');
  const out = Object.fromEntries(Object.keys(KINDS).map(k => [k, []]));

  // 반
  const staffBy = byKey(d.staff, r => r.class_id);
  const enrollByClass = byKey(d.enroll, r => r.class_id);
  const enrollByStu = byKey(d.enroll, r => r.student_id);
  for (const c of cls.values()) {
    const roster = (enrollByClass.get(c.id) || []).map(e => stu.get(e.student_id)).filter(s => s && s.active).map(s => s.name).sort((a, b) => a.localeCompare(b, 'ko'));
    out.classes.push({ key: c.id, props: {
      '반': T(c.label), '지점': S(c.branch), '과목': S(c.subject), '운영 중': C(c.active), '시작일': D(c.start_day),
      '담당': R((staffBy.get(c.id) || []).map(r => r.name).sort().join(', ')), '학생 수': N(roster.length), '학생 명단': R(roster.join(', ')), '운영실 ID': R(c.id),
    } });
  }

  // 반×날짜로 묶기: 수업 기록·출결·숙제·학생 기록이 하나라도 있는 날
  const k2 = (c, day) => `${c}|${day}`;
  const attBy = byKey(d.attendance, r => k2(r.class_id, r.day));
  const hwBy = byKey(d.homework, r => k2(r.class_id, r.day));
  const notesBy = byKey(d.notes, r => k2(r.class_id, r.day));
  const logBy = new Map(d.lessons.map(l => [k2(l.class_id, l.d), l]));
  const days = new Set([...attBy.keys(), ...hwBy.keys(), ...notesBy.keys(), ...logBy.keys()]);
  const lessonInfo = [];
  for (const key of [...days].sort()) {
    const [classId, day] = key.split('|');
    const log = logBy.get(key) || {};
    const att = (attBy.get(key) || []).slice().sort(byName);
    const hw = (hwBy.get(key) || []).slice().sort(byName);
    const notes = (notesBy.get(key) || []).filter(n => n.goal || n.feedback).sort(byName);
    const week = log.week ?? att.reduce((m, a) => (a.week != null && (m == null || a.week > m) ? a.week : m), null);
    const label = clsLabel(classId), branch = cls.get(classId)?.branch;
    const head = `${label} · ${md(day)}${week ? ` (${week}주차)` : ''}`;
    lessonInfo.push({ classId, day, week, log, att, hw });

    // 수업 기록: 수업 내용이나 학생 목표·피드백이 있는 날
    if (logBy.has(key) || notes.length) {
      out.lessons.push({ key, props: {
        '수업': T(head), '반': S(label), '지점': S(branch), '날짜': D(day), '주차': N(week),
        '배운 내용': R(log.learned), '다음 과제': R(log.next_task), '공지': R(log.notice), '시험 난이도': S(LEVEL[log.test_level]),
        '학생별 목표·피드백': R(notes.map(n => `${sname(n.student_id)}: ${[n.goal && `목표(${GOAL[n.goal_status] || n.goal_status}) ${n.goal}`, n.feedback && `피드백 ${n.feedback}`].filter(Boolean).join(' · ')}`).join('\n')),
        '운영실 ID': R(key),
      } });
    }

    // 출결
    if (att.length) {
      const cnt = st => att.filter(a => a.status === st).length;
      out.attendance.push({ key, props: {
        '출결': T(head), '반': S(label), '지점': S(branch), '날짜': D(day), '주차': N(week),
        '출석': N(cnt('present')), '지각': N(cnt('late')), '조퇴': N(cnt('early')), '결석': N(cnt('absent')), '사유결석': N(cnt('excused')),
        '출석률(%)': N(pct(att.filter(a => a.status !== 'absent' && a.status !== 'excused').length, att.length)),
        '결석·지각 학생': R(att.filter(a => a.status !== 'present').map(a => `${sname(a.student_id)}(${ATT[a.status] || a.status})`).join(', ')),
        '학생별 출결': R(att.map(a => `${sname(a.student_id)} ${ATT[a.status] || a.status}`).join(', ')),
        '운영실 ID': R(key),
      } });
    }

    // 숙제 검사: 과제 하나씩
    for (const [title, hs] of byKey(hw, h => h.title)) {
      const n = st => hs.filter(h => h.status === st).length;
      const good = hs.filter(h => (h.status ? h.status === 'good' : h.completed)).length;
      const poor = n('poor'), miss = hs.filter(h => (h.status ? h.status === 'missing' : !h.completed)).length;
      out.homework.push({ key: `${key}|${title}`, props: {
        '숙제': T(`${head} · ${title}`), '반': S(label), '지점': S(branch), '날짜': D(day), '과제': R(title),
        '검사 인원': N(hs.length), '잘함': N(good), '미흡': N(poor), '안 함': N(miss), '완료율(%)': N(pct(hs.filter(hwDone).length, hs.length)),
        '못 한 학생': R(hs.filter(h => !hwDone(h)).map(h => `${sname(h.student_id)}(${hwLabel(h)})`).join(', ')),
        '학생별 결과': R(hs.map(h => `${sname(h.student_id)} ${hwLabel(h)}`).join(', ')),
        '운영실 ID': R(`${key}|${title}`),
      } });
    }
  }

  // 시험 성적 (회차)
  const resBy = byKey(d.results, r => r.round_id);
  const roundsWithStats = [];
  for (const r of d.rounds) {
    const rs = (resBy.get(r.id) || []).slice().sort(byName);
    const took = rs.filter(x => !x.absent && x.score != null);
    const scores = took.map(x => Number(x.score));
    const mean = avg(scores);
    roundsWithStats.push({ ...r, mean, n: took.length });
    out.tests.push({ key: r.id, props: {
      '시험': T(`${clsLabel(r.class_id)} · ${r.title} ${r.round_no}회`), '반': S(clsLabel(r.class_id)), '지점': S(cls.get(r.class_id)?.branch), '날짜': D(r.day),
      '시험지': R(r.title), '과목': S(r.subject), '회차': N(r.round_no), '단원': R(unitsText(r.units)),
      '응시': N(took.length), '결시': N(rs.filter(x => x.absent).length), '평균': N(mean), '최고': N(scores.length ? Math.max(...scores) : null), '최저': N(scores.length ? Math.min(...scores) : null),
      '학생별 점수': R(took.map(x => `${sname(x.student_id)} ${Number(x.score)}${x.correct != null ? `(${x.correct}개)` : ''}`).join(', ')),
      '결시 학생': R(rs.filter(x => x.absent).map(x => sname(x.student_id)).join(', ')), '운영실 ID': R(r.id),
    } });
  }

  // 주간 요약 (반×주차): 주차가 있는 수업 날만
  const weekBy = byKey(lessonInfo.filter(l => l.week != null), l => `${l.classId}|${l.week}`);
  const lessonsByClass = byKey(lessonInfo, l => l.classId);
  const weekOfDay = (classId, day) => { // 그날 또는 그 전 마지막 수업의 주차
    let w = null;
    for (const l of lessonsByClass.get(classId) || []) if (l.day <= day && l.week != null) w = l.week;
    return w;
  };
  const roundsByWeek = byKey(roundsWithStats, r => `${r.class_id}|${weekOfDay(r.class_id, r.day)}`);
  for (const [key, ls] of weekBy) {
    const [classId, week] = key.split('|');
    ls.sort((a, b) => a.day.localeCompare(b.day));
    const att = ls.flatMap(l => l.att), hw = ls.flatMap(l => l.hw);
    const attended = att.filter(a => a.status !== 'absent' && a.status !== 'excused').length;
    const absent = [...new Set(att.filter(a => a.status === 'absent' || a.status === 'excused').map(a => sname(a.student_id)))];
    const noHw = [...new Set(hw.filter(h => !hwDone(h)).map(h => sname(h.student_id)))];
    const rounds = (roundsByWeek.get(key) || []).map(r => `${md(r.day)} ${r.title} ${r.round_no}회: 평균 ${r.mean == null ? '-' : Math.round(r.mean * 10) / 10} (${r.n}명)`);
    out.weeks.push({ key, props: {
      '주차': T(`${clsLabel(classId)} · ${week}주차`), '반': S(clsLabel(classId)), '지점': S(cls.get(classId)?.branch), '주차 번호': N(Number(week)),
      '기간': D(ls[0].day, ls[ls.length - 1].day), '수업 날짜': R(ls.map(l => md(l.day)).join(', ')),
      '배운 내용': R(ls.filter(l => l.log.learned).map(l => `${md(l.day)} ${l.log.learned}`).join('\n')),
      '출석률(%)': N(pct(attended, att.length)), '숙제 완료율(%)': N(pct(hw.filter(hwDone).length, hw.length)),
      '시험': R(rounds.join('\n')), '결석 학생': R(absent.join(', ')), '숙제 못 한 학생': R(noHw.join(', ')), '운영실 ID': R(key),
    } });
  }

  // 반 (누적 요약): 반별로 다른 AI가 한눈에 보게
  const weekRows = byKey(out.weeks.map(w => ({ w, classId: w.key.split('|')[0], n: Number(w.key.split('|')[1]) })), x => x.classId);
  const roundsByClass = byKey(roundsWithStats.filter(r => r.mean != null), r => r.class_id);
  const plain = p => (p?.rich_text || []).map(t => t.text.content).join('');
  for (const row of out.classes) {
    const ls = lessonsByClass.get(row.key) || [];
    const att = ls.flatMap(l => l.att), hw = ls.flatMap(l => l.hw);
    const rs = roundsByClass.get(row.key) || [];
    const recent = (weekRows.get(row.key) || []).sort((a, b) => b.n - a.n).slice(0, 4).map(({ w, n }) =>
      `${n}주차: 출석률 ${w.props['출석률(%)'].number ?? '-'}%, 숙제 ${w.props['숙제 완료율(%)'].number ?? '-'}%${plain(w.props['시험']) ? `, 시험 ${plain(w.props['시험']).split('\n').join(' / ')}` : ''}`);
    Object.assign(row.props, {
      '수업 수': N(ls.length), '마지막 수업': D(ls.length ? ls.map(l => l.day).sort().pop() : null),
      '누적 출석률(%)': N(pct(att.filter(a => a.status !== 'absent' && a.status !== 'excused').length, att.length)),
      '누적 숙제 완료율(%)': N(pct(hw.filter(hwDone).length, hw.length)),
      '시험 평균': N(rs.length ? avg(rs.map(r => r.mean)) : null), '최근 주차 요약': R(recent.join('\n')),
    });
  }

  // 학생 (누적 요약)
  const attByStu = byKey(d.attendance, r => r.student_id);
  const hwByStu = byKey(d.homework, r => r.student_id);
  const resByStu = byKey(d.results, r => r.student_id);
  const notesByStu = byKey(d.notes, r => r.student_id);
  const roundById = new Map(d.rounds.map(r => [r.id, r]));
  for (const s of d.students) {
    const att = attByStu.get(s.id) || [], hw = hwByStu.get(s.id) || [];
    const took = (resByStu.get(s.id) || []).filter(x => !x.absent && x.score != null && roundById.has(x.round_id))
      .map(x => ({ ...x, r: roundById.get(x.round_id) })).sort((a, b) => b.r.day.localeCompare(a.r.day));
    const notes = (notesByStu.get(s.id) || []).filter(n => n.goal || n.feedback).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 3);
    out.students.push({ key: s.id, props: {
      '이름': T(s.name), '반': M((enrollByStu.get(s.id) || []).map(e => clsLabel(e.class_id))), '학교': R(s.school), '학년': S(s.grade), '재원': C(s.active), '등록일': D(s.reg),
      '출석': N(att.filter(a => a.status === 'present').length), '지각·조퇴': N(att.filter(a => a.status === 'late' || a.status === 'early').length),
      '결석': N(att.filter(a => a.status === 'absent').length), '사유결석': N(att.filter(a => a.status === 'excused').length),
      '숙제 완료율(%)': N(pct(hw.filter(hwDone).length, hw.length)), '시험 평균': N(avg(took.map(x => Number(x.score)))),
      '최근 시험': R(took.slice(0, 5).map(x => `${md(x.r.day)} ${x.r.title} ${x.r.round_no}회 ${Number(x.score)}`).join('\n')),
      '최근 목표·피드백': R(notes.map(n => `${md(n.day)} ${[n.goal && `목표(${GOAL[n.goal_status] || n.goal_status}): ${n.goal}`, n.feedback && `피드백: ${n.feedback}`].filter(Boolean).join(' · ')}`).join('\n')),
      '운영실 ID': R(s.id),
    } });
  }

  // 학교 시험
  for (const x of d.school) {
    out.school.push({ key: x.id, props: {
      '시험': T(`${sname(x.student_id)} · ${x.subject} ${x.title}`), '학생': S(sname(x.student_id)), '반': S(clsLabel(x.class_id)), '날짜': D(x.day),
      '과목': S(x.subject), '점수': N(x.score), '만점': N(x.max_score), '운영실 ID': R(x.id),
    } });
  }

  // 클리닉
  const bookBy = byKey(d.bookings, b => b.session_id);
  for (const c of d.clinics) {
    const bs = (bookBy.get(c.id) || []).slice().sort(byName);
    const time = c.st ? `${c.st}${c.et ? '~' + c.et : ''}` : '';
    out.clinic.push({ key: c.id, props: {
      '클리닉': T(`${md(c.day)} ${time} ${c.title || '클리닉'}${c.class_id ? ` · ${clsLabel(c.class_id)}` : ''}`.replace(/\s+/g, ' ').trim()),
      '반': S(c.class_id ? clsLabel(c.class_id) : '모든 반'), '날짜': D(c.st ? `${c.day}T${c.st}:00+09:00` : c.day, c.et ? `${c.day}T${c.et}:00+09:00` : null),
      '장소': R(c.place), '담당': R(c.staff_name), '정원': N(c.capacity), '예약': N(bs.filter(b => b.status !== 'canceled').length), '참석': N(bs.filter(b => b.status === 'attended').length),
      '학생별': R(bs.map(b => `${sname(b.student_id)}(${BOOK[b.status] || b.status}${b.note ? `: ${b.note}` : ''})`).join(', ')), '메모': R(c.memo), '운영실 ID': R(c.id),
    } });
  }

  // 월말 평가
  for (const m of d.monthly) {
    out.monthly.push({ key: m.id, props: {
      '평가': T(`${sname(m.student_id)} · ${m.month.slice(0, 4)}년 ${Number(m.month.slice(5, 7))}월`), '학생': S(sname(m.student_id)), '반': S(clsLabel(m.class_id)),
      '월': D(m.month), '코멘트': R(m.comment), '보냄': C(m.sent), '보낸 날': D(m.sent), '운영실 ID': R(m.id),
    } });
  }
  // 받은 문제 (052)
  const ISSUE_ST = { new: '새 문제', checking: '확인 중', done: '해결' };
  for (const x of d.issues || []) {
    const errs = (Array.isArray(x.errors) ? x.errors : []).filter(e => e && !['nav', 'toast'].includes(e.kind));
    const first = String(x.note || '').split('\n')[0].trim() || (errs[0] ? String(errs[0].msg) : '설명 없음');
    out.issues.push({ key: x.id, props: {
      '문제': T(first.slice(0, 80)), '받은 때': D(x.at), '앱': S(x.app === 'bank' ? '문제은행' : '운영실'), '버전': R(x.app_version), '컴퓨터': R(x.os), '화면': R(x.route),
      '설명': R(x.note), '최근 오류': R(errs.slice(-8).map(e => `[${e.kind}] ${e.msg}${e.at ? ' @' + e.at : ''}`).join('\n')),
      '상태': S(ISSUE_ST[x.status] || x.status), '보낸 사람': S(x.reporter_name), '사진': C(x.shot), '관리자 메모': R(x.admin_note), '운영실 ID': R(x.id),
    } });
  }
  return out;
}

const hashOf = props => createHash('sha1').update(JSON.stringify(props)).digest('hex');

export function makeRecordSync({ db, token, page, fetchImpl = fetch, log = console, pause = 350 }) {
  const call = notionCaller({ token, fetchImpl, pause });
  const state = async key => (await db.query(`select value from ops.notion_state where key = $1`, [key])).rows[0]?.value;
  const setState = (key, value) => db.query(`insert into ops.notion_state(key, value) values ($1, $2) on conflict (key) do update set value = excluded.value, updated_at = now()`, [key, value]);
  const fixed = new Set(); // 이번 실행에서 모양(속성)을 맞춘 데이터베이스
  const gone = e => e.status === 404 || e.code === 'object_not_found';

  async function hubPage() {
    const have = await state('records_page');
    if (have) return have;
    const parent = pageIdOf(page);
    if (!parent) throw new Error('NOTION_TODO_PAGE 가 노션 페이지 주소가 아니에요');
    const para = s => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: chunks(s) } });
    const made = await call('POST', '/pages', {
      parent: { type: 'page_id', page_id: parent },
      properties: { title: { title: chunks('5CIENCE 운영실 기록') } },
      icon: { type: 'emoji', emoji: '📚' },
      children: [
        para('5CIENCE 운영실 앱(Railway DB)의 기록이 3분마다 자동으로 채워지는 곳이에요. 한 방향이라 여기서 고쳐도 앱에는 돌아가지 않아요.'),
        para('분야별 데이터베이스: 기본(반 · 학생) / 수업(수업 기록 · 출결 · 숙제 검사 · 주간 요약) / 성적(시험 성적 · 학교 시험) / 관리(클리닉 · 월말 평가 · 받은 문제). 모든 줄에는 앱 쪽 ID가 "운영실 ID"로 붙어 있어요.'),
        para('전화번호, 학부모 연락처, 리포트·투표 링크, 학생 메모, 상담 기록, 문자 기록은 일부러 넣지 않아요. 할 일은 위쪽 "5CIENCE 할 일"에 따로 있어요.'),
      ],
    });
    await setState('records_page', made.id);
    log.log?.(`노션 운영실 기록 페이지를 만들었어요: ${made.id}`);
    return made.id;
  }

  async function databaseId(kind) {
    const key = `records_db_${kind}`;
    const have = await state(key);
    const def = KINDS[kind];
    if (have) {
      if (!fixed.has(kind)) { // 새로 생긴 속성을 노션에도 더해요 (있는 속성은 그대로)
        try { await call('PATCH', `/databases/${have}`, { description: chunks(def.desc), properties: def.schema }); fixed.add(kind); return have; }
        catch (e) { if (!gone(e)) throw e; await forget(kind); }
      } else return have;
    }
    const made = await call('POST', '/databases', {
      parent: { type: 'page_id', page_id: await hubPage() },
      title: chunks(def.title), description: chunks(def.desc), is_inline: false, properties: def.schema,
      ...(def.icon ? { icon: { type: 'emoji', emoji: def.icon } } : {}),
    });
    await setState(key, made.id);
    fixed.add(kind);
    log.log?.(`노션 데이터베이스를 만들었어요: ${def.title}`);
    return made.id;
  }

  async function forget(kind) { // 노션에서 데이터베이스를 지웠으면 처음부터 다시 만들어요
    await db.query(`delete from ops.notion_state where key = $1`, [`records_db_${kind}`]);
    await db.query(`delete from ops.notion_rows where kind = $1`, [kind]);
    fixed.delete(kind);
  }

  async function tick() {
    const built = buildRows(await load(db));
    const { rows: sentRows } = await db.query(`select kind, row_key, page_id, hash from ops.notion_rows`);
    const sentMap = new Map(sentRows.map(r => [`${r.kind}\u0000${r.row_key}`, r]));
    let writes = 0, sent = 0, archived = 0, more = false;
    for (const kind of Object.keys(KINDS)) {
      const rows = built[kind];
      const todo = rows.filter(r => sentMap.get(`${kind}\u0000${r.key}`)?.hash !== hashOf(r.props));
      const live = new Set(rows.map(r => r.key));
      const stale = sentRows.filter(r => r.kind === kind && !live.has(r.row_key));
      if (!todo.length && !stale.length) continue;
      if (writes >= MAX_WRITES) { more = true; break; }
      let dbId = await databaseId(kind);
      for (const r of todo) {
        if (writes >= MAX_WRITES) { more = true; break; }
        const h = hashOf(r.props);
        let pageId = sentMap.get(`${kind}\u0000${r.key}`)?.page_id;
        if (pageId) {
          try { await call('PATCH', `/pages/${pageId}`, { properties: r.props, archived: false }); }
          catch (e) { if (gone(e)) pageId = null; else throw e; }
        }
        if (!pageId) {
          try { pageId = (await call('POST', '/pages', { parent: { database_id: dbId }, properties: r.props })).id; }
          catch (e) { if (!gone(e)) throw e; await forget(kind); more = true; break; }
        }
        await db.query(`insert into ops.notion_rows(kind, row_key, page_id, hash, synced_at) values ($1,$2,$3,$4,now())
          on conflict (kind, row_key) do update set page_id = excluded.page_id, hash = excluded.hash, synced_at = now()`, [kind, r.key, pageId, h]);
        writes++; sent++;
      }
      for (const o of stale) {
        if (writes >= MAX_WRITES) { more = true; break; }
        try { await call('PATCH', `/pages/${o.page_id}`, { archived: true }); }
        catch (e) { if (!(gone(e) || e.status === 400)) throw e; }
        await db.query(`delete from ops.notion_rows where kind = $1 and row_key = $2`, [kind, o.row_key]);
        writes++; archived++;
      }
    }
    if (sent || archived) log.log?.(`노션 운영실 기록 동기화: 보냄 ${sent} · 보관 ${archived}${more ? ' (남은 것은 다음에)' : ''}`);
    return { sent, archived, more };
  }
  return { tick, databaseId, hubPage };
}

/** api 서버에서 3분마다 돌려요(남은 게 있으면 1분 뒤 이어서). 변수가 없으면 아무것도 안 해요. */
export async function startNotionRecords(env) {
  const token = env('NOTION_TOKEN'), page = env('NOTION_TODO_PAGE'), url = env('DATABASE_URL');
  if (!token || !page || !url || env('NOTION_RECORDS') === '0') { console.log('노션 운영실 기록 동기화: 꺼짐'); return null; }
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  pool.on('error', e => console.warn('노션 기록 동기화 DB 연결 오류:', e.message));
  const sync = makeRecordSync({ db: pool, token, page });
  let busy = false, lastErr = '', timer = null;
  const run = async () => {
    if (busy) return; busy = true;
    let next = 180000;
    try { const r = await sync.tick(); if (r.more) next = 60000; lastErr = ''; }
    catch (e) { if (e.message !== lastErr) console.warn('노션 운영실 기록 동기화 실패:', e.message); lastErr = e.message; }
    finally { busy = false; clearTimeout(timer); timer = setTimeout(run, next); timer.unref?.(); }
  };
  timer = setTimeout(run, 40000); timer.unref?.();
  console.log('노션 운영실 기록 동기화: 켜짐 (3분마다)');
  return sync;
}
