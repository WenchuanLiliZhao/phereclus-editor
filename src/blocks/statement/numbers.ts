/**
 * The numerals a host publishes for the statements in one editor.
 * The map is not part of the document, and it is not an undo step.
 * The same plugin draws the head at the start of each name.
 * A click on the head opens the panel through the bound slot. It does not
 * place the caret in the name. The block does not import the engine.
 */

import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { StatementKind } from "../../numbering/index.ts";
import { styleOf } from "../../numbering/index.ts";

const emptyNumbers: ReadonlyMap<string, string> = new Map();

export const statementNumbersKey = new PluginKey<ReadonlyMap<string, string>>("statementNumbers");

let openStatementPanel: ((view: EditorView, statementPos: number) => void) | null = null;

/**
 * The host binds the opener while its panel is mounted, and clears it on unmount.
 * `statementPos` is the statement node. The block does not import the engine.
 */
export function bindStatementPanel(open: ((view: EditorView, statementPos: number) => void) | null): void {
  openStatementPanel = open;
}

function statementAtHead(view: EditorView, head: HTMLElement): number | null {
  const name = head.parentElement;
  if (!(name instanceof HTMLElement)) return null;
  const pos = view.posAtDOM(name, 0);
  const at = view.state.doc.resolve(pos);
  for (let depth = at.depth; depth > 0; depth -= 1) {
    if (at.node(depth).type.name === "statement") return at.before(depth);
  }
  // A position on the boundary before the statement is not inside it.
  if (at.nodeAfter?.type.name === "statement") return pos;
  return null;
}

function sameNumbers(left: ReadonlyMap<string, string>, right: ReadonlyMap<string, string>): boolean {
  if (left.size !== right.size) return false;
  for (const [id, numeral] of left) {
    if (right.get(id) !== numeral) return false;
  }
  return true;
}

function isKind(value: unknown): value is StatementKind {
  return value === "theorem" || value === "definition" || value === "lemma";
}

function caretInName(state: EditorState, namePos: number): boolean {
  const selection = state.selection;
  if (!selection.empty) return false;
  const at = selection.$from;
  return at.parent.type.name === "statementName" && at.before() === namePos;
}

function headDecorations(state: EditorState): DecorationSet {
  const numbers = statementNumbersKey.getState(state) ?? emptyNumbers;
  const decorations: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "statement") return;
    const name = node.firstChild;
    if (!name || name.type.name !== "statementName") return;
    const namePos = pos + 1;
    const kind = node.attrs.kind;
    const id = typeof node.attrs.id === "string" ? node.attrs.id : "";
    const label = isKind(kind) ? styleOf("mathematics").statementLabel(kind) : "";
    const numeral = id === "" ? undefined : numbers.get(id);
    const text = numeral ? `${label} ${numeral}` : label;
    decorations.push(
      Decoration.widget(
        namePos + 1,
        () => {
          const head = document.createElement("span");
          head.dataset.testid = "statement-head";
          head.setAttribute("contenteditable", "false");
          head.textContent = text;
          return head;
        },
        { side: -1, ignoreSelection: true, key: `${id}:${text}` },
      ),
    );
    if (name.content.size === 0) {
      const attrs: Record<string, string> = { "data-empty": "true" };
      if (caretInName(state, namePos)) attrs["data-caret"] = "true";
      decorations.push(Decoration.node(namePos, namePos + name.nodeSize, attrs));
    }
  });
  return DecorationSet.create(state.doc, decorations);
}

/** The plugin that holds the host's numerals and draws the heads. It is added only on the editor extension. */
export function statementNumbersPlugin(): Plugin<ReadonlyMap<string, string>> {
  return new Plugin({
    key: statementNumbersKey,
    state: {
      init: () => emptyNumbers,
      apply(tr, value) {
        const meta = tr.getMeta(statementNumbersKey);
        if (meta instanceof Map) return meta;
        return value;
      },
    },
    props: {
      decorations(state) {
        return headDecorations(state);
      },
      handleDOMEvents: {
        mousedown(view, event) {
          const raw = event.target;
          const element = raw instanceof Element ? raw : raw instanceof Node ? raw.parentElement : null;
          if (!(element instanceof HTMLElement)) return false;
          const head = element.closest("[data-testid='statement-head']");
          if (!(head instanceof HTMLElement)) return false;
          // The press is taken here, so the caret does not move into the name.
          event.preventDefault();
          const statementPos = statementAtHead(view, head);
          if (statementPos !== null) openStatementPanel?.(view, statementPos);
          return true;
        },
      },
    },
  });
}

/** The numerals last published, or an empty map when the plugin is absent. */
export function readStatementNumbers(state: EditorState): ReadonlyMap<string, string> {
  return statementNumbersKey.getState(state) ?? emptyNumbers;
}

/**
 * Store `numbers` for the heads and dispatch one transaction.
 * An unchanged map is left as it is.
 */
export function publishStatementNumbers(editor: Editor, numbers: ReadonlyMap<string, string>): void {
  if (editor.isDestroyed) return;
  const current = readStatementNumbers(editor.state);
  if (sameNumbers(current, numbers)) return;
  const stored = new Map(numbers);
  editor.view.dispatch(editor.state.tr.setMeta(statementNumbersKey, stored).setMeta("addToHistory", false));
}
