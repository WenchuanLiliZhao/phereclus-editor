import { ReactNodeViewRenderer } from "@tiptap/react";
import { blockNode } from "../block-node.ts";
import { MermaidView } from "./view.tsx";

const extension = blockNode({
  name: "mermaid",
  atom: true,
  attrs: { code: { default: "" } },
});

export const spec = {
  name: "mermaid",
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(MermaidView);
    },
  }),
};
