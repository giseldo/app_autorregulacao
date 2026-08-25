import { ALL_CONSTRUCTS, statusFor } from "@/lib/mslq";

const PRACTICAL_ACTION: Record<string, string> = {
  Motivação: "Relacione a próxima atividade a uma meta pessoal e comece por dez minutos.",
  Metacognição: "Feche o material e explique o conteúdo com suas palavras antes de revisar.",
  "Estratégias de Aprendizado": "Distribua a revisão em dias diferentes e teste o que lembra sem consultar.",
  "Autocontrole Emocional": "Nomeie a emoção, respire por dois minutos e retome por uma tarefa pequena.",
  "Ambiente de Estudo": "Prepare materiais, silencie notificações e deixe claro onde buscar ajuda.",
  "Autonomia e Autodisciplina": "Defina quando, onde e por quanto tempo vai estudar; acompanhe o combinado.",
};

export type ProfileInsight = {
  constructo: string;
  label: string;
  icon: string;
  score: number;
  delta: number | null;
  status: "ponto_forte" | "prioridade";
  trend: "subiu" | "caiu" | "estavel" | "primeira_medicao";
  explanation: string;
  action: string;
};

export function buildProfileInsights(
  current: Record<string, number>,
  previous: Record<string, number> | null,
  limite: number
): ProfileInsight[] {
  return ALL_CONSTRUCTS.flatMap((def) => {
    const score = current[def.constructo];
    if (score == null) return [];
    const previousScore = previous?.[def.constructo];
    const rawDelta = previousScore == null ? null : score - previousScore;
    const delta = rawDelta == null ? null : def.invertido ? -rawDelta : rawDelta;
    const trend = delta == null ? "primeira_medicao" : delta > 0.15 ? "subiu" : delta < -0.15 ? "caiu" : "estavel";
    return [{
      constructo: def.constructo,
      label: def.label,
      icon: def.icon,
      score,
      delta,
      status: statusFor(score, limite, def.invertido) === "high" ? "ponto_forte" : "prioridade",
      trend,
      explanation: def.help,
      action: PRACTICAL_ACTION[def.constructo] ?? "Escolha uma mudança pequena e acompanhe por uma semana.",
    } satisfies ProfileInsight];
  });
}
