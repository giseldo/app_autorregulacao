-- Consentimento do participante (TCLE).
--
-- O app coleta dado de pesquisa com seres humanos, então precisa registrar
-- quem consentiu, quando e com qual versão do termo. A versão fica gravada na
-- linha de propósito: se o texto do termo mudar, quem aceitou a versão antiga
-- não conta como tendo aceitado a nova, e o app pede de novo.
create table if not exists public.consents (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  versao text not null,
  accepted_at timestamptz not null default now(),
  primary key (profile_id, versao)
);

alter table public.consents enable row level security;

-- O participante vê e registra o próprio consentimento. O professor da turma
-- vê o dos alunos dele — precisa saber quem pode entrar na análise.
create policy "consents_select" on public.consents
  for select using (profile_id = auth.uid() or public.is_teacher_of_student(profile_id));
create policy "consents_insert" on public.consents
  for insert with check (profile_id = auth.uid());

-- Sem policy de update/delete: consentimento registrado não se edita. A
-- retirada do consentimento (que o participante pode fazer a qualquer momento)
-- é tratada fora do app, apagando os dados do participante.
