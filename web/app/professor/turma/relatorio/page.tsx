import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import {
  getActiveCourse,
  getCourseOverview,
  getRecommendationEvaluationSummary,
} from "@/lib/professorData";
import { ALL_CONSTRUCTS, statusFor } from "@/lib/mslq";
import { PrintButton } from "@/components/PrintButton";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function alphaLabel(a: number): string {
  if (a >= 0.9) return "excelente";
  if (a >= 0.8) return "bom";
  if (a >= 0.7) return "aceitável";
  if (a >= 0.6) return "questionável";
  return "baixo";
}

/** Relatório da turma em formato de impressão (o botão usa a janela de
 * impressão do navegador → "Salvar como PDF"). Não há gerador de PDF no
 * servidor de propósito: relatório acadêmico muda de formato a toda hora, e
 * o navegador já resolve quebra de página, escala e cabeçalho/rodapé.
 *
 * Conteúdo pensado para anexo de disciplina/pesquisa: identificação, resumo
 * quantitativo, tabela por aluno, médias por construto, confiabilidade do
 * instrumento e avaliação das recomendações. */
export default async function RelatorioTurmaPage() {
  const { profile } = await requireProfile("professor");
  const course = await getActiveCourse(profile.id);

  if (!course) {
    return (
      <>
        <div className="page-header">
          <h2>Relatório da Turma 📄</h2>
        </div>
        <div className="empty-state">
          <div className="icon">🏫</div>
          <p>
            Nenhuma turma sincronizada ainda. Vá em{" "}
            <Link href="/professor/turma" style={{ color: "var(--primary)" }}>
              Turma
            </Link>{" "}
            para importar sua turma do Google Classroom.
          </p>
        </div>
      </>
    );
  }

  const [{ students, reliability }, evalSummary] = await Promise.all([
    getCourseOverview(course.id),
    getRecommendationEvaluationSummary(course.id),
  ]);

  const withData = students.filter((s) => s.latest !== null);
  const pairStudents = students.filter((s) => s.byRound.pre && s.byRound.pos);
  const mediaGeral = withData.length
    ? withData.reduce((acc, s) => acc + (s.overallScore ?? 0), 0) / withData.length
    : null;

  function mediaPorConstruto(scoresList: Record<string, number>[]): (number | null)[] {
    return ALL_CONSTRUCTS.map((c) => {
      const vals = scoresList.map((sc) => sc[c.constructo]).filter((v): v is number => v != null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    });
  }

  const mediasUltima = mediaPorConstruto(withData.map((s) => s.latest!.scores));
  const mediasPre = mediaPorConstruto(pairStudents.map((s) => s.byRound.pre!.scores));
  const mediasPos = mediaPorConstruto(pairStudents.map((s) => s.byRound.pos!.scores));

  return (
    <>
      <div className="page-header flex justify-between items-center" style={{ flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2>Relatório da Turma 📄</h2>
          <p>Versão para impressão — use &quot;Salvar como PDF&quot; na janela de impressão.</p>
        </div>
        <PrintButton />
      </div>

      <div className="card mb-4">
        <div className="card-body">
          <table className="data-table">
            <tbody>
              <tr>
                <td><strong>Turma</strong></td>
                <td>{course.name}</td>
                <td><strong>Gerado em</strong></td>
                <td>{fmtDate(new Date().toISOString())}</td>
              </tr>
              <tr>
                <td><strong>Professor(a)</strong></td>
                <td>{profile.name}</td>
                <td><strong>Limite da turma</strong></td>
                <td>{course.limite} (escala 1–7)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header"><h3>Resumo</h3></div>
        <div className="card-body" style={{ padding: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Alunos matriculados</th>
                <th>Com questionário</th>
                <th>Média geral atual</th>
                <th>Pares pré × pós</th>
                <th>Avaliações de recomendação</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{students.length}</td>
                <td>{withData.length}</td>
                <td>{mediaGeral != null ? mediaGeral.toFixed(1) : "—"}</td>
                <td>{pairStudents.length}</td>
                <td>{evalSummary.count}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Situação por aluno</h3>
          <span className="text-xs text-muted">última aplicação de cada um</span>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {withData.length === 0 ? (
            <p className="text-sm text-muted" style={{ padding: 14 }}>
              Nenhum questionário respondido nesta turma ainda.
            </p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Aluno</th>
                  {ALL_CONSTRUCTS.map((c) => (
                    <th key={c.constructo}>{c.label}</th>
                  ))}
                  <th>Geral</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {[...withData].sort((a, b) => (a.name.localeCompare(b.name, "pt-BR"))).map((s) => {
                  const geral = s.overallScore ?? 0;
                  const emRisco = geral < course.limite;
                  return (
                    <tr key={s.email}>
                      <td>{s.name}</td>
                      {ALL_CONSTRUCTS.map((c) => {
                        const v = s.latest!.scores[c.constructo];
                        const ok = v != null && statusFor(v, course.limite, c.invertido) === "high";
                        return (
                          <td key={c.constructo}>
                            {v != null ? `${v.toFixed(1)}${ok ? "" : " ⚠️"}` : "—"}
                          </td>
                        );
                      })}
                      <td><strong>{geral.toFixed(1)}</strong></td>
                      <td>{emRisco ? "abaixo do limite" : "satisfatório"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Médias por construto</h3>
          <span className="text-xs text-muted">escala 1–7 · ⚠️ abaixo do limite</span>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Corte</th>
                {ALL_CONSTRUCTS.map((c) => (
                  <th key={c.constructo}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Turma (última aplicação)</td>
                {mediasUltima.map((v, i) => (
                  <td key={i}>{v != null ? `${v.toFixed(2)}${v < course.limite ? " ⚠️" : ""}` : "—"}</td>
                ))}
              </tr>
              <tr>
                <td>Pré-teste (pares)</td>
                {mediasPre.map((v, i) => (
                  <td key={i}>{v != null ? v.toFixed(2) : "—"}</td>
                ))}
              </tr>
              <tr>
                <td>Pós-teste (pares)</td>
                {mediasPos.map((v, i) => (
                  <td key={i}>{v != null ? v.toFixed(2) : "—"}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h3>Confiabilidade do instrumento</h3>
          <span className="text-xs text-muted">α de Cronbach · {reliability.overall.n} aplicação(ões) completa(s)</span>
        </div>
        <div className="card-body">
          {reliability.overall.alpha == null ? (
            <p className="text-sm text-muted">
              Amostra insuficiente (menos de 2 aplicações completas) para estimar a consistência interna.
            </p>
          ) : (
            <p className="text-sm">
              α = <strong>{reliability.overall.alpha.toFixed(3)}</strong> ({alphaLabel(reliability.overall.alpha)}).
              Convenção usual: α ≥ 0,70 é aceitável.
            </p>
          )}
        </div>
      </div>

      {evalSummary.count > 0 && evalSummary.overallAvg != null && (
        <div className="card mb-4">
          <div className="card-header"><h3>Avaliação das recomendações</h3></div>
          <div className="card-body">
            <p className="text-sm">
              {evalSummary.count} avaliação(ões): nota média{" "}
              <strong>{evalSummary.overallAvg.toFixed(2)}</strong> de 7,{" "}
              <strong>{Math.round((evalSummary.favorablePct ?? 0) * 100)}%</strong> favoráveis.
              {evalSummary.cronbachAlpha != null && (
                <> Consistência interna do questionário de avaliação: α = {evalSummary.cronbachAlpha.toFixed(3)}.</>
              )}
            </p>
          </div>
        </div>
      )}

      <p className="text-xs text-muted">
        Fonte: NeoAVA-ARA · gerado automaticamente a partir dos dados do app. Resultados descritivos/exploratórios:
        não há grupo de controle randomizado, então diferenças pré × pós não podem ser atribuídas causalmente às
        recomendações. Respostas individuais permanecem identificadas por código na base analisável (export CSV
        anônimo).
      </p>
    </>
  );
}
