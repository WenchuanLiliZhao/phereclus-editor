/**
 * The square at the end of a proof.
 * The page does not store it. The last paragraph of the proof carries it.
 * When that proof ends in a block that is not a paragraph, the square stands
 * on a line of its own, still inside the proof.
 */

import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import "./qed.scss";

const NESTED: ReadonlySet<string> = new Set([
  "bulletList",
  "orderedList",
  "taskList",
  "listItem",
  "taskItem",
  "blockquote",
]);

function square(): HTMLElement {
  const mark = document.createElement("span");
  mark.setAttribute("data-qed", "end");
  mark.setAttribute("contenteditable", "false");
  const fill = document.createElement("span");
  fill.setAttribute("data-qed-mark", "");
  mark.append(fill);
  return mark;
}

function squareLine(): HTMLElement {
  const line = document.createElement("div");
  line.setAttribute("data-qed-line", "");
  line.append(square());
  return line;
}

/** The line of the square, drawn over the empty paragraph that ends the proof. */
function squareOver(): HTMLElement {
  const line = squareLine();
  line.setAttribute("data-qed-over", "");
  return line;
}

function lastChild(node: ProseNode, pos: number): { node: ProseNode; pos: number } | null {
  if (node.childCount === 0) return null;
  let childPos = pos + 1;
  for (let index = 0; index < node.childCount - 1; index += 1) childPos += node.child(index).nodeSize;
  return { node: node.child(node.childCount - 1), pos: childPos };
}

/** The block the square belongs to, descending through a list or a quotation. */
function terminal(node: ProseNode, pos: number): { node: ProseNode; pos: number } | null {
  let current = lastChild(node, pos);
  while (current && NESTED.has(current.node.type.name)) {
    const next = lastChild(current.node, current.pos);
    if (!next) break;
    current = next;
  }
  return current;
}

function qedDecorations(doc: ProseNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.forEach((node, offset) => {
    if (node.type.name !== "environment" || node.attrs.kind !== "proof") return;
    const end = terminal(node, offset);
    if (!end || end.node.type.name === "environmentHead") return;
    // An empty paragraph holds no square. With a widget beside it, Chrome moves the caret of that paragraph up and down past the lines around it.
    if (end.node.type.name === "paragraph" && end.node.content.size === 0) {
      const direct = end.pos + end.node.nodeSize === offset + node.nodeSize - 1;
      decorations.push(
        Decoration.widget(offset + node.nodeSize - 1, direct ? squareOver : squareLine, {
          side: 1,
          key: `qed-${direct ? "over" : "line"}-${offset}`,
          ignoreSelection: true,
        }),
      );
      return;
    }
    if (end.node.type.name === "paragraph") {
      decorations.push(
        // The caret stands after the square. Chrome puts no caret before a widget that cannot be edited, and the next key would land in the paragraph above.
        Decoration.widget(end.pos + end.node.nodeSize - 1, square, {
          side: -1,
          key: `qed-end-${end.pos}`,
          ignoreSelection: true,
        }),
      );
      return;
    }
    decorations.push(
      Decoration.widget(offset + node.nodeSize - 1, squareLine, {
        side: 1,
        key: `qed-line-${offset}`,
        ignoreSelection: true,
      }),
    );
  });
  return DecorationSet.create(doc, decorations);
}

/** Draws the square of each proof. The document is not changed. */
export function qedPlugin(): Plugin {
  return new Plugin({
    props: {
      decorations(state) {
        return qedDecorations(state.doc);
      },
    },
  });
}
