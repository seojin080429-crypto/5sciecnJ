-- 066 상담일지 + 학생 인적사항 (정서진 2026-12-14: "운영실에 학생 상담일지 기능을 추가할거야,
--     애들 인적사항에는 메가스터디 아이디등을 추가할거고, 기타 사항들 정리해줘")
-- 1) student_consultations에 상담일지 칸 추가: 상담 대상(학생/학부모/함께)·방법(대면/전화/문자/온라인)·주제,
--    상담한 사람(자동), 후속 조치·후속 날짜·완료 여부, 고친 시각. 예전 기록은 칸이 비어 있는 채로 그대로 보여요.
-- 2) student_info: 학생 인적사항(메가스터디 아이디, 다른 인강 아이디, 생년월일, 성별, 계열·선택과목, 목표,
--    다른 학원·과외, 형제·자매, 등록 경로, 두 번째 보호자, 건강·주의사항, 관리자 메모).
--    아이디·건강 정보가 들어가서 연락처처럼 관리자만 보고 써요(조교에게 안 보여요).

-- ============ 1. 상담일지 ============
alter table public.student_consultations add column if not exists target text;
alter table public.student_consultations add column if not exists method text;
alter table public.student_consultations add column if not exists topic text;
alter table public.student_consultations add column if not exists counselor text not null default '';
alter table public.student_consultations add column if not exists follow_up text not null default '';
alter table public.student_consultations add column if not exists follow_on date;
alter table public.student_consultations add column if not exists follow_done boolean not null default false;
alter table public.student_consultations add column if not exists updated_at timestamptz not null default now();
do $$ begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.student_consultations'::regclass and conname = 'consult_target_check') then
    alter table public.student_consultations add constraint consult_target_check check (target is null or target in ('student', 'parent', 'both'));
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.student_consultations'::regclass and conname = 'consult_method_check') then
    alter table public.student_consultations add constraint consult_method_check check (method is null or method in ('meet', 'phone', 'message', 'online'));
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.student_consultations'::regclass and conname = 'consult_len_check') then
    alter table public.student_consultations add constraint consult_len_check check (length(coalesce(topic, '')) <= 40 and length(counselor) <= 40 and length(follow_up) <= 2000);
  end if;
end $$;
create index if not exists consultations_day on public.student_consultations (day desc);
create index if not exists consultations_follow on public.student_consultations (follow_on) where follow_on is not null and not follow_done;

-- 상담한 사람 이름을 비워 두면 로그인한 사람 이름으로 채워요(058의 student_event_by 재사용). 고칠 때 updated_at 갱신.
create or replace function public.student_consultations_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and coalesce(new.counselor, '') = '' then new.counselor := public.student_event_by(); end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;
drop trigger if exists student_consultations_fill on public.student_consultations;
create trigger student_consultations_fill before insert or update on public.student_consultations for each row execute function public.student_consultations_fill();

-- ============ 2. 학생 인적사항 (관리자 전용) ============
create table if not exists public.student_info (
  student_id      uuid primary key references public.students(id) on delete cascade,
  megastudy_id    text,
  other_ids       text,      -- 다른 인강·사이트 아이디 (예: 대성마이맥 abc123, EBSi xyz)
  birthday        date,
  gender          text check (gender is null or gender in ('남', '여')),
  track           text,      -- 계열 (예: 이과, 문과, 통합, 예체능)
  electives       text,      -- 선택과목·희망 과목
  goal            text,      -- 목표 대학·학과·진로
  other_academy   text,      -- 다니는 다른 학원·과외
  siblings        text,      -- 형제·자매 (재원 여부 등)
  referral        text,      -- 등록 경로 (소개자·검색 등)
  parent2_name    text,
  parent2_relation text,
  parent2_phone   text check (parent2_phone is null or parent2_phone ~ '^01[0-9]{8,9}$'),
  health          text,      -- 건강·주의사항 (관리자만)
  note            text,      -- 관리자 메모
  updated_at      timestamptz not null default now(),
  updated_by      uuid default auth.uid() references public.profiles(id) on delete set null,
  constraint student_info_len check (
    length(coalesce(megastudy_id, '')) <= 60 and length(coalesce(other_ids, '')) <= 300 and length(coalesce(track, '')) <= 30
    and length(coalesce(electives, '')) <= 200 and length(coalesce(goal, '')) <= 200 and length(coalesce(other_academy, '')) <= 200
    and length(coalesce(siblings, '')) <= 200 and length(coalesce(referral, '')) <= 200 and length(coalesce(parent2_name, '')) <= 30
    and length(coalesce(parent2_relation, '')) <= 10 and length(coalesce(health, '')) <= 1000 and length(coalesce(note, '')) <= 2000)
);
alter table public.student_info enable row level security;
drop policy if exists student_info_admin on public.student_info;
create policy student_info_admin on public.student_info for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.student_info from public, anon;
grant select, insert, update, delete on public.student_info to authenticated;
grant all on public.student_info to service_role;

create or replace function public.student_info_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists student_info_touch on public.student_info;
create trigger student_info_touch before update on public.student_info for each row execute function public.student_info_touch();
