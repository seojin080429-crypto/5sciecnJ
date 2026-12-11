# 연습용 가상 데이터 (DB 051)
러셀 부천 통합과학(bc-ts)에 운영실 기능을 써 보기 위한 가상 데이터예요. `gen_bucheon_ts.py`가 `supabase/migrations/051_practice_data_bucheon_ts.sql`을 만들어요(같은 결과가 나오도록 seed 고정).

- 가상 학생 16명: 이름 끝 `(연습)`, 학년 중3, 연락처 없음 → 문자·알림톡 대상에서 빠져요.
- 1~8주차(2027-01-02 ~ 02-20, 반 개강일 기준 토요일): 복습 테스트 8회(20문항, 문항별 답·단원), 출결, 숙제, 수업 기록(이미 쓴 1·2주차는 그대로), 학생별 목표·피드백, 수요일 클리닉 8회, 1·2월 월말 평가, 중3 2학기 기말 내신.
- 모든 가상 기록 id는 `5eed`로 시작해요. 노션 동기화는 이 기록을 빼고 보내요(`railway/api/notion-records.mjs` dropPractice).

## 한 번에 지우기
다음 번호 마이그레이션 파일에 아래 한 줄을 넣어 push하면 Railway api가 배포 때 지워요(관리자 계정으로 RPC 호출도 가능).
```sql
select public.clear_practice_data();
```
