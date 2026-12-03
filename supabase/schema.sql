-- ============================================================
-- 교원임용 2차 면접 스터디 웹앱 · Supabase 스키마
-- Supabase Dashboard > SQL Editor 에서 전체 실행
-- ============================================================
-- 설계 원칙
-- 1) auth.users 와 user_id 로 소유자 연결
-- 2) 비밀번호는 DB에 저장하지 않음 (Supabase Auth 담당)
-- 3) RLS 로 본인 데이터만 SELECT/INSERT/UPDATE/DELETE
-- 4) 현재 앱의 localStorage JSON 구조를 테이블로 정규화
-- 5) user_app_data 는 기존 일괄 동기화 호환용 스냅샷 테이블
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 공통: updated_at 자동 갱신
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 1) 사용자 설정 (주간 목표, 타이머 설정)
--    앱: studyGoals, timer state
-- ------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  weekly_target integer not null default 5 check (weekly_target between 1 and 70),
  timer_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
before update on public.user_settings
for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
  on public.user_settings for select
  using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
  on public.user_settings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own"
  on public.user_settings for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 2) 연습 기록 (기록 관리 / 대시보드 / 캘린더)
--    앱: practiceRecords
-- ------------------------------------------------------------
create table if not exists public.practice_records (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  practice_date date not null,
  exam_type text not null check (exam_type in ('수업실연', '심층면접', '영어')),
  year_label text not null,
  problem_type text not null check (problem_type in ('기출문제', '예상문제', '자체 제작 문제')),
  title text not null,
  practice_completed boolean not null default false,
  presentation_completed boolean not null default false,
  memo text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_practice_records_user_date
  on public.practice_records (user_id, practice_date desc);

create index if not exists idx_practice_records_user_type
  on public.practice_records (user_id, exam_type);

create index if not exists idx_practice_records_user_year
  on public.practice_records (user_id, year_label);

drop trigger if exists trg_practice_records_updated_at on public.practice_records;
create trigger trg_practice_records_updated_at
before update on public.practice_records
for each row execute function public.set_updated_at();

alter table public.practice_records enable row level security;

drop policy if exists "practice_records_select_own" on public.practice_records;
create policy "practice_records_select_own"
  on public.practice_records for select
  using (auth.uid() = user_id);

drop policy if exists "practice_records_insert_own" on public.practice_records;
create policy "practice_records_insert_own"
  on public.practice_records for insert
  with check (auth.uid() = user_id);

drop policy if exists "practice_records_update_own" on public.practice_records;
create policy "practice_records_update_own"
  on public.practice_records for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "practice_records_delete_own" on public.practice_records;
create policy "practice_records_delete_own"
  on public.practice_records for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 3) 기출문제 은행
--    앱: questionBank
-- ------------------------------------------------------------
create table if not exists public.questions (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  year_label text not null,
  exam_type text not null check (exam_type in ('수업실연', '심층면접', '영어')),
  problem_type text not null check (problem_type in ('기출문제', '예상문제', '자체 제작 문제')),
  title text not null,
  prompt text not null,
  memo text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_questions_user_type
  on public.questions (user_id, exam_type);

create index if not exists idx_questions_user_year
  on public.questions (user_id, year_label);

drop trigger if exists trg_questions_updated_at on public.questions;
create trigger trg_questions_updated_at
before update on public.questions
for each row execute function public.set_updated_at();

alter table public.questions enable row level security;

-- 공유 기출문제 은행:
-- 누구나(비로그인 포함) 전체 문제 조회 가능
-- 등록/수정/삭제는 로그인 사용자 + 본인 행만 가능
drop policy if exists "questions_select_own" on public.questions;
drop policy if exists "questions_select_authenticated" on public.questions;
drop policy if exists "questions_select_public" on public.questions;
create policy "questions_select_public"
  on public.questions for select
  to anon, authenticated
  using (true);

drop policy if exists "questions_insert_own" on public.questions;
create policy "questions_insert_own"
  on public.questions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "questions_update_own" on public.questions;
create policy "questions_update_own"
  on public.questions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "questions_delete_own" on public.questions;
create policy "questions_delete_own"
  on public.questions for delete
  to authenticated
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 4) 답변 템플릿
--    앱: answerTemplates
-- ------------------------------------------------------------
create table if not exists public.answer_templates (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  category text not null,
  exam_type text not null check (exam_type in ('공통', '수업실연', '심층면접', '영어')),
  tags text not null default '',
  content text not null,
  memo text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_answer_templates_user_category
  on public.answer_templates (user_id, category);

create index if not exists idx_answer_templates_user_exam_type
  on public.answer_templates (user_id, exam_type);

drop trigger if exists trg_answer_templates_updated_at on public.answer_templates;
create trigger trg_answer_templates_updated_at
before update on public.answer_templates
for each row execute function public.set_updated_at();

alter table public.answer_templates enable row level security;

drop policy if exists "answer_templates_select_own" on public.answer_templates;
create policy "answer_templates_select_own"
  on public.answer_templates for select
  using (auth.uid() = user_id);

drop policy if exists "answer_templates_insert_own" on public.answer_templates;
create policy "answer_templates_insert_own"
  on public.answer_templates for insert
  with check (auth.uid() = user_id);

drop policy if exists "answer_templates_update_own" on public.answer_templates;
create policy "answer_templates_update_own"
  on public.answer_templates for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "answer_templates_delete_own" on public.answer_templates;
create policy "answer_templates_delete_own"
  on public.answer_templates for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 5) 음성 메모 (텍스트만 저장, 오디오 파일 미저장)
--    앱: voiceNotes
-- ------------------------------------------------------------
create table if not exists public.voice_notes (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  exam_type text not null check (exam_type in ('수업실연', '심층면접', '영어')),
  transcript text not null,
  duration_ms integer not null default 0 check (duration_ms >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_voice_notes_user_created
  on public.voice_notes (user_id, created_at desc);

drop trigger if exists trg_voice_notes_updated_at on public.voice_notes;
create trigger trg_voice_notes_updated_at
before update on public.voice_notes
for each row execute function public.set_updated_at();

alter table public.voice_notes enable row level security;

drop policy if exists "voice_notes_select_own" on public.voice_notes;
create policy "voice_notes_select_own"
  on public.voice_notes for select
  using (auth.uid() = user_id);

drop policy if exists "voice_notes_insert_own" on public.voice_notes;
create policy "voice_notes_insert_own"
  on public.voice_notes for insert
  with check (auth.uid() = user_id);

drop policy if exists "voice_notes_update_own" on public.voice_notes;
create policy "voice_notes_update_own"
  on public.voice_notes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "voice_notes_delete_own" on public.voice_notes;
create policy "voice_notes_delete_own"
  on public.voice_notes for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 6) 발표 순서 추첨 기록
--    앱: randomOrderHistory
-- ------------------------------------------------------------
create table if not exists public.random_order_draws (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  names jsonb not null default '[]'::jsonb,
  draw_order jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_random_order_draws_user_created
  on public.random_order_draws (user_id, created_at desc);

alter table public.random_order_draws enable row level security;

drop policy if exists "random_order_draws_select_own" on public.random_order_draws;
create policy "random_order_draws_select_own"
  on public.random_order_draws for select
  using (auth.uid() = user_id);

drop policy if exists "random_order_draws_insert_own" on public.random_order_draws;
create policy "random_order_draws_insert_own"
  on public.random_order_draws for insert
  with check (auth.uid() = user_id);

drop policy if exists "random_order_draws_update_own" on public.random_order_draws;
create policy "random_order_draws_update_own"
  on public.random_order_draws for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "random_order_draws_delete_own" on public.random_order_draws;
create policy "random_order_draws_delete_own"
  on public.random_order_draws for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 7) 호환용 전체 스냅샷 (현재 앱의 일괄 업로드/불러오기)
--    앱: state.app + state.timer JSON
-- ------------------------------------------------------------
create table if not exists public.user_app_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  app_data jsonb not null default '{}'::jsonb,
  timer_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_app_data_updated_at on public.user_app_data;
create trigger trg_user_app_data_updated_at
before update on public.user_app_data
for each row execute function public.set_updated_at();

alter table public.user_app_data enable row level security;

drop policy if exists "user_app_data_select_own" on public.user_app_data;
create policy "user_app_data_select_own"
  on public.user_app_data for select
  using (auth.uid() = user_id);

drop policy if exists "user_app_data_insert_own" on public.user_app_data;
create policy "user_app_data_insert_own"
  on public.user_app_data for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_app_data_update_own" on public.user_app_data;
create policy "user_app_data_update_own"
  on public.user_app_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_app_data_delete_own" on public.user_app_data;
create policy "user_app_data_delete_own"
  on public.user_app_data for delete
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 신규 가입 시 기본 설정 행 자동 생성 (선택)
-- ------------------------------------------------------------
create or replace function public.handle_new_user_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_settings (user_id, weekly_target, timer_data)
  values (new.id, 5, '{}'::jsonb)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_settings on auth.users;
create trigger on_auth_user_created_settings
after insert on auth.users
for each row execute function public.handle_new_user_settings();

-- ------------------------------------------------------------
-- API 역할(authenticated) 테이블 권한
-- ------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table public.user_settings to authenticated;
grant select, insert, update, delete on table public.practice_records to authenticated;
grant select on table public.questions to anon, authenticated;
grant insert, update, delete on table public.questions to authenticated;
grant select, insert, update, delete on table public.answer_templates to authenticated;
grant select, insert, update, delete on table public.voice_notes to authenticated;
grant select, insert, update, delete on table public.random_order_draws to authenticated;
grant select, insert, update, delete on table public.user_app_data to authenticated;
