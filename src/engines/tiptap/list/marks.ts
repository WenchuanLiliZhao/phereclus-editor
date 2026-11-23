/**
 * The marks drawn beside list items.
 * Each mark is computed from the list and from the labels of the folder,
 * and it is written on the item so the sheet can show it.
 */

import { Extension } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  labelFromListType,
  levelAt,
  listLabelVersion,
  listLabels,
  spellLabel,
  type ListFont,
  type ListLabels,
} from "../../../notation/lists.ts";

/** The mark of one item, and the face it takes over the face of the item. */
export type ListItemMark = {
  readonly pos: number;
  readonly mark: string;
  readonly font: ListFont | null;
};

type Issued = { depth: number; template: string; next: number };

function textAttr(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function fontAttr(value: unknown): ListFont | null {
  if (value === "upright" || value === "bold" || value === "italic") return value;
  return null;
}

function startOf(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 1;
}

/**
 * The marks of the items in a document, in document order.
 * An ordered list continues an earlier list of the same depth and the same
 * label when it asks to. An item that stores a label shows it and does not
 * advance the counter. A bullet list is left to the sheet.
 */
export function listMarks(doc: ProseNode, lists: ListLabels): ListItemMark[] {
  const marks: ListItemMark[] = [];
  const issued: Issued[] = [];

  const visit = (node: ProseNode, pos: number, enumDepth: number) => {
    if (node.type.name === "orderedList") {
      const depth = enumDepth + 1;
      const level = levelAt(lists.enumerate, depth);
      const template = textAttr(node.attrs.label) ?? labelFromListType(node.attrs.type) ?? level.label;
      const font = fontAttr(node.attrs.font) ?? level.font;
      let next = startOf(node.attrs.start);
      if (node.attrs.resume === true) {
        for (let index = issued.length - 1; index >= 0; index -= 1) {
          const previous = issued[index];
          if (previous && previous.depth === depth && previous.template === template) {
            next = previous.next;
            break;
          }
        }
      }
      node.forEach((child, offset) => {
        const childPos = pos + 1 + offset;
        if (child.type.name === "listItem") {
          const override = textAttr(child.attrs.label);
          if (override) marks.push({ pos: childPos, mark: override, font });
          else {
            marks.push({ pos: childPos, mark: spellLabel(template, next), font });
            next += 1;
          }
        }
        visit(child, childPos, depth);
      });
      issued.push({ depth, template, next });
      return;
    }
    if (node.type.name === "bulletList") {
      node.forEach((child, offset) => {
        visit(child, pos + 1 + offset, enumDepth);
      });
      return;
    }
    node.forEach((child, offset) => {
      visit(child, pos + 1 + offset, enumDepth);
    });
  };

  doc.forEach((child, offset) => visit(child, offset, 0));
  return marks;
}

const key = new PluginKey<{ version: number; decorations: DecorationSet }>("listMarks");

function decorate(doc: ProseNode): DecorationSet {
  const decorations = listMarks(doc, listLabels()).flatMap((item) => {
    const node = doc.nodeAt(item.pos);
    if (!node) return [];
    const attrs: Record<string, string> = { "data-mark": item.mark };
    if (item.font) attrs["data-mark-font"] = item.font;
    return [Decoration.node(item.pos, item.pos + node.nodeSize, attrs)];
  });
  return DecorationSet.create(doc, decorations);
}

/** Writes the mark of each item onto its element. A change of the folder's labels draws the marks again. */
export const ListMarks = Extension.create({
  name: "listMarks",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key,
        state: {
          init: (_config, state) => ({ version: listLabelVersion(), decorations: decorate(state.doc) }),
          apply: (tr, previous) => {
            const version = listLabelVersion();
            if (!tr.docChanged && previous.version === version) return previous;
            return { version, decorations: decorate(tr.doc) };
          },
        },
        props: {
          decorations: (state) => key.getState(state)?.decorations ?? null,
        },
      }),
    ];
  },
});
