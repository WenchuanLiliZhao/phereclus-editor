import { ReactNodeViewRenderer } from "@tiptap/react";
import { blockNode } from "../block-node.ts";
import { ToggleView } from "./view.tsx";

const extension = blockNode({
  name: "toggle",
  content: "block+",
  attrs: { title: { default: "" } },
});

export const spec = {
  name: "toggle",
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(ToggleView);
    },
  }),
};
