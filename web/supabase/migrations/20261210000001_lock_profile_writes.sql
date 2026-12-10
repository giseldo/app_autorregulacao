-- Perfis passam a ser gravados SOMENTE pelo servidor (service role).
--
-- As policies "profiles_insert_self"/"profiles_update_self" (0002) deixavam o
-- próprio usuário inserir ou editar a sua linha em profiles, sem limitar
-- colunas. Com a chave pública do app (que está no navegador), um aluno podia:
--   * mudar a coluna role para 'professor' e entrar nas telas de professor;
--   * mudar a coluna email para a de um colega — a Sala de Aula do aluno
--     localiza o roster por profiles.email e passaria a mostrar as entregas
--     e notas desse colega.
-- O app nunca grava profiles pelo cliente de sessão: o callback de login e a
-- troca de perfil usam o admin client (lib/supabase/admin.ts). Então basta
-- retirar a escrita de anon/authenticated; a leitura continua igual.

drop policy if exists "profiles_insert_self" on public.profiles;
drop policy if exists "profiles_update_self" on public.profiles;

revoke insert, update, delete on table public.profiles from anon, authenticated;
