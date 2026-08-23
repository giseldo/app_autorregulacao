-- Rodadas de aplicação do questionário DENTRO do app.
--
-- Até aqui `mslq_applications.round` ('pre'/'pos'/'extra') só era preenchido
-- pela importação de planilha (0009): o questionário respondido no próprio app
-- gravava round nulo e, por isso, ficava de fora de toda a análise pré × pós do
-- Dashboard Consolidado. Uma rodada é a janela que o professor abre para a
-- turma responder; a aplicação enviada dentro dela nasce já marcada.
create table if not exists public.application_rounds (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  round text not null check (round in ('pre', 'pos', 'extra')),
  name text not null,
  opens_at timestamptz not null default now(),
  -- null = aberta por tempo indeterminado (o professor fecha na mão).
  closes_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_application_rounds_course on public.application_rounds (course_id);

-- Qual rodada originou a aplicação. Fica nulo nas aplicações importadas de
-- planilha e nas respondidas fora de qualquer janela — nesses casos o `round`
-- textual continua sendo a única marcação, como já era.
alter table public.mslq_applications
  add column if not exists round_id uuid references public.application_rounds (id) on delete set null;

create index if not exists idx_mslq_applications_round on public.mslq_applications (round_id);

alter table public.application_rounds enable row level security;

-- Aluno matriculado enxerga as rodadas da turma dele (precisa, para saber que
-- há uma janela aberta); só o professor da turma cria/edita/apaga.
create policy "application_rounds_select" on public.application_rounds
  for select using (public.is_teacher_of_course(course_id) or public.is_enrolled(course_id));
create policy "application_rounds_insert" on public.application_rounds
  for insert with check (public.is_teacher_of_course(course_id));
create policy "application_rounds_update" on public.application_rounds
  for update using (public.is_teacher_of_course(course_id));
create policy "application_rounds_delete" on public.application_rounds
  for delete using (public.is_teacher_of_course(course_id));
