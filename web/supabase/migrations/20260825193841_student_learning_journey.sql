-- Jornada de aprendizagem do estudante.
--
-- Amplia as metas com um plano semanal e registra as outras fases da
-- autorregulacao: executar (sessoes), experimentar (desafios), refletir
-- (revisoes semanais) e lembrar (notificacoes internas).

alter table public.study_goals
  add column if not exists dias_semana smallint[] not null default '{}',
  add column if not exists horario time,
  add column if not exists duracao_minutos smallint,
  add column if not exists local_estudo text,
  add column if not exists plano_obstaculo text,
  add column if not exists lembrete_ativo boolean not null default false;

alter table public.study_goals
  drop constraint if exists study_goals_dias_semana_check,
  add constraint study_goals_dias_semana_check
    check (dias_semana <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  drop constraint if exists study_goals_duracao_minutos_check,
  add constraint study_goals_duracao_minutos_check
    check (duracao_minutos is null or duracao_minutos between 5 and 480);

-- Cada sessao nasce em andamento e termina com uma reflexao curta. O texto
-- de recuperacao registra o que o aluno conseguiu lembrar sem consultar o
-- material, nao uma resposta avaliada pelo professor.
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  goal_id uuid references public.study_goals (id) on delete set null,
  course_id uuid references public.courses (id) on delete set null,
  conteudo text not null,
  duracao_planejada_minutos smallint not null
    check (duracao_planejada_minutos between 5 and 480),
  motivacao_antes smallint check (motivacao_antes between 1 and 5),
  dificuldade_antes smallint check (dificuldade_antes between 1 and 5),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  duracao_real_minutos smallint check (duracao_real_minutos between 1 and 720),
  recuperacao_texto text,
  aprendeu text,
  duvida_restante text,
  proximo_passo text,
  status text not null default 'em_andamento'
    check (status in ('em_andamento', 'concluida', 'cancelada'))
);

create index if not exists idx_study_sessions_student_started
  on public.study_sessions (student_id, started_at desc);
create index if not exists idx_study_sessions_goal
  on public.study_sessions (goal_id);
create index if not exists idx_study_sessions_course
  on public.study_sessions (course_id);

-- Desafios sao microexperimentos de sete dias, escolhidos a partir do
-- construto prioritario ou de uma recomendacao recebida.
create table if not exists public.student_challenges (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  recommendation_id uuid references public.recommendations (id) on delete set null,
  constructo text not null,
  titulo text not null,
  instrucoes text not null,
  prazo date,
  status text not null default 'ativa'
    check (status in ('ativa', 'concluida', 'ignorada')),
  reflexao text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_student_challenges_student_status
  on public.student_challenges (student_id, status, created_at desc);
create index if not exists idx_student_challenges_course
  on public.student_challenges (course_id);
create index if not exists idx_student_challenges_recommendation
  on public.student_challenges (recommendation_id);

-- Uma revisao por estudante, turma e semana. inputs_snapshot guarda somente
-- contagens agregadas usadas na geracao, permitindo auditar a resposta sem
-- duplicar textos pessoais das sessoes.
create table if not exists public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  week_start date not null,
  resumo_ia text not null,
  inputs_snapshot jsonb not null default '{}'::jsonb,
  funcionou text,
  obstaculo text,
  proximo_ajuste text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, course_id, week_start)
);

create index if not exists idx_weekly_reviews_student_week
  on public.weekly_reviews (student_id, week_start desc);
create index if not exists idx_weekly_reviews_course
  on public.weekly_reviews (course_id);

-- Caixa de lembretes interna. O cron grava; o estudante apenas le e marca
-- como visto. dedupe_key torna a rotina diaria idempotente.
create table if not exists public.student_notifications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('agenda', 'prazo', 'revisao', 'sistema')),
  titulo text not null,
  corpo text not null,
  href text not null default '/aluno',
  scheduled_for timestamptz not null default now(),
  read_at timestamptz,
  dedupe_key text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_student_notifications_unread
  on public.student_notifications (student_id, scheduled_for desc)
  where read_at is null;

alter table public.study_sessions enable row level security;
alter table public.student_challenges enable row level security;
alter table public.weekly_reviews enable row level security;
alter table public.student_notifications enable row level security;

create policy "study_sessions_select_own" on public.study_sessions
  for select to authenticated
  using (student_id = (select auth.uid()));
create policy "study_sessions_insert_own" on public.study_sessions
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and (course_id is null or public.is_enrolled(course_id))
    and (goal_id is null or exists (
      select 1 from public.study_goals g
      where g.id = goal_id and g.student_id = (select auth.uid())
    ))
  );
create policy "study_sessions_update_own" on public.study_sessions
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (
    student_id = (select auth.uid())
    and (course_id is null or public.is_enrolled(course_id))
    and (goal_id is null or exists (
      select 1 from public.study_goals g
      where g.id = goal_id and g.student_id = (select auth.uid())
    ))
  );

create policy "student_challenges_select_own" on public.student_challenges
  for select to authenticated
  using (student_id = (select auth.uid()));
create policy "student_challenges_insert_own" on public.student_challenges
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and (course_id is null or public.is_enrolled(course_id))
  );
create policy "student_challenges_update_own" on public.student_challenges
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (
    student_id = (select auth.uid())
    and (course_id is null or public.is_enrolled(course_id))
  );

create policy "weekly_reviews_select_own" on public.weekly_reviews
  for select to authenticated
  using (student_id = (select auth.uid()));
create policy "weekly_reviews_insert_own" on public.weekly_reviews
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_enrolled(course_id)
  );
create policy "weekly_reviews_update_own" on public.weekly_reviews
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (
    student_id = (select auth.uid())
    and public.is_enrolled(course_id)
  );

create policy "student_notifications_select_own" on public.student_notifications
  for select to authenticated
  using (student_id = (select auth.uid()));
create policy "student_notifications_update_own" on public.student_notifications
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

-- Corrige a policy antiga das metas: UPDATE precisa de USING e WITH CHECK
-- para impedir que a linha troque de dono durante a alteracao.
drop policy if exists "study_goals_update" on public.study_goals;
create policy "study_goals_update" on public.study_goals
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

-- Grants explicitos: desde 2026 tabelas novas podem nao ser expostas ao Data
-- API automaticamente. RLS continua sendo a fronteira por linha.
grant select, insert, update on table public.study_sessions to authenticated;
grant select, insert, update on table public.student_challenges to authenticated;
grant select, insert, update on table public.weekly_reviews to authenticated;
grant select on table public.student_notifications to authenticated;
grant update (read_at) on table public.student_notifications to authenticated;

grant select, insert, update, delete on table public.study_sessions to service_role;
grant select, insert, update, delete on table public.student_challenges to service_role;
grant select, insert, update, delete on table public.weekly_reviews to service_role;
grant select, insert, update, delete on table public.student_notifications to service_role;
