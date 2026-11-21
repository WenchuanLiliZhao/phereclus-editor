/**
 * Ordered and bullet lists.
 * An ordered list keeps a label, a face, and a start, and an item may replace its own mark.
 * A bullet list keeps none of these. Typing a marker wraps the line, as `1. ` does.
 */

import { InputRule, type Editor } from "@tiptap/core";
import { BulletList as BulletListBase, ListItem as ListItemBase, OrderedList as OrderedListBase } from "@tiptap/extension-list";
import { Fragment, Slice, type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { canJoin, findWrapping } from "@tiptap/pm/transform";
import { labelFromListType, levelAt, listLabels, parenLabel } from "../../notation/lists.ts";

type Marker = { template: string; start: number };

function textAttr(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function fontAttr(value: unknown): string | null {
  if (value === "upright" || value === "bold" || value === "italic") return value;
  return null;
}

function startOf(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 1;
}

/**
 * A label stored on the element, read back from the attribute the list writes.
 * An empty attribute is the absence of a label.
 */
function labelAttribute() {
  return {
    default: null,
    parseHTML: (element: HTMLElement) => textAttr(element.getAttribute("data-label")),
    renderHTML: (attributes: { label?: unknown }) => {
      const label = textAttr(attributes.label);
      return label ? { "data-label": label } : {};
    },
  };
}

function orderedDepth(state: EditorState): number {
  let depth = 1;
  const from = state.selection.$from;
  for (let index = from.depth; index > 0; index -= 1) {
    if (from.node(index).type.name === "orderedList") depth += 1;
  }
  return depth;
}

function effectiveTemplate(node: ProseNode, depth: number): string {
  return textAttr(node.attrs.label) ?? labelFromListType(node.attrs.type) ?? levelAt(listLabels().enumerate, depth).label;
}

function nextNumber(node: ProseNode): number {
  let next = startOf(node.attrs.start);
  node.forEach((child) => {
    if (child.type.name !== "listItem" || textAttr(child.attrs.label)) return;
    next += 1;
  });
  return next;
}

function attributesFor(state: EditorState, marker: Marker): Record<string, unknown> {
  const depth = orderedDepth(state);
  if (marker.template === levelAt(listLabels().enumerate, depth).label) return { start: marker.start };
  return { start: marker.start, label: marker.template };
}

function joins(state: EditorState, before: ProseNode, marker: Marker): boolean {
  if (before.attrs.resume === true) return false;
  const depth = orderedDepth(state);
  const template = marker.template;
  if (effectiveTemplate(before, depth) !== template) return false;
  return nextNumber(before) === marker.start;
}

/**
 * Wrap the line when the marker is one this list accepts.
 * A marker that names nothing leaves the line as it was typed.
 * The label is stored only when it is not the label of that depth.
 */
function orderedRule(type: NodeType, find: RegExp, read: (match: RegExpMatchArray) => Marker | null): InputRule {
  return new InputRule({
    find,
    handler: ({ state, range, match }) => {
      const marker = read(match);
      if (!marker) return null;
      const attributes = attributesFor(state, marker);
      const tr = state.tr.delete(range.from, range.to);
      const block = tr.doc.resolve(range.from).blockRange();
      const wrapping = block && findWrapping(block, type, attributes);
      if (!block || !wrapping) return null;
      tr.wrap(block, wrapping);
      const before = tr.doc.resolve(range.from - 1).nodeBefore;
      if (before && before.type === type && canJoin(tr.doc, range.from - 1) && joins(state, before, marker)) {
        tr.join(range.from - 1);
      }
      return undefined;
    },
  });
}

/** An ordered list with a label, a face, and a start that may continue an earlier list. */
export const OrderedList = OrderedListBase.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      label: labelAttribute(),
      font: {
        default: null,
        parseHTML: (element: HTMLElement) => fontAttr(element.getAttribute("data-font")),
        renderHTML: (attributes: { font?: unknown }) => {
          const font = fontAttr(attributes.font);
          return font ? { "data-font": font } : {};
        },
      },
      resume: {
        default: false,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-resume") === "true",
        renderHTML: (attributes: { resume?: unknown }) => (attributes.resume === true ? { "data-resume": "true" } : {}),
      },
    };
  },

  addInputRules() {
    return [
      orderedRule(this.type, /^(\d+)\.\s$/, (match) => ({ template: "1.", start: Number(match[1]) })),
      orderedRule(this.type, /^(\d+)\)\s$/, (match) => ({ template: "1)", start: Number(match[1]) })),
      orderedRule(this.type, /^\((\d+)\)\s$/, (match) => ({ template: "(1)", start: Number(match[1]) })),
      orderedRule(this.type, /^\(([A-Za-z]+)\)\s$/, (match) => {
        const parsed = parenLabel(match[1] ?? "");
        if (!parsed) return null;
        return { template: parsed.template, start: parsed.start };
      }),
    ];
  },
});

/** A bullet list. Its mark is drawn by the sheet, from the depth of bullet lists alone. */
export const BulletList = BulletListBase;

/** An item that may show a mark of its own and then does not advance the counter. */
export const ListItem = ListItemBase.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      label: labelAttribute(),
    };
  },
});

function holds(tr: Transaction): boolean {
  try {
    tr.doc.check();
    return true;
  } catch {
    return false;
  }
}

function caretInItem(tr: Transaction, listPos: number): Transaction | null {
  const list = tr.doc.nodeAt(listPos);
  const item = list?.firstChild;
  const paragraph = item?.firstChild;
  if (!list || !item || item.type.name !== "listItem" || !paragraph?.isTextblock) return null;
  return tr.setSelection(TextSelection.create(tr.doc, listPos + 3));
}

function listNode(type: NodeType, item: NodeType, paragraph: NodeType): ProseNode {
  return type.create(null, item.create(null, paragraph.create()));
}

/**
 * Insert a list and return its position.
 * A slash range is deleted. An empty paragraph is replaced. Text before the
 * slash stays, and the list stands after it. The caret is placed in the item.
 * The result is null when the schema refuses the node.
 */
export function insertList(
  editor: Editor,
  kind: "bulletList" | "orderedList",
  range?: { from: number; to: number },
): number | null {
  const type = editor.state.schema.nodes[kind];
  const item = editor.state.schema.nodes.listItem;
  const paragraph = editor.state.schema.nodes.paragraph;
  if (!type || !item || !paragraph) return null;
  const tr = listTransaction(editor.state, type, item, paragraph, range);
  if (!tr) return null;
  editor.view.dispatch(tr);
  const at = editor.state.selection.$from;
  if (at.parent.type !== paragraph || at.node(-1).type !== item) return null;
  return at.before(-2);
}

function listTransaction(
  state: EditorState,
  type: NodeType,
  item: NodeType,
  paragraph: NodeType,
  range?: { from: number; to: number },
): Transaction | null {
  const selection = state.selection;
  if (!range && !(selection instanceof TextSelection)) {
    const pos = selection.to;
    const tr = caretInItem(state.tr.insert(pos, listNode(type, item, paragraph)), pos);
    return tr && holds(tr) ? tr : null;
  }

  let tr = state.tr;
  if (range) tr = tr.delete(range.from, range.to);
  else if (!selection.empty) {
    if (!selection.$from.sameParent(selection.$to)) return null;
    tr = tr.delete(selection.from, selection.to);
  }

  const at = tr.selection.$from;
  const parent = at.parent;
  if (!parent.isTextblock) return null;
  const node = listNode(type, item, paragraph);
  const start = at.before();
  const end = at.after();
  const left = parent.cut(0, at.parentOffset);
  const right = parent.cut(at.parentOffset);
  const parts: ProseNode[] = [];
  if (left.content.size > 0) parts.push(parent.type.create(parent.attrs, left.content));
  parts.push(node);
  if (right.content.size > 0) parts.push(parent.type.create(parent.attrs, right.content));

  let pos = start;
  if (left.content.size > 0) pos += parent.type.create(parent.attrs, left.content).nodeSize;
  try {
    tr.doc.replace(start, end, new Slice(Fragment.from(parts), 0, 0)).check();
  } catch {
    const fallback = caretInItem(tr.insert(end, node), end);
    return fallback && holds(fallback) ? fallback : null;
  }
  const replaced = caretInItem(tr.replaceWith(start, end, Fragment.from(parts)), pos);
  return replaced && holds(replaced) ? replaced : null;
}
