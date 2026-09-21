import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { InteligenciasForm } from "@/components/InteligenciasForm";

export default async function InteligenciasPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const { data: questions } = await supabase
    .from("im_questions")
    .select("*")
    .order("ordem", { ascending: true });

  const { count: jaRespondeu } = await supabase
    .from("im_applications")
    .select("id", { count: "exact", head: true })
    .eq("student_id", profile.id);

  return (
    <>
      <div className="page-header">
        <h2>Questionário de Inteligências Múltiplas 🌟</h2>
        <p>Descubra seu perfil segundo a teoria de Howard Gardner: oito formas de ser inteligente.</p>
      </div>

      {(jaRespondeu ?? 0) > 0 && (
        <div className="alert alert-success">
          <span>✅</span>
          <div>
            Você já respondeu este questionário {jaRespondeu} vez(es). Pode responder de novo — todas as
            respostas ficam no seu <a href="/aluno/inteligencias/historico">histórico</a>.
          </div>
        </div>
      )}

      <InteligenciasForm questions={questions ?? []} />
    </>
  );
}
