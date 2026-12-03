-- 문제 은행: 비로그인(anon) 포함 누구나 조회 가능
-- 등록/수정/삭제는 로그인 사용자 + 본인 행만 가능
-- Supabase SQL Editor에서 이 파일 내용을 실행하세요.

alter table public.questions enable row level security;

grant select on table public.questions to anon, authenticated;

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
