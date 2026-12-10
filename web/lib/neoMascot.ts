// Expressões e poses da Neo, recortadas da prancha do personagem
// (public/images/neo/). Sem "server-only": é usado pelo widget do chat.

export type NeoMood = "animado" | "confiante" | "pensativo" | "determinado" | "orgulhoso";

export const NEO_MOODS: Record<NeoMood, { src: string; label: string }> = {
  animado: { src: "/images/neo/neo-animado.webp", label: "Neo animada" },
  confiante: { src: "/images/neo/neo-confiante.webp", label: "Neo confiante" },
  pensativo: { src: "/images/neo/neo-pensativo.webp", label: "Neo pensativa" },
  determinado: { src: "/images/neo/neo-determinado.webp", label: "Neo determinada" },
  orgulhoso: { src: "/images/neo/neo-orgulhoso.webp", label: "Neo orgulhosa" },
};

export const NEO_MOOD_KEYS = Object.keys(NEO_MOODS) as NeoMood[];

export const NEO_POSES = [
  { src: "/images/neo/neo-pose-acenando.webp", label: "Neo comemorando" },
  { src: "/images/neo/neo-pose-celular.webp", label: "Neo com o celular" },
  { src: "/images/neo/neo-pose-estudando.webp", label: "Neo estudando no computador" },
  { src: "/images/neo/neo-pose-joinha.webp", label: "Neo fazendo joinha" },
  { src: "/images/neo/neo-pose-lendo.webp", label: "Neo lendo" },
] as const;

export function randomItem<T>(items: readonly T[], avoid?: T): T {
  const pool = items.length > 1 && avoid !== undefined ? items.filter((item) => item !== avoid) : items;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Humor de uma resposta: algumas situações têm uma expressão própria,
 * o resto sorteia entre as alegres (pensativa fica para quando ela "pensa"). */
export function moodForReply(text: string): NeoMood {
  if (/parab[eé]ns|conseguiu|mandou bem|orgulho|conquista/i.test(text)) return "orgulhoso";
  if (/meta|desafio|vamos|foco|n[aã]o desista|passo/i.test(text)) return "determinado";
  return randomItem<NeoMood>(["animado", "confiante", "determinado", "orgulhoso"]);
}
