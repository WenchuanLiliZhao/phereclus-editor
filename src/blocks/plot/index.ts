import { ReactNodeViewRenderer } from "@tiptap/react";
import { blockNode } from "../block-node.ts";
import { PlotView } from "./view.tsx";

const extension = blockNode({
  name: "plot",
  atom: true,
  attrs: { code: { default: "" } },
});

export const spec = {
  name: "plot",
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(PlotView);
    },
  }),
};
