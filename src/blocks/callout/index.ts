import { ReactNodeViewRenderer } from "@tiptap/react";
import { blockNode } from "../block-node.ts";
import { CalloutView } from "./view.tsx";

const extension = blockNode({
  name: "callout",
  content: "block+",
  attrs: { tone: { default: "note" } },
});

export const spec = {
  name: "callout",
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(CalloutView);
    },
  }),
};
