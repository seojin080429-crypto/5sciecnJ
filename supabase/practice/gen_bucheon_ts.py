#!/usr/bin/env python3
"""러셀 부천 통합과학(bc-ts) 연습용 가상 데이터 → 051 마이그레이션 SQL 생성 (결정적: 같은 seed면 같은 결과)."""
import json, math, random, datetime as dt, sys

R = random.Random(20261212)
CID = 'practice-bc-ts'  # 연습 전용 반 (러셀 부천 · 통합과학(연습), 개강 2026-10-24)
def uid(kind, n):  # 5eed + 종류 + 번호 → 지우기·노션 제외 때 앞자리로 알아봄
    return f'5eed{kind:04x}-0000-4000-8000-{n:012x}'
def q(s):
    return 'null' if s is None else "'" + str(s).replace("'", "''") + "'"
def j(v):
    return q(json.dumps(v, ensure_ascii=False)) + '::jsonb'

NAMES = ['강도윤', '김서연', '김하준', '박지호', '박서윤', '이준우', '이하은', '정민재',
         '최지우', '최예준', '한소율', '윤시우', '장유나', '임건우', '오채원', '신태윤']
SCHOOLS = ['부천중', '상일중', '중흥중', '석천중']
studs = []
for i, nm in enumerate(NAMES):
    studs.append(dict(id=uid(1, i + 1), name=nm + '(연습)', school=SCHOOLS[i % 4],
                      ability=R.gauss(0.55, 1.0), diligence=R.uniform(0.55, 0.98), punct=R.uniform(0.8, 0.99)))

START = dt.date(2026, 10, 24)  # 연습 반 개강일(토) = 1주차 → 8주차 = 2026-12-12
WEEKS = 8
days = [START + dt.timedelta(days=7 * w) for w in range(WEEKS)]
UNITS = [
    ['자연 세계의 이해', '우주 초기 원소의 형성'],
    ['우주 초기 원소의 형성', '별의 진화와 다양한 원소의 형성'],
    ['별의 진화와 다양한 원소의 형성', '자연의 규칙성'],
    ['자연의 규칙성', '화학 결합과 물질의 성질'],
    ['화학 결합과 물질의 성질', '지각과 생명체를 구성하는 물질의 규칙성'],
    ['지각과 생명체를 구성하는 물질의 규칙성', '물질의 전기적 성질'],
    ['물질의 전기적 성질', '지구시스템과 상호작용'],
    ['지구시스템과 상호작용', '지권의 변화와 판의 운동'],
]
HW = ['워크북 p.4~15', '워크북 p.16~27', '워크북 p.28~39', '워크북 p.40~53',
      '워크북 p.54~65', '워크북 p.66~77', '워크북 p.78~89', '워크북 p.90~101']
NEXT = ['다음 주 복습 테스트: 원소의 형성', '다음 주 복습 테스트: 별의 진화', '다음 주 복습 테스트: 자연의 규칙성',
        '다음 주 복습 테스트: 화학 결합', '다음 주 복습 테스트: 지각·생명체 구성 물질', '다음 주 복습 테스트: 전기적 성질',
        '다음 주 복습 테스트: 지구시스템', '다음 주: 1단원 누적 테스트']

out = ['-- 055 연습용 가상 데이터 다시 넣기 (정서진 2026-12-12: 12월 월간 리포트가 비어 보임)',
       '-- 051 은 진짜 반(bc-ts, 개강 2027-01-02)의 1~2월 날짜라 지금(12월) 리포트·통계에 안 잡혔어요.',
       '-- → 051 데이터를 지우고, 연습 전용 반 "통합과학(연습)"(러셀 부천, 개강 2026-10-24 토)에 1~8주차(10/24 ~ 12/12)로 다시 넣어요.',
       '-- 가상 학생 16명(이름 끝 "(연습)", 연락처 없음 → 문자·알림톡 안 나감). 모든 가상 id 는 5eed 로 시작.',
       '-- 한 번에 지우기: select public.clear_practice_data();  (연습 반까지 지워요) / 노션 동기화는 이 반·5eed 기록을 빼요.',
       '',
       'select public.clear_practice_data();',
       "insert into public.classes (id, branch_id, name, subject, active, sort, start_day) values ('practice-bc-ts', 'bc', '통합과학(연습)', '통합과학1', true, 99, '2026-10-24') on conflict (id) do update set start_day = excluded.start_day, active = true;",
       '',
       'create table if not exists ops.practice_lessons (class_id text not null, day date not null, primary key (class_id, day));',
       'revoke all on ops.practice_lessons from public, anon, authenticated;',
       '',
       'insert into public.students (id, name, school, grade, memo, active, created_at) values']
out.append(',\n'.join(f"({q(s['id'])}, {q(s['name'])}, {q(s['school'])}, '중3', '연습용 가상 학생이에요. 지워도 돼요.', true, '2026-10-20 00:00+09')" for s in studs) + '\non conflict (id) do nothing;')
out.append('insert into public.enrollments (class_id, student_id, created_at) values')
out.append(',\n'.join(f"('{CID}', {q(s['id'])}, '2026-10-20 00:00+09')" for s in studs) + '\non conflict do nothing;')

# 시험지 8개 (20문항 5지선다, 문항당 5점)
tests, rounds = [], []
ALL_PREV = [u for w in UNITS for u in w]
for w in range(WEEKS):
    tid, rid = uid(2, w + 1), uid(3, w + 1)
    key = [str(R.randint(1, 5)) for _ in range(20)]
    if w % 3 == 1: key[R.randrange(20)] = '2|4'  # 복수 정답 문항 하나
    cur, prev = UNITS[w], list(dict.fromkeys(u for ws in UNITS[:w] for u in ws if u not in UNITS[w]))
    units = []
    for i in range(20):
        if i < 14 or not prev: u = cur[0] if i < 7 else cur[1]
        else: u = R.choice(prev)
        units.append([u, cur[1]] if (i == 6 and u != cur[1]) else u)  # 한 문항은 단원 두 개
    diff = [R.gauss(0, 0.9) + (0.5 if i >= 15 else 0) for i in range(20)]  # 뒤 문항이 조금 더 어려움
    tests.append(dict(id=tid, title=f'[연습] 통합과학1 복습 테스트 {w + 1}주차', key=key, units=units, diff=diff))
    rounds.append(dict(id=rid, test=tid, no=w + 1, day=days[w]))
out.append('insert into public.tests (id, title, subject, choices, answers, points, units, created_at) values')
out.append(',\n'.join(f"({q(t['id'])}, {q(t['title'])}, '통합과학1', 5, {j(t['key'])}, null, {j(t['units'])}, '2026-10-20 00:00+09')" for t in tests) + '\non conflict (id) do nothing;')
out.append('insert into public.rounds (id, class_id, test_id, round_no, held_on, created_at) values')
out.append(',\n'.join(f"({q(r['id'])}, '{CID}', {q(r['test'])}, (select coalesce(max(round_no), 0) from public.rounds where class_id = '{CID}') + {i + 1}, '{r['day']}', '2026-10-20 00:00+09')" for i, r in enumerate(rounds)) + '\non conflict (id) do nothing;')

# 출결
att = {}
for w, d in enumerate(days):
    for s in studs:
        x = R.random()
        st = 'present'
        if x > s['punct']: st = R.choice(['absent', 'late', 'late', 'excused', 'early'])
        att[(s['id'], w)] = st
out.append('insert into public.attendance (class_id, student_id, day, status, memo, week) values')
MEMO = {'absent': '연락 없이 결석 (연습)', 'late': '10분 지각', 'excused': '학교 행사로 결석', 'early': '병원 진료로 조퇴'}
out.append(',\n'.join(f"('{CID}', {q(sid)}, '{days[w]}', '{st}', {q(MEMO.get(st))}, {w + 1})" for (sid, w), st in att.items()) + '\non conflict do nothing;')

# 결과 (결석·공결이면 결시)
res, avgs = [], []
for w, r in enumerate(rounds):
    t = tests[w]; tot = []
    for s in studs:
        if att[(s['id'], w)] in ('absent', 'excused'):
            res.append(f"({q(r['id'])}, {q(s['id'])}, '[]'::jsonb, null, null, true)"); continue
        growth = 0.06 * w * (s['diligence'] - 0.6) * 3
        ans, c = [], 0
        for i, k in enumerate(t['key']):
            p = 1 / (1 + math.exp(-(s['ability'] + growth - t['diff'][i] + 0.6)))
            keys = k.split('|')
            if R.random() < p: a = keys[0]
            else:
                a = R.choice([str(o) for o in range(1, 6) if str(o) not in keys])
                if R.random() < 0.03: a = ''  # 빈칸
            ans.append(a)
            if a and a in keys: c += 1
        score = round(c * 5.0, 1); tot.append(score)
        res.append(f"({q(r['id'])}, {q(s['id'])}, {j(ans)}, {c}, {score}, false)")
    avgs.append(sum(tot) / len(tot))
out.append('insert into public.results (round_id, student_id, answers, correct, score, absent) values')
out.append(',\n'.join(res) + '\non conflict do nothing;')

# 숙제
out.append('insert into public.homework_records (class_id, student_id, day, title, completed, status) values')
hw = []
for w, d in enumerate(days):
    for s in studs:
        if att[(s['id'], w)] in ('absent', 'excused'): continue
        x = R.random()
        st = 'good' if x < s['diligence'] else ('poor' if x < s['diligence'] + (1 - s['diligence']) * 0.6 else 'missing')
        hw.append(f"('{CID}', {q(s['id'])}, '{d}', {q(HW[w])}, {'false' if st == 'missing' else 'true'}, '{st}')")
out.append(',\n'.join(hw) + '\non conflict do nothing;')

# 수업 기록 (이미 쓴 날은 그대로 두고, 새로 넣은 날만 ops.practice_lessons 에 남겨요)
out.append('with ins as (insert into public.lesson_logs (class_id, day, week, learned, test_level, next_task, notice) values')
ll = []
for w, d in enumerate(days):
    lvl = 'easy' if avgs[w] >= 80 else 'normal' if avgs[w] >= 60 else 'hard'
    note = '다음 주는 단원 누적 테스트가 있어요.' if w == WEEKS - 2 else None
    ll.append(f"('{CID}', '{d}', {w + 1}, {q(', '.join(UNITS[w]))}, '{lvl}', {q(NEXT[w] + ' · 숙제 ' + HW[min(w + 1, WEEKS - 1)])}, {q(note)})")
out.append(',\n'.join(ll) + '\non conflict (class_id, day) do nothing returning class_id, day)\ninsert into ops.practice_lessons select class_id, day from ins on conflict do nothing;')

# 학생별 목표·피드백 (격주)
FB = ['개념 이해가 빨라요. 서술형 근거 쓰기를 연습해요.', '계산 실수가 줄었어요.', '그래프 해석 문항에서 자주 틀려요.',
      '숙제를 꼼꼼히 해 왔어요.', '오답 정리를 더 자세히 해 보세요.', '수업 집중도가 좋아요.', '용어 정의를 정확히 외워야 해요.']
GOALS = ['오답 노트 10문항 정리', '워크북 개념 정리 다시 보기', '주기율표 1~20번 외우기', '복습 테스트 80점 넘기기', '클리닉 1회 참석']
out.append('insert into public.student_learning_notes (class_id, student_id, day, feedback, goal, goal_status) values')
nt = []
for w in range(0, WEEKS, 2):
    for s in R.sample(studs, 8):
        gs = 'pending' if w == WEEKS - 2 else R.choice(['done', 'done', 'partial', 'pending'])
        nt.append(f"('{CID}', {q(s['id'])}, '{days[w]}', {q(R.choice(FB))}, {q(R.choice(GOALS))}, '{gs}')")
out.append(',\n'.join(nt) + '\non conflict do nothing;')

# 클리닉 (매주 수요일, 성적 낮은 학생 위주)
out.append('insert into public.clinic_sessions (id, class_id, day, start_time, end_time, title, place, capacity, staff_name, memo) values')
cs = []
for w in range(WEEKS):
    d = days[w] + dt.timedelta(days=4)
    cs.append(f"({q(uid(4, w + 1))}, '{CID}', '{d}', '18:30', '21:00', '[연습] 통합과학 클리닉', '부천 2관 자습실', 8, '오준석', '연습용 가상 클리닉이에요.')")
out.append(',\n'.join(cs) + '\non conflict (id) do nothing;')
out.append('insert into public.clinic_bookings (session_id, student_id, status, note) values')
bk = []
weak = sorted(studs, key=lambda s: s['ability'])
for w in range(WEEKS):
    for s in R.sample(weak[:9], R.randint(3, 6)):
        st = R.choice(['attended', 'attended', 'attended', 'absent', 'canceled']) if w < WEEKS - 1 else 'booked'
        bk.append(f"({q(uid(4, w + 1))}, {q(s['id'])}, '{st}', {q('오답 풀이' if st == 'attended' else None)})")
out.append(',\n'.join(bk) + '\non conflict do nothing;')

# 월말 평가 (1월·2월)
CM = ['꾸준히 성실하게 참여하고 있어요. 다음 달에는 서술형 대비를 함께 해요.',
      '점수가 조금씩 오르고 있어요. 오답 정리를 꾸준히 하면 더 좋아질 거예요.',
      '개념 이해는 좋은데 실수가 잦아요. 문제를 끝까지 읽는 습관을 들여요.',
      '숙제 이행이 아쉬워요. 집에서 복습 시간을 조금 더 확보해 주세요.']
out.append('insert into public.monthly_reports (id, class_id, student_id, month, comment) values')
mr = []
for mi, m in enumerate(['2026-10-01', '2026-11-01', '2026-12-01']):
    for i, s in enumerate(studs):
        mr.append(f"({q(uid(5, mi * 100 + i + 1))}, '{CID}', {q(s['id'])}, '{m}', {q(R.choice(CM) if mi == 0 or R.random() < 0.5 else None)})")
out.append(',\n'.join(mr) + '\non conflict do nothing;')

# 내신(중3 2학기 기말)
out.append('insert into public.school_exam_scores (id, class_id, student_id, day, subject, title, score, max_score) values')
se = []
for i, s in enumerate(studs):
    sc = max(35, min(100, round(72 + 14 * s['ability'] + R.gauss(0, 6))))
    se.append(f"({q(uid(6, i + 1))}, '{CID}', {q(s['id'])}, '2026-12-03', '과학', '중3 2학기 기말고사', {sc}, 100)")
out.append(',\n'.join(se) + '\non conflict do nothing;')

# 지우기 함수 (관리자 또는 서버)
out.append(r"""
create or replace function public.clear_practice_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n_students int; n_tests int; n_lessons int;
begin
  if auth.uid() is not null and not public.is_admin() then raise exception '관리자만 지울 수 있어요'; end if;
  delete from public.clinic_sessions where id::text like '5eed%';
  delete from public.monthly_reports where id::text like '5eed%' or student_id::text like '5eed%';
  delete from public.school_exam_scores where id::text like '5eed%';
  delete from public.rounds where id::text like '5eed%';
  delete from public.tests where id::text like '5eed%'; get diagnostics n_tests = row_count;
  delete from public.students where id::text like '5eed%'; get diagnostics n_students = row_count;
  delete from public.lesson_logs l using ops.practice_lessons p where l.class_id = p.class_id and l.day = p.day; get diagnostics n_lessons = row_count;
  delete from ops.practice_lessons;
  delete from public.classes where id like 'practice-%';
  return jsonb_build_object('students', n_students, 'tests', n_tests, 'lessons', n_lessons);
end $$;
revoke all on function public.clear_practice_data() from public, anon;
grant execute on function public.clear_practice_data() to authenticated, service_role;
""")
print('\n'.join(out))
print(f'-- 회차 평균(100점): {", ".join(f"{a:.1f}" for a in avgs)}', file=sys.stderr)
