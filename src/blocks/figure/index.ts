import { ReactNodeViewRenderer } from "@tiptap/react";
import { leafDirective } from "../create-directive.ts";
import { FigureView } from "./view.tsx";

const extension = leafDirective("figure");

export const spec = {
  name: "figure",
  source: "leafDirective" as const,
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      // Pointer and mouse events belong to the figure; the view selects itself on click.
      // Drag and drop stay with the editor so the drag handle still moves the block.
      return ReactNodeViewRenderer(FigureView, {
        stopEvent: ({ event }) => !event.type.startsWith("drag") && event.type !== "drop",
      });
    },
  }),
};
