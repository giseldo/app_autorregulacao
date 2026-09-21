import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { BigFiveForm } from "@/components/BigFiveForm";

export default async function BigFivePage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const { data: questions } = await supabase
    .from("bigfive_questions")
    .select("*")
    .order("ordem", { ascending: true });

  const { count: jaRespondeu } = await supabase
    .from("bigfive_applications")
    .select("id", { count: "exact", head: true })
    .eq("student_id", profile.id);

  return (
    <>
      <div className="page-header">
        <h2>Questionário Big Five 🧠</h2>
        <p>Avalie sua personalidade nos cinco grandes fatores: Neuroticismo, Extroversão, Abertura, Agradabilidade e Conscienciosidade.</p>
      </div>

      {(jaRespondeu ?? 0) > 0 && (
        <div className="alert alert-success">
          <span>✅</span>
          <div>
            Você já respondeu este questionário {jaRespondeu} vez(es). Pode responder de novo — todas as
            respostas ficam no seu <a href="/aluno/bigfive/historico">histórico</a>.
          </div>
        </div>
      )}

      <BigFiveForm questions={questions ?? []} />
    </>
  );
}
