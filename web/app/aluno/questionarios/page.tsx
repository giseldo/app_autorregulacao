import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getOpenRoundForStudent } from "@/lib/rounds";

type Instrument = {
  key: string;
  icon: string;
  title: string;
  description: string;
  respondHref: string;
  respondLabel: string;
  resultHref: string;
  /** Datas (applied_at) das respostas do aluno, mais recente primeiro. */
  dates: string[];
  highlight?: string;
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function statusText(dates: string[], verbo: string) {
  if (dates.length === 0) return "Você ainda não respondeu.";
  const vezes = dates.length === 1 ? "1 vez" : `${dates.length} vezes`;
  return `${verbo} ${vezes} · última em ${fmtDate(dates[0])}`;
}

/** Hub dos instrumentos: um lugar só para responder e ver resultados, em vez
 * de dois itens de menu por instrumento. */
export default async function QuestionariosPage() {
  const { profile } = await requireProfile("aluno");
  const supabase = await createClient();

  const datesOf = (table: "mslq_applications" | "bigfive_applications" | "im_applications") =>
    supabase.from(table).select("applied_at").eq("student_id", profile.id).order("applied_at", { ascending: false });

  const [mslq, bigfive, im, provas, openRound] = await Promise.all([
    datesOf("mslq_applications"),
    datesOf("bigfive_applications"),
    datesOf("im_applications"),
    supabase
      .from("prova_aplicacoes")
      .select("applied_at, disciplina")
      .eq("student_id", profile.id)
      .order("applied_at", { ascending: false }),
    getOpenRoundForStudent(profile.id),
  ]);

  const pick = (rows: { applied_at: string }[] | null) => (rows ?? []).map((r) => r.applied_at);
  const provaDates = (d: string) => pick((provas.data ?? []).filter((r) => r.disciplina === d));

  const instruments: Instrument[] = [
    {
      key: "mslq",
      icon: "📝",
      title: "Autorregulação da aprendizagem",
      description:
        "O questionário principal: mostra como você planeja, se motiva e organiza seus estudos. É com ele que seu professor acompanha sua evolução.",
      respondHref: "/aluno/questionario",
      respondLabel: "Responder",
      resultHref: "/aluno/historico",
      dates: pick(mslq.data),
      highlight: openRound ? `Rodada aberta: ${openRound.round.name} — responda agora!` : undefined,
    },
    {
      key: "bigfive",
      icon: "🧠",
      title: "Personalidade (Big Five)",
      description: "Cinco grandes traços de personalidade: abertura, conscienciosidade, extroversão, agradabilidade e neuroticismo.",
      respondHref: "/aluno/bigfive",
      respondLabel: "Responder",
      resultHref: "/aluno/bigfive/historico",
      dates: pick(bigfive.data),
    },
    {
      key: "im",
      icon: "🌟",
      title: "Inteligências Múltiplas",
      description: "Descubra em quais tipos de inteligência você se reconhece mais.",
      respondHref: "/aluno/inteligencias",
      respondLabel: "Responder",
      resultHref: "/aluno/inteligencias/historico",
      dates: pick(im.data),
    },
    {
      key: "matematica",
      icon: "📐",
      title: "Prova de Matemática",
      description: "10 questões de múltipla escolha no estilo SAEB.",
      respondHref: "/aluno/provas/matematica",
      respondLabel: "Fazer a prova",
      resultHref: "/aluno/provas/matematica/historico",
      dates: provaDates("matematica"),
    },
    {
      key: "portugues",
      icon: "📖",
      title: "Prova de Português",
      description: "10 questões de múltipla escolha de Língua Portuguesa.",
      respondHref: "/aluno/provas/portugues",
      respondLabel: "Fazer a prova",
      resultHref: "/aluno/provas/portugues/historico",
      dates: provaDates("portugues"),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h2>Questionários e resultados 📝</h2>
        <p>Responda os questionários e as provas e veja seus resultados ao longo do tempo.</p>
      </div>

      <div className="instrument-grid">
        {instruments.map((inst) => (
          <div key={inst.key} className="card instrument-card">
            <div className="card-body">
              <div className="instrument-title">
                {inst.icon} {inst.title}
              </div>
              {inst.highlight && (
                <div className="alert alert-warning" style={{ margin: 0 }}>
                  <span>📅</span>
                  <div>{inst.highlight}</div>
                </div>
              )}
              <div className="instrument-desc">{inst.description}</div>
              <div className="instrument-status">
                {statusText(inst.dates, inst.key === "matematica" || inst.key === "portugues" ? "Feita" : "Respondido")}
              </div>
              <div className="instrument-actions">
                <Link href={inst.respondHref} className="btn btn-primary btn-sm">
                  {inst.respondLabel}
                </Link>
                {inst.dates.length > 0 && (
                  <Link href={inst.resultHref} className="btn btn-secondary btn-sm">
                    Ver resultado
                  </Link>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="text-sm mt-4" style={{ color: "var(--text-muted)" }}>
        Quer comparar as duas provas? Veja o{" "}
        <Link href="/aluno/provas" style={{ color: "var(--primary)" }}>
          desempenho geral nas provas
        </Link>
        .
      </p>
    </>
  );
}
