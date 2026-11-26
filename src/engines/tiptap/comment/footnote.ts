/**
 * A marked footnote.
 * The node stores the text of the note and not its number. The number is the
 * order the reading meets the marks. The text is drawn with the comments.
 * Nothing is stored until the source is written with text.
 */

import { mergeAttributes, Node, type Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { requestFootnote } from "./index.ts";
import { holds } from "../shared/transaction.ts";

export type FootnoteUi = {
  chosen: number | null;
  draft: number | null;
};

type FootnoteSpec = { key?: unknown; label?: unknown; chosen?: unknown };

const footnoteUiKey = new PluginKey<FootnoteUi>("footnoteUi");

const idleUi: FootnoteUi = { chosen: null, draft: null };

export function footnoteText(node: ProseNode | null | undefined): string {
  if (!node || node.type.name !== "footnote") return "";
  return typeof node.attrs.text === "string" ? node.attrs.text : "";
}

/** The caret can hold a footnote. A name, a head, a formula, and a code block cannot. */
export function footnoteAllowed(state: EditorState): boolean {
  return insertionPos(state) !== null;
}

function insertionPos(state: EditorState): number | null {
  const selection = state.selection;
  if (!(selection instanceof TextSelection)) return null;
  const type = state.schema.nodes.footnote;
  if (!type) return null;
  const at = selection.$to;
  if (!at.parent.isTextblock) return null;
  if (!at.parent.canReplaceWith(at.index(), at.index(), type)) return null;
  return at.pos;
}

/**
 * The places of the marks, in the order the reading meets them.
 * A draft that has not been stored takes its place in that order.
 */
export function footnoteNumbers(doc: ProseNode, draft: number | null): Map<number, number> {
  const places: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "footnote") return;
    places.push(pos);
    return false;
  });
  if (draft !== null && doc.nodeAt(draft)?.type.name !== "footnote") places.push(draft);
  places.sort((left, right) => left - right);
  const numbers = new Map<number, number>();
  places.forEach((pos, index) => numbers.set(pos, index + 1));
  return numbers;
}

/**
 * Opens a new footnote at the caret, in the source.
 * Nothing is stored until that footnote is written with text.
 */
export function addFootnote(editor: Editor): boolean {
  const pos = insertionPos(editor.state);
  if (pos == null) return false;
  requestFootnote(pos, "source");
  return true;
}

/**
 * Writes the footnote at `pos`.
 * A position that does not yet hold one inserts it. An empty text removes a
 * stored footnote and inserts nothing. The history group is closed first, so
 * the write is its own undo step. An unchanged value dispatches nothing.
 */
export function writeFootnote(editor: Editor, pos: number, value: string): boolean {
  const next = value.trim();
  const node = editor.state.doc.nodeAt(pos);
  const type = editor.schema.nodes.footnote;
  if (!type) return false;
  const tr = closeHistory(editor.state.tr);
  if (node?.type.name === "footnote") {
    const previous = footnoteText(node);
    if (next === previous) return false;
    if (next === "") tr.delete(pos, pos + node.nodeSize);
    else tr.setNodeMarkup(pos, undefined, { ...node.attrs, text: next });
  } else {
    if (next === "") return false;
    tr.insert(pos, type.create({ text: next }));
    if (!holds(tr)) return false;
  }
  editor.view.dispatch(tr);
  return true;
}

type ActivateFootnote = (pos: number) => void;

let activateFootnoteAt: ActivateFootnote | null = null;

export function bindFootnoteActivate(next: ActivateFootnote | null) {
  activateFootnoteAt = next;
}

function activateAt(pos: number) {
  activateFootnoteAt?.(pos);
}

function specOf(decorations: readonly { readonly spec: FootnoteSpec }[]): FootnoteSpec {
  return decorations[0]?.spec ?? {};
}

function paintMark(mark: HTMLElement, label: string, chosen: boolean) {
  mark.className = chosen ? "fn-mark is-selected" : "fn-mark";
  mark.textContent = label;
  mark.setAttribute("aria-label", label === "" ? "Note" : `Note ${label}`);
}

function markDom(pos: number, label: string, chosen: boolean): HTMLElement {
  const host = document.createElement("span");
  host.setAttribute("data-footnote-pos", String(pos));
  host.setAttribute("data-testid", "footnote-mark");
  host.contentEditable = "false";
  const anchor = document.createElement("span");
  anchor.className = "fn-anchor";
  anchor.setAttribute("aria-hidden", "true");
  const mark = document.createElement("span");
  paintMark(mark, label, chosen);
  host.append(anchor, mark);
  return host;
}

function footnoteView({
  getPos,
  decorations,
  view,
}: {
  node: ProseNode;
  view: EditorView;
  getPos: () => number | undefined;
  decorations: readonly { readonly spec: FootnoteSpec }[];
}) {
  const host = markDom(0, "", false);

  const paint = (spec: FootnoteSpec) => {
    const pos = getPos();
    if (typeof pos === "number") host.setAttribute("data-footnote-pos", String(pos));
    const mark = host.querySelector(".fn-mark");
    if (!(mark instanceof HTMLElement)) return;
    let label = typeof spec.label === "string" ? spec.label : "";
    const ui = footnoteUiKey.getState(view.state) ?? idleUi;
    if (label === "" && typeof pos === "number") label = String(footnoteNumbers(view.state.doc, ui.draft).get(pos) ?? "");
    const chosen = spec.chosen === true || (typeof pos === "number" && ui.chosen === pos);
    paintMark(mark, label, chosen);
  };

  const onMouseDown = (event: MouseEvent) => {
    event.preventDefault();
  };
  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const pos = getPos();
    if (typeof pos !== "number") return;
    activateAt(pos);
  };

  host.addEventListener("mousedown", onMouseDown);
  host.addEventListener("click", onClick);
  paint(specOf(decorations));

  return {
    dom: host,
    update(current: ProseNode, outer: readonly { readonly spec: FootnoteSpec }[]) {
      if (current.type.name !== "footnote") return false;
      paint(specOf(outer));
      return true;
    },
    ignoreMutation() {
      return true;
    },
    destroy() {
      host.removeEventListener("mousedown", onMouseDown);
      host.removeEventListener("click", onClick);
    },
  };
}

function draftWidget(pos: number, label: string) {
  const host = markDom(pos, label, true);
  host.addEventListener("mousedown", (event) => event.preventDefault());
  return host;
}

function footnoteDecorations(state: EditorState): DecorationSet {
  const ui = footnoteUiKey.getState(state) ?? idleUi;
  const numbers = footnoteNumbers(state.doc, ui.draft);
  const found: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "footnote") return;
    const label = String(numbers.get(pos) ?? "");
    found.push(
      Decoration.node(pos, pos + node.nodeSize, {}, {
        key: `${label}:${ui.chosen === pos ? "on" : "off"}`,
        label,
        chosen: ui.chosen === pos,
      }),
    );
    return false;
  });
  if (ui.draft !== null && state.doc.nodeAt(ui.draft)?.type.name !== "footnote") {
    const label = String(numbers.get(ui.draft) ?? "");
    found.push(
      Decoration.widget(ui.draft, () => draftWidget(ui.draft as number, label), {
        side: -1,
        ignoreSelection: true,
        stopEvent: () => true,
        key: `draft:${label}`,
      }),
    );
  }
  return DecorationSet.create(state.doc, found);
}

function sameUi(left: FootnoteUi, right: FootnoteUi): boolean {
  return left.chosen === right.chosen && left.draft === right.draft;
}

/** Asks the marks to redraw a choice or a draft. The document is not changed. */
export function syncFootnoteUi(view: EditorView, ui: FootnoteUi) {
  const current = footnoteUiKey.getState(view.state) ?? idleUi;
  if (sameUi(current, ui)) return;
  view.dispatch(view.state.tr.setMeta(footnoteUiKey, ui).setMeta("addToHistory", false));
}

export const Footnote = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,
  marks: "",

  addAttributes() {
    return {
      text: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-footnote-text") ?? "",
        renderHTML: (attributes) => ({
          "data-footnote": "",
          "data-footnote-text": typeof attributes.text === "string" ? attributes.text : "",
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-footnote]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { contenteditable: "false" })];
  },

  addNodeView() {
    return footnoteView;
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: footnoteUiKey,
        state: {
          init: () => idleUi,
          apply(tr, value) {
            const meta = tr.getMeta(footnoteUiKey);
            return meta === undefined ? value : (meta as FootnoteUi);
          },
        },
        props: {
          decorations(state) {
            return footnoteDecorations(state);
          },
        },
      }),
    ];
  },
});
