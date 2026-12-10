import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reconcileStudentByEmail } from "@/lib/roster";
import { isProfessorEmailAllowed, safeNextPath } from "@/lib/professorAccess";

// Troca o `code` do OAuth por uma sessão, garante que o profile exista com um
// papel (aluno/professor) e, para professor, guarda o refresh_token do Google
// em google_tokens — necessário porque o Supabase não renova sozinho o token
// do provedor (ver plano em C:\Users\gigi\.claude\plans\partitioned-juggling-peach.md).
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const requestedRole = url.searchParams.get("role");
  const next = safeNextPath(url.searchParams.get("next"));
  // ?switch=1 vem do "Trocar perfil" (components/RoleSwitcher.tsx), única
  // situação em que o papel pedido substitui o papel já salvo.
  const isSwitch = url.searchParams.get("switch") === "1";

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.session || !data.user) {
    return NextResponse.redirect(new URL("/login?error=auth_failed", url.origin));
  }

  const { user, session } = data;
  const admin = createAdminClient();

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  // O papel de professor não é mais escolha do usuário: só e-mails autorizados
  // (lib/professorAccess.ts) recebem. Quem já é professor continua sendo.
  const wantsProfessor = requestedRole === "professor";
  const professorAllowed = existingProfile?.role === "professor" || isProfessorEmailAllowed(user.email);
  const roleFromRequest = wantsProfessor && professorAllowed ? "professor" : "aluno";
  // O papel só é definido no primeiro login (a aba escolhida na tela de login).
  // Em logins seguintes, o papel já salvo prevalece — evita que clicar na aba
  // errada troque o perfil de alguém que já está em uso. A exceção é o fluxo
  // de troca de perfil, que pede o papel novo de propósito.
  const finalRole = isSwitch ? roleFromRequest : (existingProfile?.role ?? roleFromRequest);
  const professorDenied = wantsProfessor && finalRole !== "professor";

  await admin.from("profiles").upsert({
    id: user.id,
    email: user.email ?? "",
    name:
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      user.email ??
      "Usuário",
    avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
    role: finalRole,
  });

  if (finalRole === "professor" && session.provider_refresh_token) {
    await admin.from("google_tokens").upsert({
      profile_id: user.id,
      refresh_token: session.provider_refresh_token,
      updated_at: new Date().toISOString(),
    });
  }

  // Reconcilia matrícula e recomendações enviadas por e-mail antes deste aluno ter
  // logado (course_roster / recommendations.roster_email).
  if (finalRole === "aluno" && user.email) {
    await reconcileStudentByEmail(user.id, user.email);
  }

  if (professorDenied) {
    return NextResponse.redirect(new URL("/aluno/perfil?erro=professor_nao_autorizado", url.origin));
  }

  const destination = finalRole === "professor" ? "/professor/dashboard" : "/aluno";
  return NextResponse.redirect(new URL(next ?? destination, url.origin));
}
