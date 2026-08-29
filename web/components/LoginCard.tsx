"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { STUDENT_SCOPES, TEACHER_SCOPES } from "@/lib/google/scopes";

type Role = "aluno" | "professor";

const ROLE_COPY: Record<Role, { title: string; items: string[] }> = {
  aluno: {
    title: "Acesso do aluno",
    items: [
      "Responder o questionário de autorregulação",
      "Ver seu perfil em 6 construtos e a evolução no tempo",
      "Receber e avaliar as recomendações do professor",
    ],
  },
  professor: {
    title: "Acesso do professor",
    items: [
      "Sincronizar uma turma do Google Classroom",
      "Acompanhar a turma e identificar quem precisa de apoio",
      "Enviar recomendações direto no Classroom",
    ],
  },
};

export default function LoginCard() {
  const [role, setRole] = useState<Role>("aluno");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    setLoading(true);
    setError(null);
    const supabase = createClient();

    const redirectTo = `${window.location.origin}/auth/callback?role=${role}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        scopes: role === "professor" ? TEACHER_SCOPES : STUDENT_SCOPES,
        queryParams:
          role === "professor"
            ? { access_type: "offline", prompt: "consent" }
            : undefined,
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  const copy = ROLE_COPY[role];

  return (
    <div className="lp-login-card" id="entrar">
      <h2 className="lp-login-title">Entrar</h2>
      <p className="lp-login-sub">Use sua conta Google institucional.</p>

      <div className="role-tabs">
        <button
          type="button"
          className={`role-tab ${role === "aluno" ? "active" : ""}`}
          onClick={() => setRole("aluno")}
        >
          👤 Aluno
        </button>
        <button
          type="button"
          className={`role-tab ${role === "professor" ? "active" : ""}`}
          onClick={() => setRole("professor")}
        >
          🎓 Professor
        </button>
      </div>

      <div className="lp-login-perks">
        <strong>{copy.title}</strong>
        <ul>
          {copy.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          <span>⚠️</span>
          <div>{error}</div>
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary btn-block lp-google-btn"
        onClick={handleLogin}
        disabled={loading}
      >
        <span className="lp-google-mark" aria-hidden="true">
          <svg viewBox="0 0 48 48" width="18" height="18">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2 0 24 0 14.6 0 6.4 5.4 2.5 13.2l7.8 6.1C12.2 13.3 17.6 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.7 6.9l7.3 5.7c4.3-3.9 6.8-9.8 6.8-17z" />
            <path fill="#FBBC05" d="M10.3 28.7a14.6 14.6 0 0 1 0-9.4l-7.8-6.1a24 24 0 0 0 0 21.6l7.8-6.1z" />
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2 1.4-4.7 2.3-8.6 2.3-6.4 0-11.8-3.8-13.7-9.1l-7.8 6.1C6.4 42.6 14.6 48 24 48z" />
          </svg>
        </span>
        {loading
          ? "Redirecionando…"
          : `Entrar como ${role === "aluno" ? "aluno" : "professor"}`}
      </button>

      <p className="lp-login-note">
        {role === "professor"
          ? "O professor autoriza o acesso de leitura ao Google Classroom para sincronizar a turma e publicar as recomendações."
          : "O aluno concede apenas nome e e-mail — nenhum acesso adicional ao Google é solicitado."}
      </p>
    </div>
  );
}
