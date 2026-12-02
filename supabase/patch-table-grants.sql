-- 로그인 사용자(authenticated)가 앱 테이블을 읽고/쓸 수 있도록 권한 부여
-- Supabase SQL Editor에서 실행하세요.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table public.user_settings to authenticated;
grant select, insert, update, delete on table public.practice_records to authenticated;
grant select, insert, update, delete on table public.questions to authenticated;
grant select, insert, update, delete on table public.answer_templates to authenticated;
grant select, insert, update, delete on table public.voice_notes to authenticated;
grant select, insert, update, delete on table public.random_order_draws to authenticated;
grant select, insert, update, delete on table public.user_app_data to authenticated;
