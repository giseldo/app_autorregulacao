import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { ProvaForm } from "@/components/ProvaForm";
import { DISCIPLINA_LABEL, DISCIPLINA_ICON, type Disciplina } from "@/lib/provas";

export default async function ProvaPage({ params }: { params: Promise<{ disciplina: string }> }) {
  const { disciplina: raw } = await params;
  if (raw !== "matematica" && raw !== "portugues") notFound();
  const disciplina = raw as Disciplina;

  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const [{ data: questoes }, { count: jaRespondeu }] = await Promise.all([
    supabase.from("prova_questoes").select("*").eq("disciplina", disciplina).order("ordem"),
    supabase
      .from("prova_aplicacoes")
      .select("id", { count: "exact", head: true })
      .eq("student_id", profile.id)
      .eq("disciplina", disciplina),
  ]);

  return (
    <>
      <div className="page-header">
        <h2>Prova de {DISCIPLINA_LABEL[disciplina]} {DISCIPLINA_ICON[disciplina]}</h2>
        <p>
          {disciplina === "matematica"
            ? "10 questões de múltipla escolha alinhadas ao SAEB — Ensino Médio."
            : "10 questões de múltipla escolha de Língua Portuguesa — Ensino Médio."}
        </p>
      </div>

      {(jaRespondeu ?? 0) > 0 && (
        <div className="alert alert-success">
          <span>✅</span>
          <div>
            Você já fez esta prova {jaRespondeu} vez(es). Pode refazer — todas as tentativas ficam no{" "}
            <a href={`/aluno/provas/${disciplina}/historico`}>histórico</a>.
          </div>
        </div>
      )}

      <ProvaForm questoes={questoes ?? []} disciplina={disciplina} />
    </>
  );
}
