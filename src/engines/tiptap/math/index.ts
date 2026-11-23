/**
 * Inline and block formulas.
 * The mathematics extension draws a formula and does not edit one.
 */

import { InputRule, type Editor } from "@tiptap/core";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { inlineFieldAt } from "../inline/index.ts";
import { readingWidth } from "../shared/dom.ts";
import { drawFormula, formulaReads, type FormulaDrawing } from "./face.ts";

export const PLACEHOLDER = "Formula";
export const UNREADABLE = "This formula cannot be read.";


const openMath = new WeakMap<Editor, (pos: number) => void>();

/** The click on a formula opens the source in the editor that drew it. */
export function bindMathOpen(editor: Editor, next: ((pos: number) => void) | null) {
  if (next === null) openMath.delete(editor);
  else openMath.set(editor, next);
}

export function isMathName(name: string): name is "inlineMath" | "blockMath" {
  return name === "inlineMath" || name === "blockMath";
}

export function isMath(node: ProseNode | null | undefined): node is ProseNode {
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
    editor: Editor;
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
      const open = openMath.get(editor);
      if (pos == null || !open) return;
      event.preventDefault();
      event.stopPropagation();
      open(pos);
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
            if (inlineFieldAt(props.state.doc.resolve(props.range.from)) !== null) return null;
            return rule.handler(props);
          },
        }),
    );
  },
  addNodeView() {
    return mathView(true);
  },
});
