"use client";

import { useState, useTransition } from "react";
import { acceptConsent } from "@/app/actions/mslq";

/**
 * Tela de consentimento que precede o questionário. Fica no cliente só por
 * causa do checkbox + estado do botão; quem decide se o formulário aparece é o
 * servidor (app/aluno/questionario/page.tsx), e a action de envio checa o
 * aceite de novo antes de gravar qualquer resposta.
 */
export function ConsentGate({
  titulo,
  paragrafos,
  versao,
}: {
  titulo: string;
  paragrafos: string[];
  versao: string;
}) {
  const [marcado, setMarcado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="card">
      <div className="card-header">
        <h3>{titulo}</h3>
        <span className="text-xs text-muted">versão {versao}</span>
      </div>
      <div className="card-body">
        {paragrafos.map((p, i) => (
          <p className="text-sm mb-3" key={i}>
            {p}
          </p>
        ))}

        <label className="flex items-center gap-3 mt-4" style={{ cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={marcado}
            onChange={(e) => setMarcado(e.currentTarget.checked)}
            style={{ width: 18, height: 18 }}
          />
          <span className="text-sm">
            Li o termo acima, entendi que a participação é voluntária e concordo em participar da pesquisa.
          </span>
        </label>

        <div className="mt-4">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!marcado || pending}
            onClick={() =>
              startTransition(async () => {
                setErro(null);
                const res = await acceptConsent();
                if (res?.error) setErro(res.error);
              })
            }
          >
            {pending ? "Registrando…" : "Concordo e quero responder"}
          </button>
        </div>

        {erro && (
          <p className="text-sm mt-3" style={{ color: "#b91c1c" }} role="alert">
            {erro}
          </p>
        )}

        <p className="text-xs text-muted mt-3">
          Seu aceite fica registrado com a data e a versão do termo. Você pode pedir a retirada dos seus dados a
          qualquer momento ao professor responsável.
        </p>
      </div>
    </div>
  );
}
