-- Configuração pessoal de LLM por perfil (override do padrão global).
--
-- Antes disso existia UMA configuração global (llm_settings, linha única):
-- qualquer professor que salvasse em Configurações mudava o chatbot de todo
-- mundo, inclusive dos outros professores. Aqui cada conta pode ter a sua
-- própria combinação provedor/modelo/chave; quem não tem linha própria usa o
-- padrão global, que por sua vez cai no bootstrap via env (GROQ_API_KEY).
--
-- A chave é dado sensível: RLS permite que o dono veja/escreva só a própria
-- linha. As leituras que alimentam o chat acontecem no servidor via admin
-- client (lib/llm.ts), então a chave nunca trafega para outros usuários.

create table if not exists public.user_llm_settings (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  provider text not null,
  model text not null,
  api_key text,
  updated_at timestamptz not null default now()
);

alter table public.user_llm_settings enable row level security;

create policy "user_llm_settings_select" on public.user_llm_settings
  for select using (profile_id = auth.uid());
create policy "user_llm_settings_insert" on public.user_llm_settings
  for insert with check (profile_id = auth.uid());
create policy "user_llm_settings_update" on public.user_llm_settings
  for update using (profile_id = auth.uid());
create policy "user_llm_settings_delete" on public.user_llm_settings
  for delete using (profile_id = auth.uid());
