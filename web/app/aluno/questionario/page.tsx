import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { MslqForm } from "@/components/MslqForm";
import { getOpenRoundForStudent, ROUND_LABEL } from "@/lib/rounds";
import { hasConsented, TCLE_TEXTO, TCLE_VERSAO } from "@/lib/consent";
import { ConsentGate } from "@/components/ConsentGate";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default async function QuestionarioPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [{ data: questions }, aberta, consentiu] = await Promise.all([
    supabase.from("mslq_questions").select("*").order("ordem", { ascending: true }),
    getOpenRoundForStudent(profile.id),
    hasConsented(profile.id),
  ]);

  // Instrumento de pesquisa: o formulário só existe depois do aceite do termo
  // em vigor (a action de envio confere de novo, ver app/actions/mslq.ts).
  if (!consentiu) {
    return (
      <>
        <div className="page-header">
          <h2>Antes de começar 📄</h2>
          <p>As respostas deste questionário fazem parte de uma pesquisa. Leia o termo e decida se quer participar.</p>
        </div>
        <ConsentGate titulo={TCLE_TEXTO.titulo} paragrafos={TCLE_TEXTO.paragrafos} versao={TCLE_VERSAO} />
      </>
    );
  }

  // Se o aluno já respondeu esta rodada, ele ainda pode responder de novo
  // (o histórico guarda todas), mas precisa saber disso antes.
  const { count: jaRespondeu } = aberta
    ? await supabase
        .from("mslq_applications")
        .select("id", { count: "exact", head: true })
        .eq("student_id", profile.id)
        .eq("round_id", aberta.round.id)
    : { count: 0 };

  return (
    <>
      <div className="page-header">
        <h2>Questionário de Autorregulação 📝</h2>
        <p>Sua percepção sobre motivação, metacognição e estratégias de estudo.</p>
      </div>

      {aberta && (
        <div className={`alert ${jaRespondeu ? "alert-success" : "alert-warning"}`}>
          <span>{jaRespondeu ? "✅" : "📣"}</span>
          <div>
            {jaRespondeu ? (
              <>
                Você já respondeu a rodada <strong>{aberta.round.name}</strong> (
                {ROUND_LABEL[aberta.round.round]}). Pode responder de novo se quiser — todas as respostas ficam
                no seu histórico, e a mais recente é a que vale para a rodada.
              </>
            ) : (
              <>
                Seu professor abriu a rodada <strong>{aberta.round.name}</strong> (
                {ROUND_LABEL[aberta.round.round]})
                {aberta.round.closes_at ? `, que vai até ${fmtDate(aberta.round.closes_at)}` : ""}. A resposta que
                você enviar agora entra nessa rodada.
              </>
            )}
          </div>
        </div>
      )}

      <MslqForm questions={questions ?? []} />
    </>
  );
}
