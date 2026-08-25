-- Guarda as chaves pessoais de LLM no Supabase Vault. A tabela pública mantém
-- somente o UUID opaco do segredo; criação, leitura e remoção são permitidas
-- apenas à service_role e acontecem em Server Actions/server-only.

create extension if not exists supabase_vault with schema vault;

alter table public.user_llm_settings
  add column if not exists api_key_secret_id uuid;

-- Migra as chaves já existentes antes de remover a coluna em texto simples.
do $$
declare
  setting record;
  secret_id uuid;
begin
  for setting in
    select profile_id, api_key
    from public.user_llm_settings
    where nullif(btrim(api_key), '') is not null
      and api_key_secret_id is null
  loop
    select vault.create_secret(
      setting.api_key,
      'neoava-user-llm-' || setting.profile_id::text,
      'Chave pessoal de LLM do perfil ' || setting.profile_id::text
    ) into secret_id;

    update public.user_llm_settings
    set api_key_secret_id = secret_id
    where profile_id = setting.profile_id;
  end loop;
end
$$;

alter table public.user_llm_settings drop column if exists api_key;

-- Esta tabela deixou de ser acessada diretamente pelo client de sessão. Isso
-- impede que um usuário consulte até mesmo a referência do próprio segredo.
drop policy if exists "user_llm_settings_select" on public.user_llm_settings;
drop policy if exists "user_llm_settings_insert" on public.user_llm_settings;
drop policy if exists "user_llm_settings_update" on public.user_llm_settings;
drop policy if exists "user_llm_settings_delete" on public.user_llm_settings;

revoke all on table public.user_llm_settings from anon, authenticated;
grant select, insert, update, delete on table public.user_llm_settings to service_role;

create or replace function public.set_user_llm_api_key(
  p_profile_id uuid,
  p_api_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret_id uuid;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Acesso não autorizado.' using errcode = '42501';
  end if;

  if nullif(btrim(p_api_key), '') is null then
    raise exception 'A chave de API não pode ser vazia.' using errcode = '22023';
  end if;

  select api_key_secret_id
  into secret_id
  from public.user_llm_settings
  where profile_id = p_profile_id;

  if not found then
    raise exception 'Configuração pessoal não encontrada.' using errcode = 'P0002';
  end if;

  if secret_id is not null
     and exists (select 1 from vault.secrets where id = secret_id) then
    perform vault.update_secret(
      secret_id,
      p_api_key,
      'neoava-user-llm-' || p_profile_id::text,
      'Chave pessoal de LLM do perfil ' || p_profile_id::text
    );
  else
    select vault.create_secret(
      p_api_key,
      'neoava-user-llm-' || p_profile_id::text,
      'Chave pessoal de LLM do perfil ' || p_profile_id::text
    ) into secret_id;

    update public.user_llm_settings
    set api_key_secret_id = secret_id,
        updated_at = now()
    where profile_id = p_profile_id;
  end if;

  return secret_id;
end
$$;

create or replace function public.get_user_llm_api_key(p_profile_id uuid)
returns text
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  api_key text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Acesso não autorizado.' using errcode = '42501';
  end if;

  select secrets.decrypted_secret
  into api_key
  from public.user_llm_settings settings
  join vault.decrypted_secrets secrets
    on secrets.id = settings.api_key_secret_id
  where settings.profile_id = p_profile_id;

  return api_key;
end
$$;

revoke all on function public.set_user_llm_api_key(uuid, text) from public, anon, authenticated;
revoke all on function public.get_user_llm_api_key(uuid) from public, anon, authenticated;
grant execute on function public.set_user_llm_api_key(uuid, text) to service_role;
grant execute on function public.get_user_llm_api_key(uuid) to service_role;

-- Remove o segredo quando a configuração pessoal (ou o perfil em cascata) é
-- excluída, evitando credenciais órfãs no Vault.
create schema if not exists private;
revoke all on schema private from public;

create or replace function private.delete_user_llm_vault_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.api_key_secret_id is not null then
    delete from vault.secrets where id = old.api_key_secret_id;
  end if;
  return old;
end
$$;

drop trigger if exists delete_user_llm_vault_secret on public.user_llm_settings;
create trigger delete_user_llm_vault_secret
  after delete on public.user_llm_settings
  for each row execute function private.delete_user_llm_vault_secret();
