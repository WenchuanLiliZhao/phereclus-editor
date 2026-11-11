import { ReactNodeViewRenderer } from "@tiptap/react";
import { fenceDirective } from "../create-directive.ts";
import { PlotView } from "./view.tsx";

const extension = fenceDirective("plot");

export const spec = {
  name: "plot",
  source: "fence" as const,
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(PlotView);
    },
  }),
};
