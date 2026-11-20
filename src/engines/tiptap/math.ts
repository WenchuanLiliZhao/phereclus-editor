/**
 * Inline and block formulas.
 * The mathematics extension draws a formula and does not edit one. The source
 * field, the preview, and the insertion live here. A preview is a decoration,
 * not a step in the document, so it is not saved and it is not undone.
 */

import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { InputRule } from "@tiptap/core";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import { Fragment, Slice, type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { drawFormula, formulaReads, type FormulaDrawing } from "./math-face.ts";

export const PLACEHOLDER = "Formula";
export const UNREADABLE = "This formula cannot be read.";

const previewKey = new PluginKey<Preview | null>("mathPreview");

type Preview = { pos: number; latex: string };

type PreviewMeta = { pos: number; latex: string } | { clear: true };

let openMath: ((pos: number) => void) | null = null;

export function bindMathOpen(next: ((pos: number) => void) | null) {
  openMath = next;
}

export function isMathName(name: string): name is "inlineMath" | "blockMath" {
  return name === "inlineMath" || name === "blockMath";
}

function isMath(node: ProseNode | null | undefined): node is ProseNode {
  return node != null && isMathName(node.type.name);
}

/** Whether the formula face can read `latex`. An empty string is not a failure. */
export function latexRenders(latex: string, displayMode: boolean): boolean {
  return formulaReads(latex, displayMode);
}

function showPlaceholder(target: HTMLElement) {
  target.replaceChildren(document.createTextNode(PLACEHOLDER));
  target.dataset.empty = "true";
}

const tickets = new WeakMap<HTMLElement, number>();

function readingWidth(target: HTMLElement): number | null {
  const reading = target.closest(".ProseMirror");
  if (!(reading instanceof HTMLElement) || !reading.isConnected) return null;
  return reading.clientWidth > 0 ? reading.clientWidth : null;
}

function readingEm(target: HTMLElement): number {
  const parent = target.parentElement;
  const size = parent ? Number.parseFloat(getComputedStyle(parent).fontSize) : Number.NaN;
  return Number.isFinite(size) && size > 0 ? size : 16;
}

function kept(wrapper: HTMLElement, target: HTMLElement): boolean {
  return target.childNodes.length > 0 && wrapper.dataset.empty !== "true";
}

function paint(wrapper: HTMLElement, target: HTMLElement, latex: string, displayMode: boolean, preview: boolean) {
  if (latex.trim() === "") {
    tickets.set(wrapper, (tickets.get(wrapper) ?? 0) + 1);
    showPlaceholder(target);
    wrapper.dataset.empty = "true";
    return;
  }
  const mine = (tickets.get(wrapper) ?? 0) + 1;
  tickets.set(wrapper, mine);
  const place = (drawing: FormulaDrawing) => {
    if (tickets.get(wrapper) !== mine) return;
    const showError = !preview && drawing.ok && drawing.failed;
    if (!drawing.ok || (drawing.failed && !showError)) {
      if (preview && kept(wrapper, target)) return;
      showPlaceholder(target);
      wrapper.dataset.empty = "true";
      return;
    }
    target.replaceChildren(drawing.node);
    delete wrapper.dataset.empty;
  };
  drawFormula(latex, displayMode, readingWidth(target), readingEm(target), place);
}

/** Draw the formulas under `root` again. A change of macros does not change the node, so the view does not draw them itself. */
export function repaintFormulas(root: ParentNode): void {
  const nodes = root.querySelectorAll(".tiptap-mathematics-render");
  for (let index = 0; index < nodes.length; index += 1) {
    const wrapper = nodes.item(index);
    if (!(wrapper instanceof HTMLElement)) continue;
    const display = wrapper.dataset.type === "block-math";
    const found = display ? wrapper.querySelector(".block-math-inner") : wrapper;
    if (!(found instanceof HTMLElement)) continue;
    paint(wrapper, found, wrapper.getAttribute("data-latex") ?? "", display, false);
  }
}

function previewOf(decorations: readonly { spec: { latex?: unknown } }[]): string | null {
  for (const decoration of decorations) {
    if (typeof decoration.spec.latex === "string") return decoration.spec.latex;
  }
  return null;
}

function blockSelected(decorations: readonly { spec: { blockSelected?: unknown } }[]): boolean {
  return decorations.some((decoration) => decoration.spec.blockSelected === true);
}

function mathView(displayMode: boolean) {
  return ({
    node,
    decorations,
    getPos,
    editor,
  }: {
    node: ProseNode;
    decorations: readonly { spec: { latex?: unknown } }[];
    getPos: () => number | undefined;
    editor: { isEditable: boolean };
  }) => {
    const wrapper = document.createElement(displayMode ? "div" : "span");
    wrapper.className = "tiptap-mathematics-render";
    if (editor.isEditable) wrapper.classList.add("tiptap-mathematics-render--editable");
    wrapper.dataset.type = displayMode ? "block-math" : "inline-math";
    const target = displayMode ? document.createElement("div") : wrapper;
    const slot = displayMode ? document.createElement("div") : null;
    if (displayMode && slot) {
      target.className = "block-math-inner";
      slot.dataset.mathSlot = "";
      slot.contentEditable = "false";
      wrapper.append(target, slot);
    }

    const draw = (current: ProseNode, outer: readonly { spec: { latex?: unknown; blockSelected?: unknown } }[]) => {
      const preview = previewOf(outer);
      const stored = typeof current.attrs.latex === "string" ? current.attrs.latex : "";
      wrapper.setAttribute("data-latex", stored);
      wrapper.classList.toggle("block-selected", blockSelected(outer));
      if (preview !== null) paint(wrapper, target, preview, displayMode, true);
      else paint(wrapper, target, stored, displayMode, false);
    };

    const onClick = (event: Event) => {
      if (slot && event.target instanceof Node && slot.contains(event.target)) return;
      const pos = getPos();
      if (pos == null || !openMath) return;
      event.preventDefault();
      event.stopPropagation();
      openMath(pos);
    };
    wrapper.addEventListener("click", onClick);
    draw(node, decorations);

    return {
      dom: wrapper,
      update(current: ProseNode, outer: readonly { spec: { latex?: unknown; blockSelected?: unknown } }[]) {
        if (current.type.name !== node.type.name) return false;
        draw(current, outer);
        return true;
      },
      stopEvent(event: Event) {
        const target = event.target;
        return slot !== null && target instanceof Node && slot.contains(target);
      },
      /* The drawing and its padding change while the formula stays the same, so no change
         inside the formula is an edit. A selection inside the source field is not the editor's. */
      ignoreMutation(mutation: { type: string; target: Node }) {
        if (mutation.type !== "selection") return true;
        return slot !== null && slot.contains(mutation.target);
      },
      destroy() {
        wrapper.removeEventListener("click", onClick);
      },
    };
  };
}

function mapPreview(tr: Transaction, value: Preview | null): Preview | null {
  if (!value) return null;
  const mapped = tr.mapping.mapResult(value.pos, 1);
  if (mapped.deleted) return null;
  const node = tr.doc.nodeAt(mapped.pos);
  if (!isMath(node)) return null;
  return { pos: mapped.pos, latex: value.latex };
}

const previewPlugin = new Plugin<Preview | null>({
  key: previewKey,
  state: {
    init: () => null,
    apply(tr, value) {
      const meta = tr.getMeta(previewKey) as PreviewMeta | undefined;
      if (meta && "clear" in meta) return null;
      if (meta && "latex" in meta) {
        const node = tr.doc.nodeAt(meta.pos);
        if (!isMath(node)) return null;
        return { pos: meta.pos, latex: meta.latex };
      }
      if (!value) return null;
      if (!tr.docChanged && tr.mapping.maps.length === 0) return value;
      return mapPreview(tr, value);
    },
  },
  props: {
    decorations(state) {
      const preview = previewKey.getState(state);
      if (!preview) return null;
      const node = state.doc.nodeAt(preview.pos);
      if (!isMath(node)) return null;
      return DecorationSet.create(state.doc, [
        Decoration.node(preview.pos, preview.pos + node.nodeSize, {}, { latex: preview.latex }),
      ]);
    },
  },
});

export const MathPreview = Extension.create({
  name: "mathPreview",
  addProseMirrorPlugins() {
    return [previewPlugin];
  },
});

/* The extension still accepts KaTeX options. This view draws with the formula face, so those options are not used. */
const katexInline = { throwOnError: false, displayMode: false };
const katexBlock = { throwOnError: false, displayMode: true };

export const InlineMathNode = InlineMath.extend({
  addOptions() {
    return { ...this.parent?.(), katexOptions: katexInline };
  },
  addNodeView() {
    return mathView(false);
  },
});

export const BlockMathNode = BlockMath.extend({
  addOptions() {
    return { ...this.parent?.(), katexOptions: katexBlock };
  },
  addInputRules() {
    const rules = this.parent?.() ?? [];
    return rules.map(
      (rule) =>
        new InputRule({
          find: rule.find,
          undoable: rule.undoable,
          handler: (props) => {
            const parentName = props.state.doc.resolve(props.range.from).parent.type.name;
            if (parentName === "statementName" || parentName === "environmentHead") return null;
            return rule.handler(props);
          },
        }),
    );
  },
  addNodeView() {
    return mathView(true);
  },
});

function continuation(state: EditorState): { pos: number; opens: boolean } | null {
  const selection = state.selection;
  if (!(selection instanceof TextSelection) || !selection.empty) return null;
  const at = selection.$from;
  if (at.parent.type.name !== "paragraph" || at.parentOffset !== 0 || at.depth < 1) return null;
  const index = at.index(at.depth - 1);
  if (index < 1) return null;
  const previous = at.node(at.depth - 1).child(index - 1);
  if (previous.type.name !== "blockMath") return null;
  return { pos: at.before(), opens: at.parent.attrs.opens === true };
}

function setOpens(editor: Editor, opens: boolean): boolean {
  const found = continuation(editor.state);
  if (!found || found.opens === opens) return false;
  const tr = closeHistory(editor.state.tr);
  const node = tr.doc.nodeAt(found.pos);
  if (!node || node.type.name !== "paragraph") return false;
  tr.setNodeMarkup(found.pos, undefined, { ...node.attrs, opens });
  editor.view.dispatch(tr);
  return true;
}

function selectFormula(editor: Editor): boolean {
  const found = continuation(editor.state);
  if (!found || found.opens) return false;
  const before = editor.state.doc.resolve(found.pos).nodeBefore;
  if (!before || before.type.name !== "blockMath") return false;
  const at = found.pos - before.nodeSize;
  const tr = editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at));
  editor.view.dispatch(tr);
  return true;
}

/* A selected block formula that ends its container has no line below it inside
   that container. ArrowDown makes that line, a continuation, as the page keeps a
   paragraph after a block that ends it. Where a block follows, the key is left
   to the default motion. */
function continueBelow(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection) || selection.node.type.name !== "blockMath") return false;
  const $end = editor.state.doc.resolve(selection.to);
  if ($end.nodeAfter) return false;
  const paragraph = editor.schema.nodes.paragraph;
  if (!paragraph) return false;
  const index = $end.index();
  if (!$end.parent.canReplaceWith(index, index, paragraph)) return false;
  let tr = editor.state.tr.insert(selection.to, paragraph.create({ opens: false }));
  tr = tr.setSelection(TextSelection.create(tr.doc, selection.to + 1));
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

/* Enter and Backspace run before the keymap that splits a block and joins backward.
   The dispatch is direct: commands.command dispatches even when a command returns
   false, and that would take Enter from the keymap. Backspace on a continuation
   selects the formula, so joinBackward does not delete that atom. ProseMirror
   does not call a keymap while an input method is composing. */
export const ParagraphOpens = Extension.create({
  name: "paragraphOpens",
  priority: 1100,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          opens: {
            default: false,
            parseHTML: (element) => element.getAttribute("data-opens") === "true",
            renderHTML: (attributes) => (attributes.opens ? { "data-opens": "true" } : {}),
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const found = continuation(this.editor.state);
        if (!found || found.opens) return false;
        return setOpens(this.editor, true);
      },
      Backspace: () => {
        const found = continuation(this.editor.state);
        if (!found) return false;
        if (found.opens) return setOpens(this.editor, false);
        return selectFormula(this.editor);
      },
      ArrowDown: () => continueBelow(this.editor),
    };
  },
});

export function showPreview(view: EditorView, pos: number, latex: string) {
  const tr = view.state.tr.setMeta(previewKey, { pos, latex }).setMeta("addToHistory", false);
  view.dispatch(tr);
}

export function clearPreview(view: EditorView) {
  if (!previewKey.getState(view.state)) return;
  const tr = view.state.tr.setMeta(previewKey, { clear: true }).setMeta("addToHistory", false);
  view.dispatch(tr);
}

function holds(tr: Transaction): boolean {
  try {
    tr.doc.check();
    return true;
  } catch {
    return false;
  }
}

function selectedNode(tr: Transaction, pos: number): Transaction | null {
  if (!tr.doc.nodeAt(pos)) return null;
  return tr.setSelection(NodeSelection.create(tr.doc, pos));
}

function inlineTransaction(state: EditorState, type: NodeType, range?: { from: number; to: number }): Transaction | null {
  const selection = state.selection;
  if (!range && selection instanceof NodeSelection) {
    const pos = selection.to;
    const tr = selectedNode(state.tr.insert(pos, type.create({ latex: "" })), pos);
    return tr && holds(tr) ? tr : null;
  }
  const from = range?.from ?? selection.from;
  const to = range?.to ?? selection.to;
  const same = range != null || selection.$from.sameParent(selection.$to);
  if (!same) return null;
  const latex = range != null || from === to ? "" : state.doc.textBetween(from, to, "\n");
  const tr = selectedNode(state.tr.replaceWith(from, to, type.create({ latex })), from);
  return tr && holds(tr) ? tr : null;
}

/* A paragraph that already followed the formula was its own paragraph, so it opens. */
function openParagraphAfter(tr: Transaction, formulaPos: number): Transaction {
  const formula = tr.doc.nodeAt(formulaPos);
  if (!formula) return tr;
  const nextPos = formulaPos + formula.nodeSize;
  const next = tr.doc.nodeAt(nextPos);
  if (next?.type.name !== "paragraph") return tr;
  return tr.setNodeMarkup(nextPos, undefined, { ...next.attrs, opens: true });
}

function blockTransaction(state: EditorState, type: NodeType, range?: { from: number; to: number }): Transaction | null {
  const selection = state.selection;
  if (!range && selection instanceof NodeSelection) {
    const pos = selection.to;
    const tr = selectedNode(openParagraphAfter(state.tr.insert(pos, type.create({ latex: "" })), pos), pos);
    return tr && holds(tr) ? tr : null;
  }

  let latex = "";
  let tr = state.tr;
  if (range) tr = tr.delete(range.from, range.to);
  else if (!selection.empty) {
    if (!selection.$from.sameParent(selection.$to)) return null;
    latex = state.doc.textBetween(selection.from, selection.to, "\n");
    tr = tr.delete(selection.from, selection.to);
  }

  const at = tr.selection.$from;
  const parent = at.parent;
  if (!parent.isTextblock) return null;
  const node = type.create({ latex });
  const start = at.before();
  const end = at.after();
  const left = parent.cut(0, at.parentOffset);
  const right = parent.cut(at.parentOffset);
  const parts: ProseNode[] = [];
  if (left.content.size > 0) parts.push(parent.type.create(parent.attrs, left.content));
  parts.push(node);
  if (right.content.size > 0) {
    /* Text on both sides: the part after the formula is a continuation, even when the split paragraph was a new one. */
    const attrs =
      left.content.size > 0 && parent.type.name === "paragraph"
        ? { ...parent.attrs, opens: false }
        : parent.attrs;
    parts.push(parent.type.create(attrs, right.content));
  }

  let pos = start;
  if (left.content.size > 0) pos += parent.type.create(parent.attrs, left.content).nodeSize;
  try {
    tr.doc.replace(start, end, new Slice(Fragment.from(parts), 0, 0)).check();
  } catch {
    const fallback = selectedNode(tr.insert(end, node), end);
    return fallback && holds(fallback) ? fallback : null;
  }
  const replacedHost = left.content.size === 0 && right.content.size === 0;
  let next = tr.replaceWith(start, end, Fragment.from(parts));
  if (replacedHost) next = openParagraphAfter(next, pos);
  const replaced = selectedNode(next, pos);
  return replaced && holds(replaced) ? replaced : null;
}

export type MathKind = "inlineMath" | "blockMath";

/** Inserts a formula and selects it. Returns its position, or null when the schema refuses. */
export function insertMath(editor: Editor, kind: MathKind, range?: { from: number; to: number }): number | null {
  const type = editor.state.schema.nodes[kind];
  if (!type) return null;
  const tr = kind === "inlineMath" ? inlineTransaction(editor.state, type, range) : blockTransaction(editor.state, type, range);
  if (!tr) return null;
  editor.view.dispatch(tr);
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection && selection.node.type.name === kind) return selection.from;
  return null;
}

export function previewAt(state: EditorState): Preview | null {
  return previewKey.getState(state) ?? null;
}

export type MathLeave = "stay" | "after" | "select" | "sentence";

/**
 * Writes the source into the formula. Space at either end is dropped.
 * What remains is stored, and an empty source is stored as an empty formula.
 * The formula is the region or the block that was created, so clearing it
 * does not remove it. The selection is a separate choice. `stay` leaves it.
 * `after` puts the caret after the formula. `select` selects the formula.
 * `sentence` puts the caret in the continuation after a block formula, the
 * sentence that follows it, and not in a paragraph that opens.
 */
export function commitMath(editor: Editor, source: string, place: MathLeave) {
  const preview = previewKey.getState(editor.state);
  if (!preview) return;
  const node = editor.state.doc.nodeAt(preview.pos);
  if (!isMath(node)) return;
  const pos = preview.pos;
  let tr = closeHistory(editor.state.tr).setMeta(previewKey, { clear: true });
  tr = tr.setNodeMarkup(pos, undefined, { ...node.attrs, latex: source.trim() });
  if (place === "after") tr = placeCaret(tr, pos, node);
  if (place === "sentence") tr = sentenceAfter(tr, pos, node);
  if (place === "select") tr = tr.setSelection(NodeSelection.create(tr.doc, pos));
  editor.view.dispatch(tr);
  if (place !== "stay") editor.view.focus();
}

function placeCaret(tr: Transaction, pos: number, node: ProseNode): Transaction {
  const end = pos + node.nodeSize;
  if (node.type.name === "inlineMath") {
    return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(end, tr.doc.content.size)), 1));
  }
  const $end = tr.doc.resolve(end);
  if ($end.nodeAfter?.isTextblock) return tr.setSelection(TextSelection.create(tr.doc, end + 1));
  const paragraph = tr.doc.type.schema.nodes.paragraph;
  if (!paragraph) return tr.setSelection(TextSelection.near($end, 1));
  tr = tr.insert(end, paragraph.create());
  return tr.setSelection(TextSelection.create(tr.doc, end + 1));
}

/* The line after a block formula is the sentence that continues its paragraph.
   A continuation that is already there is used. An empty paragraph that opens
   becomes that continuation. A paragraph that opens and has text stays, and an
   empty continuation is placed before it. Where nothing follows, the continuation
   is added. */
function sentenceAfter(tr: Transaction, pos: number, node: ProseNode): Transaction {
  if (node.type.name !== "blockMath") return placeCaret(tr, pos, node);
  const end = pos + node.nodeSize;
  const $end = tr.doc.resolve(end);
  const next = $end.nodeAfter;
  const paragraph = tr.doc.type.schema.nodes.paragraph;
  let nextTr = tr;
  if (!paragraph) {
    nextTr = tr.setSelection(TextSelection.near($end, 1));
  } else if (next?.type.name === "paragraph" && next.attrs.opens !== true) {
    nextTr = tr.setSelection(TextSelection.create(tr.doc, end + 1));
  } else if (next?.type.name === "paragraph" && next.content.size === 0) {
    nextTr = tr.setNodeMarkup(end, undefined, { ...next.attrs, opens: false });
    nextTr = nextTr.setSelection(TextSelection.create(nextTr.doc, end + 1));
  } else if ($end.parent.canReplaceWith($end.index(), $end.index(), paragraph)) {
    nextTr = tr.insert(end, paragraph.create({ opens: false }));
    nextTr = nextTr.setSelection(TextSelection.create(nextTr.doc, end + 1));
  } else if (next?.isTextblock) {
    nextTr = tr.setSelection(TextSelection.create(tr.doc, end + 1));
  } else {
    nextTr = tr.setSelection(TextSelection.near($end, 1));
  }
  return nextTr.scrollIntoView();
}

/**
 * The mark is the last character of the text node before the caret.
 * An inline atom occupies a position and adds nothing to the block's text,
 * so that character is one before the caret, not an index into the block's text.
 */
function markAtEnd(state: EditorState, mark: string): { from: number; to: number; text: string } | null {
  const at = state.selection.$from;
  if (!at.parent.isTextblock || at.parentOffset !== at.parent.content.size) return null;
  if (inCode(state)) return null;
  const before = at.nodeBefore;
  if (!before?.isText) return null;
  const text = before.text;
  if (text === undefined || !text.endsWith(mark)) return null;
  return { from: at.pos - 1, to: at.end(), text };
}

export function slashRange(state: EditorState): { from: number; to: number } | null {
  const found = markAtEnd(state, "/");
  if (!found) return null;
  return { from: found.from, to: found.to };
}

export function atRange(state: EditorState): { from: number; to: number } | null {
  if (!state.selection.empty) return null;
  const parentName = state.selection.$from.parent.type.name;
  if (parentName === "statementName" || parentName === "environmentHead") return null;
  const found = markAtEnd(state, "@");
  if (!found) return null;
  const text = found.text;
  if (text.length > 1) {
    if (text[text.length - 2] !== " ") return null;
    return { from: found.from, to: found.to };
  }
  const earlier = state.doc.resolve(found.from).nodeBefore;
  if (earlier && !(earlier.isText && earlier.text?.endsWith(" "))) return null;
  return { from: found.from, to: found.to };
}

function inCode(state: EditorState): boolean {
  const at = state.selection.$from;
  if (at.parent.type.spec.code) return true;
  for (let depth = at.depth; depth > 0; depth -= 1) {
    if (at.node(depth).type.spec.code) return true;
  }
  return at.marks().some((mark) => mark.type.name === "code");
}
