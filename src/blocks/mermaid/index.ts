import { ReactNodeViewRenderer } from "@tiptap/react";
import { fenceDirective } from "../create-directive.ts";
import { MermaidView } from "./view.tsx";

const extension = fenceDirective("mermaid");

export const spec = {
  name: "mermaid",
  source: "fence" as const,
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(MermaidView);
    },
  }),
};
