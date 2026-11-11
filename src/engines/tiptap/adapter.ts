import { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { bindSource, serializeBound, type SourceBinding } from "../../fidelity/bind.ts";
import type { EngineAdapter } from "../../harness/types.ts";
import { childNodes, insertPos, isEmptyParagraph } from "../pm.ts";
import { tiptapExtensions } from "./extensions.ts";

export interface TiptapDoc {
  editor: Editor;
  source: string;
  /** Captured after schema fixup and before any edit. */
  binding: SourceBinding<Node>;
}

function createEditor(markdown: string): Editor {
  return new Editor({
    extensions: tiptapExtensions(),
    content: markdown,
    contentType: "markdown",
  });
}

function open(markdown: string): TiptapDoc {
  const editor = createEditor(markdown);
  const binding = bindSource(markdown, childNodes(editor.state.doc), isEmptyParagraph);
  return { editor, source: markdown, binding };
}

function serializeDoc(doc: TiptapDoc): string {
  return serializeBound(doc.binding, childNodes(doc.editor.state.doc), {
    isPadding: isEmptyParagraph,
    serializeFresh: (node) => freshMarkdown(doc.editor, node),
  });
}

function freshMarkdown(editor: Editor, node: Node): string {
  return editor.storage.markdown.manager.serialize({
    type: "doc",
    content: [node.toJSON()],
  });
}

export const tiptapAdapter: EngineAdapter<TiptapDoc> = {
  name: "tiptap",
  load(markdown) {
    return open(markdown);
  },
  serialize(doc) {
    return serializeDoc(doc);
  },
  topLevelCount(doc) {
    if (doc.binding.aligned) return doc.binding.originals.length;
    return childNodes(doc.editor.state.doc).length;
  },
  insertAtBlock(doc, index, text) {
    if (text.includes("\n")) throw new Error("insert text must not contain a newline");
    const next = open(doc.source);
    const block = next.editor.state.doc.child(index);
    let before = 0;
    for (let i = 0; i < index; i += 1) before += next.editor.state.doc.child(i).nodeSize;
    if (block.isAtom) {
      const attrs = { ...block.attrs } as Record<string, unknown>;
      if (typeof attrs.label === "string") attrs.label = text + attrs.label;
      else if (typeof attrs.code === "string") attrs.code = text + attrs.code;
      else if (typeof attrs.latex === "string") attrs.latex = text + attrs.latex;
      next.editor.view.dispatch(next.editor.state.tr.setNodeMarkup(before, undefined, attrs));
      return next;
    }
    const pos = insertPos(next.editor.state.doc, index);
    next.editor.view.dispatch(next.editor.state.tr.insertText(text, pos));
    return next;
  },
  nativeSerialize(doc) {
    return doc.editor.getMarkdown();
  },
  release(doc) {
    doc.editor.destroy();
  },
};
