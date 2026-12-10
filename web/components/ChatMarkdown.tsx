import { Fragment } from "react";
import { parseChatMarkdown, type InlineNode } from "@/lib/chatMarkdown";

function Inline({ nodes }: { nodes: InlineNode[] }) {
  return (
    <>
      {nodes.map((node, index) => {
        if (node.type === "text") return <Fragment key={index}>{node.text}</Fragment>;
        if (node.type === "code") return <code key={index}>{node.text}</code>;
        if (node.type === "strong")
          return (
            <strong key={index}>
              <Inline nodes={node.children} />
            </strong>
          );
        return (
          <em key={index}>
            <Inline nodes={node.children} />
          </em>
        );
      })}
    </>
  );
}

/** Mostra uma resposta da Neo com o Markdown formatado. Só gera elementos
 * React a partir do texto (ver lib/chatMarkdown.ts) — nenhum HTML do modelo é
 * injetado na página. */
export function ChatMarkdown({ text }: { text: string }) {
  return (
    <div className="chat-md">
      {parseChatMarkdown(text).map((block, index) => {
        if (block.type === "heading") {
          return (
            <p key={index} className="chat-md-heading">
              <Inline nodes={block.content} />
            </p>
          );
        }
        if (block.type === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Inline nodes={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={index}>
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 && <br />}
                <Inline nodes={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
