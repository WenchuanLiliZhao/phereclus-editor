/**
 * Insertion of a figure.
 * A circle is the drawing this insertion makes. The block is placed as a block
 * formula is placed, and then selected.
 */

import type { Editor } from "@tiptap/core";
import type { Node as ProseNode, NodeType } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import type { DocNode } from "../../../document/node.ts";
import { CIRCLE_KIND, DEFAULT_TURNS } from "../../../blocks/figure/index.ts";
import { placeBlock } from "../shared/place.ts";
import { selectedNode } from "../shared/transaction.ts";

export type { FigureSources } from "../../../blocks/figure/index.ts";

function circleNode(type: NodeType, caption: NodeType): ProseNode {
  return type.create(
    {
      form: "builtin",
      kind: CIRCLE_KIND,
      src: "",
      params: { version: 1, turns: DEFAULT_TURNS },
    },
    caption.create(),
  );
}

/** Inserts a circle and selects it. Returns its position, or null when the schema refuses. */
export function insertFigure(editor: Editor, range?: { from: number; to: number }): number | null {
  const type = editor.state.schema.nodes.figure;
  const caption = editor.state.schema.nodes.figcaption;
  if (!type || !caption) return null;
  const tr = placeBlock(editor.state, circleNode(type, caption), {
    range,
    insertAfter: (selection) => selection instanceof NodeSelection,
    opens: true,
    land: selectedNode,
  });
  if (!tr) return null;
  editor.view.dispatch(tr);
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection && selection.node.type.name === "figure") return selection.from;
  return null;
}

/** A stored caption string becomes the figcaption child. A figure that already has one is left. */
export function upgradeFigures(doc: DocNode): DocNode {
  const content = doc.content?.map(upgradeFigures);
  if (doc.type !== "figure") {
    if (content === undefined) return doc;
    return { ...doc, content };
  }
  const attrs = { ...(doc.attrs ?? {}) };
  const stored = attrs.caption;
  delete attrs.caption;
  const children = content ?? [];
  const next: DocNode = { type: "figure", content: children };
  if (Object.keys(attrs).length > 0) next.attrs = attrs;
  if (children.some((child) => child.type === "figcaption")) return next;
  const text = typeof stored === "string" ? stored : "";
  const figcaption: DocNode =
    text === "" ? { type: "figcaption" } : { type: "figcaption", content: [{ type: "text", text }] };
  next.content = [...children, figcaption];
  return next;
}
