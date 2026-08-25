import { ALL_CONSTRUCTS } from "@/lib/mslq";

export type ChallengeTemplate = {
  constructo: string;
  titulo: string;
  instrucoes: string;
};

export const CHALLENGE_LIBRARY: Record<string, ChallengeTemplate> = {
  Motivacao: {
    constructo: "Motivação",
    titulo: "Conectar estudo e propósito",
    instrucoes:
      "Antes de três sessões de estudo, escreva em uma frase por que aquele conteúdo importa para uma meta sua. Ao final, registre se isso ajudou a começar.",
  },
  Metacognicao: {
    constructo: "Metacognição",
    titulo: "Explicar sem consultar",
    instrucoes:
      "Ao terminar três estudos, feche o material e explique com suas palavras o que aprendeu. Depois confira o que faltou e anote uma dúvida.",
  },
  "Estrategias de Aprendizado": {
    constructo: "Estratégias de Aprendizado",
    titulo: "Revisão ativa em três momentos",
    instrucoes:
      "Escolha um tópico e tente recuperá-lo sem olhar hoje, daqui a dois dias e no fim da semana. Só depois de cada tentativa consulte o material.",
  },
  "Autocontrole Emocional": {
    constructo: "Autocontrole Emocional",
    titulo: "Pausa, nomear e recomecar",
    instrucoes:
      "Quando surgir tensão ou frustração, pare por dois minutos, nomeie o que sente, escolha uma tarefa de cinco minutos e recomece por ela.",
  },
  "Ambiente de Estudo": {
    constructo: "Ambiente de Estudo",
    titulo: "Preparar o ambiente antes de comecar",
    instrucoes:
      "Em três sessões, deixe apenas o material necessário, silencie notificações e defina onde pedirá ajuda se travar. Registre o que mudou.",
  },
  "Autonomia e Autodisciplina": {
    constructo: "Autonomia e Autodisciplina",
    titulo: "Comecar pelo compromisso minimo",
    instrucoes:
      "Escolha três dias e cumpra um início mínimo de dez minutos, mesmo sem vontade. Depois dos dez minutos, decida conscientemente se continua.",
  },
};

/** Aceita os nomes com acento usados no banco e devolve sempre um modelo. */
export function challengeForConstruct(constructo: string): ChallengeTemplate {
  const normalized = constructo.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return (
    CHALLENGE_LIBRARY[normalized] ?? {
      constructo,
      titulo: "Experimentar uma estratégia por sete dias",
      instrucoes: "Escolha uma mudança pequena, aplique-a em três momentos de estudo e registre o que ajudou.",
    }
  );
}

export function priorityConstruct(scores: Record<string, number>, limite: number): string | null {
  return (
    ALL_CONSTRUCTS.map((def) => ({ def, score: scores[def.constructo] }))
      .filter((item): item is { def: (typeof ALL_CONSTRUCTS)[number]; score: number } => item.score != null)
      .filter((item) => (item.def.invertido ? item.score >= limite : item.score < limite))
      .sort((a, b) => (a.def.invertido ? b.score - a.score : a.score - b.score))[0]?.def.constructo ?? null
  );
}
