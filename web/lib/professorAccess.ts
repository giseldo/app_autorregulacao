/**
 * Quem pode receber o papel de professor. O papel deixou de ser escolha do
 * usuário: antes, a aba "Professor" do login ou o botão "Trocar perfil" bastavam,
 * e um aluno virava professor sozinho (e com isso podia mudar o chatbot de todo
 * mundo). Agora só e-mails autorizados por variáveis de ambiente:
 *
 *   PROFESSOR_EMAILS=fulana@ifal.edu.br,ciclano@ifal.edu.br
 *   PROFESSOR_EMAIL_DOMAINS=ifal.edu.br   (opcional; cuidado se alunos usam o mesmo domínio)
 *
 * Sem nenhuma das duas configurada, ninguém NOVO vira professor. Quem já é
 * professor continua professor nos logins seguintes (o callback só consulta
 * esta lista quando o papel de professor é pedido para uma conta que ainda não
 * o tem).
 */

function parseList(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[,;\s]+/)
    .map((item) => item.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

export function isProfessorEmailAllowed(
  email: string | null | undefined,
  env: Record<string, string | undefined> = process.env
): boolean {
  const normalized = (email ?? "").trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at === normalized.length - 1) return false;

  if (parseList(env.PROFESSOR_EMAILS).includes(normalized)) return true;
  const domain = normalized.slice(at + 1);
  return parseList(env.PROFESSOR_EMAIL_DOMAINS).includes(domain);
}

/** Aceita só caminhos internos em ?next= (evita redirecionar para outro site
 * depois do login: "https://..." ou "//site" virariam URLs externas). */
export function safeNextPath(next: string | null): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
