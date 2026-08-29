/**
 * Os modelos legados usam " / " como separador entre instruções. Convertemos
 * apenas essa barra cercada por espaços para preservar datas, notas e URLs.
 */
export function formatRecommendationText(text: string): string {
  return text.replace(/[ \t]+\/[ \t]+/g, "\n");
}
