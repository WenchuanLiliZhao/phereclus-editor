/**
 * A reference to a page of the notebook.
 * It stores the id of the page and the form it is drawn in. It does not
 * store the number, the level, or the title. The view reads those from the
 * index the host publishes.
 */

import { mergeAttributes, Node } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { statementForm, type StatementForm } from "../statement/reference.ts";
import { pageHead, pageTargetsPlugin, readPageTargets, type PageTarget, type PageTargets } from "./targets.ts";
import "../reference-ink.scss";

export type PageForm = StatementForm;

/** `full` is the default. A value outside the three forms is read as `full`. */
export const pageForm: (value: unknown) => PageForm = statementForm;

let openPage: ((id: string, where: "current" | "new-tab") => void) | null = null;

/** A click asks the host to open the page. The host binds this while it is mounted. */
export function bindOpenPage(open: ((id: string, where: "current" | "new-tab") => void) | null): void {
  openPage = open;
}

/**
 * The full form is the level word and the number, and the title when the page has no number.
 * The number form of a page with no number is the full form. The name form is the title.
 */
export function pageRefText(form: PageForm, target: PageTarget | undefined): string {
  if (!target) return "??";
  if (form === "number") return target.numeral === "" ? pageHead(target) : target.numeral;
  if (form === "name") return target.title;
  return pageHead(target);
}

function targetOf(node: ProseNode): string {
  return typeof node.attrs.target === "string" ? node.attrs.target : "";
}

function labelKey(node: ProseNode, targets: PageTargets): string {
  const id = targetOf(node);
  const form = pageForm(node.attrs.form);
  const target = id === "" ? undefined : targets.get(id);
  if (!target) return `${form}\u0000${id}\u0000missing`;
  return `${form}\u0000${id}\u0000${target.word}\u0000${target.numeral}\u0000${target.title}`;
}

function specKey(decorations: readonly { readonly spec: { key?: unknown } }[]): string {
  for (const decoration of decorations) {
    if (typeof decoration.spec.key === "string") return decoration.spec.key;
  }
  return "";
}

function paintReference(span: HTMLElement, node: ProseNode, targets: PageTargets) {
  const id = targetOf(node);
  const form = pageForm(node.attrs.form);
  span.setAttribute("data-page-ref", id);
  span.setAttribute("data-form", form);
  span.contentEditable = "false";
  const target = id === "" ? undefined : targets.get(id);
  if (target) span.removeAttribute("data-missing");
  else span.setAttribute("data-missing", "");
  span.textContent = pageRefText(form, target);
}

/**
 * The label is not part of the document.
 * Publishing the index does not change the node, so the view is asked to
 * draw again only when this decoration's key changes.
 */
function referenceDecorations(state: EditorState): DecorationSet {
  const targets = readPageTargets(state);
  const found: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "pageRef") return;
    found.push(Decoration.node(pos, pos + node.nodeSize, {}, { key: labelKey(node, targets) }));
    return false;
  });
  return DecorationSet.create(state.doc, found);
}

const referenceLabelKey = new PluginKey("pageRefLabel");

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
    const targets = readPageTargets(view.state);
    const mark = key || labelKey(current, targets);
    if (shown !== null && mark === shown) return;
    paintReference(span, current, targets);
    shown = mark;
  };

  /** Command opens another tab. The editor still selects the atom, so the event is not taken from it. */
  const onClick = (event: MouseEvent) => {
    if (!openPage) return;
    const id = span.getAttribute("data-page-ref") ?? "";
    if (id === "" || span.hasAttribute("data-missing")) return;
    openPage(id, event.metaKey ? "new-tab" : "current");
  };

  span.addEventListener("click", onClick);
  paint(node, specKey(decorations));

  return {
    dom: span,
    update(current: ProseNode, outer: readonly { readonly spec: { key?: unknown } }[]) {
      if (current.type.name !== "pageRef") return false;
      paint(current, specKey(outer));
      return true;
    },
    ignoreMutation() {
      return true;
    },
    destroy() {
      span.removeEventListener("click", onClick);
    },
  };
}

export const PageRef = Node.create({
  name: "pageRef",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      target: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-page-ref") ?? "",
        renderHTML: (attributes) => ({
          "data-page-ref": typeof attributes.target === "string" ? attributes.target : "",
        }),
      },
      form: {
        default: "full",
        parseHTML: (element) => pageForm(element.getAttribute("data-form")),
        renderHTML: (attributes) => {
          const form = pageForm(attributes.form);
          if (form === "full") return {};
          return { "data-form": form };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-page-ref]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return referenceView;
  },

  addProseMirrorPlugins() {
    return [pageTargetsPlugin(), referenceLabelPlugin()];
  },
});

export const spec = {
  name: "pageRef",
  extension: PageRef,
  editorExtension: PageRef,
};
