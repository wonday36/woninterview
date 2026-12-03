-- 기존 프로젝트에 공유 기출문제 은행 정책을 적용할 때 실행하세요.
-- Supabase SQL Editor에서 이 파일 내용을 실행하면 됩니다.
-- (비로그인 포함 누구나 조회 가능)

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
