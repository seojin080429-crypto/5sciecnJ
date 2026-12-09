-- 021: 학생 번호와 학부모 번호가 같아도 저장되게 (011의 중복 방지 제약 제거).
-- 화면에서 경고를 띄우고, 선생님이 확인하면 같은 번호 그대로 저장해요.
alter table public.student_contacts drop constraint if exists student_contacts_distinct_phone;
