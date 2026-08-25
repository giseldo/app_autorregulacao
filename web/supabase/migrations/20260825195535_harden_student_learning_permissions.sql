-- Projetos Supabase criados antes da mudanca de defaults do Data API podem
-- conceder ALL automaticamente a tabelas novas. Revogamos primeiro e
-- devolvemos apenas as operacoes usadas pelo app; a RLS segue filtrando linhas.
revoke all on table public.study_sessions from anon, authenticated, service_role;
revoke all on table public.student_challenges from anon, authenticated, service_role;
revoke all on table public.weekly_reviews from anon, authenticated, service_role;
revoke all on table public.student_notifications from anon, authenticated, service_role;

grant select, insert, update on table public.study_sessions to authenticated;
grant select, insert, update on table public.student_challenges to authenticated;
grant select, insert, update on table public.weekly_reviews to authenticated;
grant select on table public.student_notifications to authenticated;
grant update (read_at) on table public.student_notifications to authenticated;

grant select, insert, update, delete on table public.study_sessions to service_role;
grant select, insert, update, delete on table public.student_challenges to service_role;
grant select, insert, update, delete on table public.weekly_reviews to service_role;
grant select, insert, update, delete on table public.student_notifications to service_role;
