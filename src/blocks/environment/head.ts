/**
 * The head of an environment.
 * An empty head shows the kind's word. A head the text replaces that word,
 * and a period follows unless the head already ends with punctuation.
 * The period and the default word are not stored.
 */

import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Node as ProseNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { formWord } from "../../notation/notation.ts";

const headKey = new PluginKey("environmentHead");

function caretInHead(state: EditorState, headPos: number): boolean {
  const selection = state.selection;
  if (!selection.empty) return false;
  const at = selection.$from;
  return at.parent.type.name === "environmentHead" && at.before() === headPos;
}

/** A period is withheld when the last character already ends a sentence, as `\@addpunct` does. */
function endsWithPunct(node: ProseNode): boolean {
  return /[.,:;?!]\s*$/.test(node.textContent);
}

function headDecorations(state: EditorState): DecorationSet {
  const decorations: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "environment") return;
    const head = node.firstChild;
    if (!head || head.type.name !== "environmentHead") return;
    const headPos = pos + 1;
    const kind = node.attrs.kind;
    const label = typeof kind === "string" ? formWord(kind) : "";
    const attrs: Record<string, string> = {};
    if (head.content.size === 0) {
      attrs["data-empty"] = "true";
      if (label !== "") attrs["data-label"] = label;
      if (caretInHead(state, headPos)) attrs["data-caret"] = "true";
    } else if (endsWithPunct(head)) {
      attrs["data-punct"] = "true";
    }
    if (Object.keys(attrs).length === 0) return;
    decorations.push(Decoration.node(headPos, headPos + head.nodeSize, attrs));
  });
  return DecorationSet.create(state.doc, decorations);
}

/** Draws the default word, the caret mark, and the punctuation mark. */
export function environmentHeadPlugin(): Plugin {
  return new Plugin({
    key: headKey,
    props: {
      decorations(state) {
        return headDecorations(state);
      },
    },
  });
}
