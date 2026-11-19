/**
 * A reference to a statement.
 * It stores the id it points at and the form it is drawn in. It does not
 * store the number, the kind, or the name. The view reads those from the
 * index the host publishes.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { styleOf } from "../../numbering/index.ts";
import {
  readStatementTargets,
  type NameRun,
  type StatementTarget,
  type StatementTargets,
} from "./targets.ts";

export type StatementForm = "full" | "number" | "name";

/** `full` is the default. A value outside the three forms is stored as `full`. */
export function statementForm(value: unknown): StatementForm {
  if (value === "number" || value === "name" || value === "full") return value;
  return "full";
}

/**
 * The block cannot import the formula face.
 * The engine binds a drawer while it is mounted, and clears it when it leaves.
 * A view with nothing bound writes the source, so a test can read the name.
 */
export type FormulaPlace = (latex: string, host: HTMLElement, em: number) => void;

let placeFormula: FormulaPlace | null = null;
let openStatement: ((id: string, where: "current" | "new-tab") => void) | null = null;

export function bindReferenceFormula(draw: FormulaPlace | null): void {
  placeFormula = draw;
}

/** A click asks the host to open the target. The host binds this while it is mounted. */
export function bindOpenStatement(open: ((id: string, where: "current" | "new-tab") => void) | null): void {
  openStatement = open;
}

/** A comment link uses the same opener a reference click uses. */
export function openStatementTarget(id: string, where: "current" | "new-tab"): void {
  openStatement?.(id, where);
}

function fullText(target: StatementTarget): string {
  const word = styleOf("mathematics").statementLabel(target.kind);
  if (target.numeral === "") return word;
  return `${word} ${target.numeral}`;
}

/** An empty numeral has no number form, and an empty name has no name form. */
export function statementRefText(form: StatementForm, target: StatementTarget | undefined): string {
  if (!target) return "??";
  const full = fullText(target);
  if (form === "number") return target.numeral === "" ? full : target.numeral;
  if (form === "name") return target.name.length === 0 ? full : target.nameText;
  return full;
}

function labelKey(node: ProseNode, targets: StatementTargets): string {
  const id = typeof node.attrs.target === "string" ? node.attrs.target : "";
  const form = statementForm(node.attrs.form);
  const target = id === "" ? undefined : targets.get(id);
  if (!target) return `${form}\u0000${id}\u0000missing`;
  const runs = target.name.map((run) => ("text" in run ? `t:${run.text}` : `l:${run.latex}`)).join("\u0001");
  return `${form}\u0000${id}\u0000${target.kind}\u0000${target.numeral}\u0000${runs}`;
}

function specKey(decorations: readonly { readonly spec: { key?: unknown } }[]): string {
  for (const decoration of decorations) {
    if (typeof decoration.spec.key === "string") return decoration.spec.key;
  }
  return "";
}

function emOf(node: HTMLElement): number {
  const size = Number.parseFloat(getComputedStyle(node).fontSize);
  return Number.isFinite(size) && size > 0 ? size : 16;
}

function paintName(span: HTMLElement, runs: readonly NameRun[]) {
  const em = emOf(span);
  span.replaceChildren();
  for (const run of runs) {
    if ("text" in run) {
      span.append(document.createTextNode(run.text));
      continue;
    }
    if (!placeFormula) {
      span.append(document.createTextNode(run.latex));
      continue;
    }
    const host = document.createElement("span");
    span.append(host);
    placeFormula(run.latex, host, em);
  }
}

function paintReference(span: HTMLElement, node: ProseNode, targets: StatementTargets) {
  const id = typeof node.attrs.target === "string" ? node.attrs.target : "";
  const form = statementForm(node.attrs.form);
  span.setAttribute("data-statement-ref", id);
  span.setAttribute("data-form", form);
  span.contentEditable = "false";
  const target = id === "" ? undefined : targets.get(id);
  if (!target) {
    span.setAttribute("data-missing", "");
    span.textContent = "??";
    return;
  }
  span.removeAttribute("data-missing");
  if (form === "name" && target.name.length > 0) {
    paintName(span, target.name);
    return;
  }
  span.textContent = statementRefText(form, target);
}

/**
 * The label is not part of the document.
 * Publishing the index does not change the node, so the view is asked to
 * draw again only when this decoration's key changes.
 */
function referenceDecorations(state: Parameters<typeof readStatementTargets>[0]): DecorationSet {
  const targets = readStatementTargets(state);
  const found: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "statementRef") return;
    found.push(Decoration.node(pos, pos + node.nodeSize, {}, { key: labelKey(node, targets) }));
    return false;
  });
  return DecorationSet.create(state.doc, found);
}

const referenceLabelKey = new PluginKey("statementRefLabel");

function referenceLabelPlugin(): Plugin {
  return new Plugin({
    key: referenceLabelKey,
    props: {
      decorations(state) {
        return referenceDecorations(state);
      },
    },
  });
}

function referenceView({
  node,
  view,
  decorations,
}: {
  node: ProseNode;
  view: EditorView;
  decorations: readonly { readonly spec: { key?: unknown } }[];
}) {
  const span = document.createElement("span");
  let shown: string | null = null;

  const paint = (current: ProseNode, key: string) => {
    const targets = readStatementTargets(view.state);
    const mark = key || labelKey(current, targets);
    if (shown !== null && mark === shown) return;
    paintReference(span, current, targets);
    shown = mark;
  };

  /** Command opens another tab. Control is left as an ordinary click. The editor still selects the atom, so the event is not taken from it. */
  const onClick = (event: MouseEvent) => {
    if (!openStatement) return;
    const id = span.getAttribute("data-statement-ref") ?? "";
    openStatement(id, event.metaKey ? "new-tab" : "current");
  };

  span.addEventListener("click", onClick);
  paint(node, specKey(decorations));

  return {
    dom: span,
    update(current: ProseNode, outer: readonly { readonly spec: { key?: unknown } }[]) {
      if (current.type.name !== "statementRef") return false;
      paint(current, specKey(outer));
      return true;
    },
    /** The drawing replaces nodes inside the atom. That replacement is not an edit. */
    ignoreMutation() {
      return true;
    },
    destroy() {
      span.removeEventListener("click", onClick);
    },
  };
}

export const StatementRef = Node.create({
  name: "statementRef",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      target: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-statement-ref") ?? "",
        renderHTML: (attributes) => ({
          "data-statement-ref": typeof attributes.target === "string" ? attributes.target : "",
        }),
      },
      form: {
        default: "full",
        parseHTML: (element) => statementForm(element.getAttribute("data-form")),
        renderHTML: (attributes) => {
          const form = statementForm(attributes.form);
          if (form === "full") return {};
          return { "data-form": form };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-statement-ref]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return referenceView;
  },

  addProseMirrorPlugins() {
    return [referenceLabelPlugin()];
  },
});
