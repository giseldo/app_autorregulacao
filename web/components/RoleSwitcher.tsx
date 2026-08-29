"use client";

import { useState, useTransition } from "react";
import { switchToAluno } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { TEACHER_SCOPES } from "@/lib/google/scopes";
import type { Role } from "@/lib/supabase/types";

// Troca de perfil aluno ↔ professor, para os dois lados, sempre com uma
// confirmação antes (é uma mudança que troca o app inteiro de lugar).
//
// aluno → professor passa pelo Google de novo: os escopos do Classroom e o
// refresh_token (access_type=offline + prompt=consent) só podem ser obtidos num
// consentimento novo, exatamente como a aba "Professor" da tela de login faz.
// professor → aluno é só um update em profiles.role (server action).
export function RoleSwitcher({ role }: { role: Role }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [redirecting, setRedirecting] = useState(false);

  const target: Role = role === "professor" ? "aluno" : "professor";
  const busy = pending || redirecting;

  async function handleConfirm() {
    setError(null);

    if (target === "aluno") {
      startTransition(() => {
        switchToAluno();
      });
      return;
    }

    setRedirecting(true);
    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?role=professor&switch=1`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        scopes: TEACHER_SCOPES,
        queryParams: { access_type: "offline", prompt: "consent" },
      },
    });

    if (error) {
      setError(error.message);
      setRedirecting(false);
    }
  }

  return (
    <div>
      <p className="text-sm mb-3">
        Seu perfil atual é <strong>{role === "professor" ? "Professor(a) 🎓" : "Aluno(a) 👤"}</strong>. Você pode
        passar a usar o app como <strong>{target === "professor" ? "professor(a)" : "aluno(a)"}</strong> — nada é
        apagado, e dá para voltar depois.
      </p>

      {target === "professor" ? (
        <p className="text-xs text-muted mb-3">
          Como o perfil de professor lê turmas, alunos e atividades do Google Classroom, o Google vai pedir sua
          permissão de novo. Entre com <strong>a mesma conta Google</strong> que você usa aqui — entrar com outra
          conta cria outro usuário, em vez de trocar o perfil deste.
        </p>
      ) : (
        <p className="text-xs text-muted mb-3">
          Suas turmas sincronizadas, o roster e as recomendações já enviadas continuam salvas, mas as telas de
          professor deixam de aparecer enquanto você estiver como aluno. Se o seu e-mail estiver no roster de
          alguma turma, você passa a ser matriculado como aluno dela.
        </p>
      )}

      {error && (
        <div className="alert alert-danger mb-3">
          <span>⚠️</span>
          <div>{error}</div>
        </div>
      )}

      {confirming ? (
        <div className="alert alert-warning" style={{ flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
          <div>
            <span>⚠️</span> Confirmar a troca para{" "}
            <strong>{target === "professor" ? "professor(a)" : "aluno(a)"}</strong>?
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleConfirm} disabled={busy}>
              {busy ? "Trocando…" : "Sim, trocar perfil"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setConfirming(false)}
              disabled={busy}
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-secondary" onClick={() => setConfirming(true)}>
          {target === "professor" ? "🎓 Passar a usar como professor(a)" : "👤 Passar a usar como aluno(a)"}
        </button>
      )}
    </div>
  );
}
