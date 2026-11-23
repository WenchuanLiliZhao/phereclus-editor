/**
 * A document the formula tests build.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { tiptapExtensions } from "../schema/index.ts";

export function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content });
  return editor;
}

export function press(editor: Editor, key: string) {
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
}

export function caretAtParagraphAfterFormula(editor: Editor) {
  let pos = -1;
  editor.state.doc.descendants((node, position) => {
    if (pos >= 0) return false;
    if (node.type.name !== "blockMath") return;
    const next = editor.state.doc.nodeAt(position + node.nodeSize);
    if (next?.type.name === "paragraph") pos = position + node.nodeSize + 1;
    return false;
  });
  editor.commands.setTextSelection(pos);
}

export function latexOf(editor: Editor): string[] {
  const found: string[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "inlineMath" || node.type.name === "blockMath") {
      found.push(typeof node.attrs.latex === "string" ? node.attrs.latex : "");
    }
  });
  return found;
}
