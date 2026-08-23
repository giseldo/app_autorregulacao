-- Metas de estudo e check-ins do aluno.
--
-- Fecha o ciclo da autorregulação (planejar → executar → refletir), que até
-- aqui parava no "receber recomendação": o app media se o construto mudou, mas
-- não se o aluno chegou a fazer alguma coisa. A meta transforma a recomendação
-- em ação combinada, e os check-ins geram o dado de ADERÊNCIA que faltava para
-- interpretar o pré × pós.
create table if not exists public.study_goals (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  -- Origem da meta, quando nasce de uma recomendação recebida.
  recommendation_id uuid references public.recommendations (id) on delete set null,
  -- Construto que a meta pretende melhorar (livre: o aluno pode criar sozinho).
  constructo text,
  titulo text not null,
  detalhe text,
  prazo date,
  status text not null default 'ativa' check (status in ('ativa', 'concluida', 'abandonada')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists idx_study_goals_student on public.study_goals (student_id);
create index if not exists idx_study_goals_course on public.study_goals (course_id);

-- Um registro por vez que o aluno volta e diz se cumpriu o combinado.
create table if not exists public.goal_checkins (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.study_goals (id) on delete cascade,
  cumpriu boolean not null,
  comentario text,
  created_at timestamptz not null default now()
);

create index if not exists idx_goal_checkins_goal on public.goal_checkins (goal_id);

alter table public.study_goals enable row level security;
alter table public.goal_checkins enable row level security;

-- O aluno é dono das próprias metas; o professor da turma dele acompanha
-- (mesmo critério de is_teacher_of_student usado nas aplicações), mas não
-- escreve: a meta é do aluno.
create policy "study_goals_select" on public.study_goals
  for select using (student_id = auth.uid() or public.is_teacher_of_student(student_id));
create policy "study_goals_insert" on public.study_goals
  for insert with check (student_id = auth.uid());
create policy "study_goals_update" on public.study_goals
  for update using (student_id = auth.uid());
create policy "study_goals_delete" on public.study_goals
  for delete using (student_id = auth.uid());

create policy "goal_checkins_select" on public.goal_checkins
  for select using (
    exists (
      select 1 from public.study_goals g
      where g.id = goal_id
        and (g.student_id = auth.uid() or public.is_teacher_of_student(g.student_id))
    )
  );
create policy "goal_checkins_insert" on public.goal_checkins
  for insert with check (
    exists (
      select 1 from public.study_goals g
      where g.id = goal_id and g.student_id = auth.uid()
    )
  );
