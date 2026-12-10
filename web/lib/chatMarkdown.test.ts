import { describe, expect, it } from "vitest";
import { parseChatMarkdown, parseInline } from "./chatMarkdown";

describe("parseInline", () => {
  it("reconhece negrito, itálico e código", () => {
    expect(parseInline("a **b** c *d* `e`")).toEqual([
      { type: "text", text: "a " },
      { type: "strong", children: [{ type: "text", text: "b" }] },
      { type: "text", text: " c " },
      { type: "em", children: [{ type: "text", text: "d" }] },
      { type: "text", text: " " },
      { type: "code", text: "e" },
    ]);
  });

  it("deixa asterisco solto como texto", () => {
    expect(parseInline("2 * 3 = 6")).toEqual([{ type: "text", text: "2 * 3 = 6" }]);
  });

  it("não interpreta HTML: fica como texto", () => {
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([
      { type: "text", text: "<img src=x onerror=alert(1)>" },
    ]);
  });
});

describe("parseChatMarkdown", () => {
  it("separa parágrafos e listas como na resposta da Neo", () => {
    const blocks = parseChatMarkdown(
      "Por exemplo:\n\n- **Motivação baixa?** Sugiro atividades.\n- **Metacognição fraca?** Autoavaliação.\n\nDiga qual construto preocupa mais!"
    );
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "list", "paragraph"]);
    const list = blocks[1];
    expect(list.type === "list" && list.items).toHaveLength(2);
    expect(list.type === "list" && list.items[0][0]).toEqual({
      type: "strong",
      children: [{ type: "text", text: "Motivação baixa?" }],
    });
  });

  it("lista numerada e título", () => {
    const blocks = parseChatMarkdown("### Plano\n1. Ler\n2) Resumir");
    expect(blocks[0].type).toBe("heading");
    expect(blocks[1]).toMatchObject({ type: "list", ordered: true });
  });

  it("linhas seguidas viram um parágrafo com quebra de linha", () => {
    const blocks = parseChatMarkdown("linha 1\nlinha 2");
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type === "paragraph" && blocks[0].lines).toHaveLength(2);
  });
});
