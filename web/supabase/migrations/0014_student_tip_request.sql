-- Recomendação solicitada pelo próprio aluno (fluxo "pull").
--
-- A policy original ("recommendations_insert") só deixa o professor gravar em
-- recommendations. Aqui o aluno PODE pedir uma recomendação para si: o app monta o
-- texto no servidor a partir do perfil dele (mesmo critério da recomendação
-- automática, ver lib/autoTip.ts) e grava com auto = true. A policy amarra as
-- três coisas que não podem mentir:
--   1. a linha é PARA ele (student_id = auth.uid());
--   2. é recomendação automática/solicitada — nunca conteúdo arbitrário passando
--      por aqui (auto);
--   3. ele está de fato matriculado na turma (helper SECURITY DEFINER,
--      evita recursão entre enrollments e courses).

drop policy if exists "recommendations_insert_solicitada" on public.recommendations;
create policy "recommendations_insert_solicitada" on public.recommendations
  for insert with check (
    student_id = auth.uid()
    and auto
    and public.is_enrolled(course_id)
  );
