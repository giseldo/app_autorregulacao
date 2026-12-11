import Link from "next/link";

export type AttentionReason = {
  /** "alta" pesa mais na ordenação e pinta o ponto de vermelho. */
  severity: "alta" | "media";
  text: string;
};

export type AttentionItem = {
  key: string;
  name: string;
  /** Perfil do aluno no painel do professor. */
  profileHref: string;
  /** Valor de `student_id` aceito por /professor/enviar-sugestao (profile.id ou "email:…"). */
  recipientId: string;
  reasons: AttentionReason[];
  /** Construto mais abaixo do limite, se houver — a sugestão do que recomendar. */
  weakest: string | null;
};

/** Uma lista só de "quem precisa de atenção": cada aluno aparece uma vez, com
 * todos os motivos juntos (média abaixo do limite, queda, metas abandonadas) e
 * um atalho para recomendar sem passar pelo menu. */
export function AttentionList({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) return null;

  return (
    <div className="card mb-4" style={{ borderLeft: "4px solid var(--danger)" }}>
      <div className="card-header">
        <h3>Quem precisa de atenção 🚨</h3>
        <span className="text-xs text-muted">{items.length} aluno(s)</span>
      </div>
      <div className="card-body">
        {items.map((item) => (
          <div
            key={item.key}
            className="history-item"
            style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}
          >
            <div style={{ flex: 1, minWidth: 220 }}>
              <Link href={item.profileHref} className="text-sm font-semibold" style={{ color: "inherit" }}>
                {item.name}
              </Link>
              {item.reasons.map((r, i) => (
                <div key={i} className="text-xs text-muted">
                  {r.severity === "alta" ? "🔴" : "🟡"} {r.text}
                </div>
              ))}
              {item.weakest && <div className="text-xs text-muted">Ponto mais fraco: {item.weakest}</div>}
            </div>
            <Link
              href={`/professor/enviar-sugestao?student_id=${encodeURIComponent(item.recipientId)}`}
              className="btn btn-secondary btn-sm"
            >
              ✉️ Recomendar
            </Link>
          </div>
        ))}
        <p className="text-xs text-muted mt-3">
          Motivos: média geral abaixo do limite da turma · queda de mais de 0,5 ponto entre as duas aplicações mais
          recentes · duas ou mais metas encerradas como abandonadas.
        </p>
      </div>
    </div>
  );
}
