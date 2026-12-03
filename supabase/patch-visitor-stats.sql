-- 사이트 방문자 수
-- Supabase SQL Editor에서 실행하세요.
-- 누구나 조회·갱신 가능 (카운터 전용)

create table if not exists public.site_visitor_stats (
  id text primary key default 'main',
  total_count bigint not null default 0 check (total_count >= 0),
  today_count bigint not null default 0 check (today_count >= 0),
  today_date date not null default ((timezone('Asia/Seoul', now()))::date),
  updated_at timestamptz not null default timezone('utc', now())
);

insert into public.site_visitor_stats (id, total_count, today_count, today_date)
values ('main', 0, 0, (timezone('Asia/Seoul', now()))::date)
on conflict (id) do nothing;

alter table public.site_visitor_stats enable row level security;

grant select, insert, update on table public.site_visitor_stats to anon, authenticated;

drop policy if exists "site_visitor_stats_select_public" on public.site_visitor_stats;
create policy "site_visitor_stats_select_public"
  on public.site_visitor_stats for select
  to anon, authenticated
  using (true);

drop policy if exists "site_visitor_stats_insert_public" on public.site_visitor_stats;
create policy "site_visitor_stats_insert_public"
  on public.site_visitor_stats for insert
  to anon, authenticated
  with check (id = 'main');

drop policy if exists "site_visitor_stats_update_public" on public.site_visitor_stats;
create policy "site_visitor_stats_update_public"
  on public.site_visitor_stats for update
  to anon, authenticated
  using (id = 'main')
  with check (id = 'main');
