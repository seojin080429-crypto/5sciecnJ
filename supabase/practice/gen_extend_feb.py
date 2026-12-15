#!/usr/bin/env python3
"""연습 반(practice-bc-ts) 기록을 9~16주차(2026-12-19 ~ 2027-02-06)로 늘리는 068 마이그레이션 SQL 생성.
1~8주차(055)는 건드리지 않고 덧붙이기만 해요. 학생 능력치는 055와 같은 seed로 똑같이 다시 만들어요(결정적)."""
import json, math, random, datetime as dt, sys

R0 = random.Random(20261212)  # gen_bucheon_ts.py 와 같은 seed → 학생 16명 능력치가 같아요
CID = 'practice-bc-ts'
def uid(kind, n):
    return f'5eed{kind:04x}-0000-4000-8000-{n:012x}'
def q(s):
    return 'null' if s is None else "'" + str(s).replace("'", "''") + "'"
def j(v):
    return q(json.dumps(v, ensure_ascii=False)) + '::jsonb'

NAMES = ['강도윤', '김서연', '김하준', '박지호', '박서윤', '이준우', '이하은', '정민재',
         '최지우', '최예준', '한소율', '윤시우', '장유나', '임건우', '오채원', '신태윤']
studs = []
for i, nm in enumerate(NAMES):
    studs.append(dict(id=uid(1, i + 1), ability=R0.gauss(0.55, 1.0), diligence=R0.uniform(0.55, 0.98), punct=R0.uniform(0.8, 0.99)))

R = random.Random(20261215)
START = dt.date(2026, 10, 24)
FIRST, LAST = 9, 16  # 9주차 2026-12-19 ~ 16주차 2027-02-06 (2월 첫 주)
WEEKS = list(range(FIRST - 1, LAST))  # 0부터 센 주 번호
days = {w: START + dt.timedelta(days=7 * w) for w in WEEKS}

U = ['자연 세계의 이해', '우주 초기 원소의 형성', '별의 진화와 다양한 원소의 형성', '자연의 규칙성',
     '화학 결합과 물질의 성질', '지각과 생명체를 구성하는 물질의 규칙성', '물질의 전기적 성질',
     '지구시스템과 상호작용', '지권의 변화와 판의 운동', '중력이 작용하는 물체의 운동', '운동량과 충격량',
     '생명 시스템의 기본 단위와 물질대사', '유전 정보와 세포 내 정보의 흐름']
# 주차별: (시험 이름, 이번 주 단원 2개 또는 누적 범위, 수업 내용)
PLAN = {
    8:  ('누적 테스트 (Ⅰ·Ⅱ)', U[0:7], 'Ⅰ·Ⅱ단원 누적 테스트와 오답 풀이'),
    9:  ('복습 테스트', [U[8], U[9]], None),
    10: ('복습 테스트', [U[9], U[10]], None),
    11: ('복습 테스트', [U[10], U[11]], None),
    12: ('복습 테스트', [U[11], U[12]], None),
    13: ('누적 테스트 (Ⅲ)', U[7:13], 'Ⅲ단원 누적 테스트와 오답 풀이'),
    14: ('총정리 테스트 1', U, '전 범위 총정리 1 (Ⅰ~Ⅱ 중심)'),
    15: ('총정리 테스트 2', U, '전 범위 총정리 2 (Ⅲ 중심)'),
}
HW = {8: '누적 오답 노트 정리', 9: '워크북 p.102~113', 10: '워크북 p.114~125', 11: '워크북 p.126~137',
      12: '워크북 p.138~151', 13: 'Ⅲ단원 오답 노트 정리', 14: '총정리 문제집 1회', 15: '총정리 문제집 2회'}
NEXT = {8: '다음 주 복습 테스트: 판의 운동·중력', 9: '다음 주 복습 테스트: 중력·운동량', 10: '다음 주 복습 테스트: 운동량·생명 시스템',
        11: '다음 주 복습 테스트: 생명 시스템·유전 정보', 12: '다음 주: Ⅲ단원 누적 테스트', 13: '다음 주: 전 범위 총정리 1',
        14: '다음 주: 전 범위 총정리 2', 15: '다음 주: 새 학기 반 편성 안내'}
NOTICE = {9: '12/26(토)도 정상 수업해요.', 10: '1/2(토) 신정 연휴에도 정상 수업해요.', 15: '다음 주부터 새 학기 시간표로 바뀌어요.'}

out = ['-- 068 연습 반 기록을 2월 첫 주까지 늘리기 (정서진 2026-12-15: "테스트 반 기록을 2월 첫주까지 채워줘")',
       '-- 연습 전용 반 "통합과학(연습)"(practice-bc-ts)에 9~16주차(2026-12-19 ~ 2027-02-06 토)를 덧붙여요. 1~8주차(055)는 그대로예요.',
       '-- 복습·누적·총정리 테스트 8회, 출결, 숙제, 수업 기록, 목표·피드백, 수요일 클리닉 7회(12/23 ~ 2/3), 1·2월 월말 평가.',
       '-- 모든 가상 id 는 5eed 로 시작 → select public.clear_practice_data(); 로 한 번에 지워져요. 생성기: supabase/practice/gen_extend_feb.py',
       '',
       "do $$ begin if not exists (select 1 from public.classes where id = 'practice-bc-ts') then raise notice '연습 반이 없어 068 건너뜀'; end if; end $$;",
       '']
G = f"exists (select 1 from public.classes where id = '{CID}')"  # 연습 반을 지웠으면 아무것도 안 넣어요

tests, rounds = {}, {}
for w in WEEKS:
    name, pool, _ = PLAN[w]
    key = [str(R.randint(1, 5)) for _ in range(20)]
    if w % 3 == 1: key[R.randrange(20)] = '2|4'
    if len(pool) == 2:
        prev = U[:U.index(pool[0])]
        units = []
        for i in range(20):
            u = (pool[0] if i < 7 else pool[1]) if i < 14 else R.choice(prev)
            units.append([u, pool[1]] if (i == 6 and u != pool[1]) else u)
    else:
        units = [pool[i * len(pool) // 20] for i in range(20)]  # 범위 단원을 순서대로 고루
    diff = [R.gauss(0.15 if len(pool) > 2 else 0, 0.9) + (0.5 if i >= 15 else 0) for i in range(20)]
    tests[w] = dict(id=uid(2, w + 1), title=f'[연습] 통합과학1 {name} {w + 1}주차', key=key, units=units, diff=diff)
    rounds[w] = dict(id=uid(3, w + 1), test=uid(2, w + 1), day=days[w])

out.append('insert into public.tests (id, title, subject, choices, answers, points, units, created_at)')
out.append('select * from (values\n' + ',\n'.join(f"({q(t['id'])}::uuid, {q(t['title'])}, '통합과학1', 5, {j(t['key'])}, null::jsonb, {j(t['units'])}, '2026-12-15 00:00+09'::timestamptz)" for t in tests.values()) + f'\n) v where {G}\non conflict (id) do nothing;')
out.append('insert into public.rounds (id, class_id, test_id, round_no, held_on, created_at)')
out.append('select v.id, ' + f"'{CID}'" + ', v.test_id, (select coalesce(max(round_no), 0) from public.rounds where class_id = ' + f"'{CID}'" + ') + v.n, v.held_on, v.created_at from (values\n' + ',\n'.join(f"({q(r['id'])}::uuid, {q(r['test'])}::uuid, {i + 1}, '{r['day']}'::date, '2026-12-15 00:00+09'::timestamptz)" for i, r in enumerate(rounds.values())) + f'\n) v(id, test_id, n, held_on, created_at) where {G}\non conflict (id) do nothing;')

# 출결 (방학이라 조금 더 빠짐)
att = {}
MEMO = {'absent': '연락 없이 결석 (연습)', 'late': '10분 지각', 'excused': '가족 여행으로 결석', 'early': '병원 진료로 조퇴'}
for w in WEEKS:
    for s in studs:
        st = 'present'
        if R.random() > s['punct'] - (0.04 if w in (9, 10) else 0): st = R.choice(['absent', 'late', 'late', 'excused', 'early'])
        att[(s['id'], w)] = st
out.append('insert into public.attendance (class_id, student_id, day, status, memo, week)')
out.append('select * from (values\n' + ',\n'.join(f"('{CID}', {q(sid)}::uuid, '{days[w]}'::date, '{st}', {q(MEMO.get(st))}, {w + 1})" for (sid, w), st in att.items()) + f'\n) v where {G}\non conflict do nothing;')

res, avgs = [], {}
for w in WEEKS:
    t, r, tot = tests[w], rounds[w], []
    for s in studs:
        if att[(s['id'], w)] in ('absent', 'excused'):
            res.append(f"({q(r['id'])}::uuid, {q(s['id'])}::uuid, '[]'::jsonb, null::int, null::numeric, true)"); continue
        growth = 0.06 * w * (s['diligence'] - 0.6) * 3
        ans, c = [], 0
        for i, k in enumerate(t['key']):
            p = 1 / (1 + math.exp(-(s['ability'] + growth - t['diff'][i] + 0.6)))
            keys = k.split('|')
            if R.random() < p: a = keys[0]
            else:
                a = R.choice([str(o) for o in range(1, 6) if str(o) not in keys])
                if R.random() < 0.03: a = ''
            ans.append(a)
            if a and a in keys: c += 1
        tot.append(c * 5.0)
        res.append(f"({q(r['id'])}::uuid, {q(s['id'])}::uuid, {j(ans)}, {c}, {c * 5.0}, false)")
    avgs[w] = sum(tot) / len(tot)
out.append('insert into public.results (round_id, student_id, answers, correct, score, absent)')
out.append('select * from (values\n' + ',\n'.join(res) + f'\n) v where {G}\non conflict do nothing;')

hw = []
for w in WEEKS:
    for s in studs:
        if att[(s['id'], w)] in ('absent', 'excused'): continue
        x = R.random()
        st = 'good' if x < s['diligence'] else ('poor' if x < s['diligence'] + (1 - s['diligence']) * 0.6 else 'missing')
        hw.append(f"('{CID}', {q(s['id'])}::uuid, '{days[w]}'::date, {q(HW[w])}, {'false' if st == 'missing' else 'true'}, '{st}')")
out.append('insert into public.homework_records (class_id, student_id, day, title, completed, status)')
out.append('select * from (values\n' + ',\n'.join(hw) + f'\n) v where {G}\non conflict do nothing;')

ll = []
for w in WEEKS:
    lvl = 'easy' if avgs[w] >= 80 else 'normal' if avgs[w] >= 60 else 'hard'
    learned = PLAN[w][2] or ', '.join(PLAN[w][1])
    nxt = NEXT[w] + (' · 숙제 ' + HW[w + 1] if w + 1 in HW else '')
    ll.append(f"('{CID}', '{days[w]}'::date, {w + 1}, {q(learned)}, '{lvl}', {q(nxt)}, {q(NOTICE.get(w))})")
out.append('with ins as (insert into public.lesson_logs (class_id, day, week, learned, test_level, next_task, notice)')
out.append('select * from (values\n' + ',\n'.join(ll) + f'\n) v where {G}\non conflict (class_id, day) do nothing returning class_id, day)\ninsert into ops.practice_lessons select class_id, day from ins on conflict do nothing;')

FB = ['개념 이해가 빨라요. 서술형 근거 쓰기를 연습해요.', '계산 실수가 줄었어요.', '그래프 해석 문항에서 자주 틀려요.',
      '숙제를 꼼꼼히 해 왔어요.', '오답 정리를 더 자세히 해 보세요.', '수업 집중도가 좋아요.', '용어 정의를 정확히 외워야 해요.',
      '운동량 계산 문제를 더 연습해요.', '누적 테스트에서 앞 단원을 많이 잊었어요. 복습 주기를 짧게 해요.']
GOALS = ['오답 노트 10문항 정리', '워크북 개념 정리 다시 보기', '복습 테스트 80점 넘기기', '클리닉 1회 참석',
         '방학 동안 총정리 문제집 끝내기', '누적 테스트 오답 다시 풀기']
nt = []
for w in range(FIRST - 1, LAST, 2):
    for s in R.sample(studs, 8):
        gs = 'pending' if w == LAST - 2 else R.choice(['done', 'done', 'partial', 'pending'])
        nt.append(f"('{CID}', {q(s['id'])}::uuid, '{days[w]}'::date, {q(R.choice(FB))}, {q(R.choice(GOALS))}, '{gs}')")
out.append('insert into public.student_learning_notes (class_id, student_id, day, feedback, goal, goal_status)')
out.append('select * from (values\n' + ',\n'.join(nt) + f'\n) v where {G}\non conflict do nothing;')

# 클리닉: 9~15주차 다음 수요일 (12/23 ~ 2/3)
CW = WEEKS[:-1]
cs = [f"({q(uid(4, w + 1))}::uuid, '{CID}', '{days[w] + dt.timedelta(days=4)}'::date, '18:30'::time, '21:00'::time, '[연습] 통합과학 클리닉', '부천 2관 자습실', 8, '오준석', '연습용 가상 클리닉이에요.')" for w in CW]
out.append('insert into public.clinic_sessions (id, class_id, day, start_time, end_time, title, place, capacity, staff_name, memo)')
out.append('select * from (values\n' + ',\n'.join(cs) + f'\n) v where {G}\non conflict (id) do nothing;')
weak = sorted(studs, key=lambda s: s['ability'])
bk = []
for w in CW:
    for s in R.sample(weak[:9], R.randint(3, 6)):
        st = R.choice(['attended', 'attended', 'attended', 'absent', 'canceled']) if w < CW[-1] else 'booked'
        bk.append(f"({q(uid(4, w + 1))}::uuid, {q(s['id'])}::uuid, '{st}', {q('오답 풀이' if st == 'attended' else None)})")
out.append('insert into public.clinic_bookings (session_id, student_id, status, note)')
out.append('select v.* from (values\n' + ',\n'.join(bk) + '\n) v(session_id, student_id, status, note) join public.clinic_sessions c on c.id = v.session_id\non conflict do nothing;')

CM = ['꾸준히 성실하게 참여하고 있어요. 다음 달에는 서술형 대비를 함께 해요.',
      '점수가 조금씩 오르고 있어요. 오답 정리를 꾸준히 하면 더 좋아질 거예요.',
      '개념 이해는 좋은데 실수가 잦아요. 문제를 끝까지 읽는 습관을 들여요.',
      '숙제 이행이 아쉬워요. 집에서 복습 시간을 조금 더 확보해 주세요.',
      '방학 동안 누적 복습을 잘 따라왔어요. 새 학기에도 이 흐름을 이어가요.']
mr = []
for mi, m in [(3, '2027-01-01'), (4, '2027-02-01')]:
    for i, s in enumerate(studs):
        mr.append(f"({q(uid(5, mi * 100 + i + 1))}::uuid, '{CID}', {q(s['id'])}::uuid, '{m}'::date, {q(R.choice(CM) if R.random() < 0.6 else None)})")
out.append('insert into public.monthly_reports (id, class_id, student_id, month, comment)')
out.append('select * from (values\n' + ',\n'.join(mr) + f'\n) v where {G}\non conflict do nothing;')

print('\n'.join(out))
print('-- 회차 평균(100점): ' + ', '.join(f'{w + 1}주차 {a:.1f}' for w, a in avgs.items()), file=sys.stderr)
