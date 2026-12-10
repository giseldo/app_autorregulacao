/**
 * Markdown mínimo para as respostas da Neo (o chatbot): parágrafos, listas,
 * títulos, **negrito**, *itálico* e `código`. Devolve uma árvore de dados, não
 * HTML: o componente ChatMarkdown a transforma em elementos React, então nada
 * do texto do modelo vira HTML executável (sem dangerouslySetInnerHTML).
 *
 * Feito à mão para não trazer uma biblioteca de Markdown para o bundle do
 * cliente por causa de meia dúzia de marcações.
 */

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "strong"; children: InlineNode[] }
  | { type: "em"; children: InlineNode[] }
  | { type: "code"; text: string };

export type BlockNode =
  | { type: "paragraph"; lines: InlineNode[][] }
  | { type: "heading"; content: InlineNode[] }
  | { type: "list"; ordered: boolean; items: InlineNode[][] };

const INLINE_TOKEN = /(`[^`\n]+`|\*\*[^\n]+?\*\*|__[^\n]+?__|\*[^*\s][^*\n]*?\*)/;

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let rest = text;
  while (rest) {
    const match = rest.match(INLINE_TOKEN);
    if (!match || match.index === undefined) {
      nodes.push({ type: "text", text: rest });
      break;
    }
    if (match.index > 0) nodes.push({ type: "text", text: rest.slice(0, match.index) });
    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push({ type: "code", text: token.slice(1, -1) });
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push({ type: "strong", children: parseInline(token.slice(2, -2)) });
    } else {
      nodes.push({ type: "em", children: parseInline(token.slice(1, -1)) });
    }
    rest = rest.slice(match.index + token.length);
  }
  return nodes;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

export function parseChatMarkdown(source: string): BlockNode[] {
  const blocks: BlockNode[] = [];
  let paragraph: InlineNode[][] | null = null;
  let list: Extract<BlockNode, { type: "list" }> | null = null;

  const flush = () => {
    if (paragraph) blocks.push({ type: "paragraph", lines: paragraph });
    if (list) blocks.push(list);
    paragraph = null;
    list = null;
  };

  for (const line of source.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) {
      flush();
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      flush();
      blocks.push({ type: "heading", content: parseInline(heading[1].trim()) });
      continue;
    }

    const bullet = line.match(BULLET);
    const numbered = bullet ? null : line.match(NUMBERED);
    const item = bullet ?? numbered;
    if (item) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        flush();
        list = { type: "list", ordered, items: [] };
      }
      list.items.push(parseInline(item[1].trim()));
      continue;
    }

    if (list) flush();
    if (!paragraph) paragraph = [];
    paragraph.push(parseInline(line.trim()));
  }

  flush();
  return blocks;
}
