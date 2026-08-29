"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reconcileStudentByEmail } from "@/lib/roster";
import { ACTIVE_COURSE_COOKIE } from "@/lib/professorData";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// Troca professor → aluno. Só mexe em profiles.role: as turmas, o roster e as
// recomendações já enviadas continuam existindo com teacher_id apontando para este
// mesmo usuário, então voltar a ser professor devolve tudo como estava.
//
// O caminho inverso (aluno → professor) NÃO passa por aqui: ser professor
// exige um novo consentimento no Google, com os escopos do Classroom e
// access_type=offline (pra gravar o refresh_token em google_tokens), então é
// feito pelo RoleSwitcher redirecionando ao OAuth com ?switch=1 — quem grava o
// papel novo nesse caso é app/auth/callback/route.ts.
export async function switchToAluno(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const admin = createAdminClient();
  await admin.from("profiles").update({ role: "aluno" }).eq("id", user.id);

  // Agora que ele é aluno, vale a mesma reconciliação do primeiro login: se o
  // e-mail dele está no roster de alguma turma, vira matrícula de verdade.
  if (user.email) await reconcileStudentByEmail(user.id, user.email);

  // A turma ativa é um conceito só de professor.
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_COURSE_COOKIE);

  revalidatePath("/", "layout");
  redirect("/aluno/questionario");
}
