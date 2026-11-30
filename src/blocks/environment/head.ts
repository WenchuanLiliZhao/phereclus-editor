/**
 * The head of an environment.
 * An empty head shows the kind's word. A head the text replaces that word,
 * and a period follows unless the head already ends with punctuation.
 * The period and the default word are not stored. A click on the head opens
 * the menu through the bound slot and does not place the caret there.
 * The block does not import the engine.
 */

import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Node as ProseNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { formWord } from "../../notation/notation.ts";

const headKey = new PluginKey("environmentHead");

let openEnvironmentPanel: ((view: EditorView, environmentPos: number) => void) | null = null;

/**
 * The host binds the opener while its menu is mounted, and clears it on unmount.
 * `environmentPos` is the environment node. The block does not import the engine.
 */
export function bindEnvironmentPanel(open: ((view: EditorView, environmentPos: number) => void) | null): void {
  openEnvironmentPanel = open;
}

function environmentAtHead(view: EditorView, head: HTMLElement): number | null {
  const pos = view.posAtDOM(head, 0);
  const at = view.state.doc.resolve(pos);
  for (let depth = at.depth; depth > 0; depth -= 1) {
    if (at.node(depth).type.name === "environment") return at.before(depth);
  }
  if (at.nodeAfter?.type.name === "environment") return pos;
  return null;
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
    } else if (endsWithPunct(head)) {
      attrs["data-punct"] = "true";
    }
    if (Object.keys(attrs).length > 0) {
      decorations.push(Decoration.node(headPos, headPos + head.nodeSize, attrs));
    }
    // The first paragraph shares its line with the head. Chrome paints a caret
    // at the start of that paragraph before the period, which is only a
    // stylesheet mark, once the head holds text. A zero-width box at the start
    // of the paragraph gives the caret a place after that mark.
    const body = node.child(1);
    if (body?.type.name === "paragraph") {
      decorations.push(
        Decoration.widget(
          headPos + head.nodeSize + 1,
          () => {
            const anchor = document.createElement("span");
            anchor.dataset.caretAnchor = "";
            anchor.append(document.createTextNode("\u200b"));
            return anchor;
          },
          { side: -1, ignoreSelection: true, key: `caret-anchor:${pos}` },
        ),
      );
    }
  });
  return DecorationSet.create(state.doc, decorations);
}

/** Draws the default word and the punctuation mark, and opens the menu from a click. */
export function environmentHeadPlugin(): Plugin {
  return new Plugin({
    key: headKey,
    props: {
      decorations(state) {
        return headDecorations(state);
      },
      handleDOMEvents: {
        mousedown(view, event) {
          const raw = event.target;
          const element = raw instanceof Element ? raw : raw instanceof Node ? raw.parentElement : null;
          if (!(element instanceof HTMLElement)) return false;
          const head = element.closest("[data-environment-head]");
          if (!(head instanceof HTMLElement)) return false;
          event.preventDefault();
          const environmentPos = environmentAtHead(view, head);
          if (environmentPos !== null) openEnvironmentPanel?.(view, environmentPos);
          return true;
        },
      },
    },
  });
}
