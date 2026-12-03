-- 응원/피드백 게시판
-- Supabase SQL Editor에서 실행하세요.
-- 누구나 읽기·쓰기 가능 (수정/삭제는 불가)

create table if not exists public.support_feedback (
  id text primary key,
  author_name text not null default '익명',
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_support_feedback_created_at
  on public.support_feedback (created_at desc);

alter table public.support_feedback enable row level security;

grant select, insert on table public.support_feedback to anon, authenticated;

drop policy if exists "support_feedback_select_public" on public.support_feedback;
create policy "support_feedback_select_public"
  on public.support_feedback for select
  to anon, authenticated
  using (true);

drop policy if exists "support_feedback_insert_public" on public.support_feedback;
create policy "support_feedback_insert_public"
  on public.support_feedback for insert
  to anon, authenticated
  with check (
    char_length(trim(message)) between 1 and 500
    and char_length(trim(author_name)) between 1 and 40
  );
