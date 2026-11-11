import { ReactNodeViewRenderer } from "@tiptap/react";
import { containerDirective } from "../create-directive.ts";
import { ToggleView } from "./view.tsx";

const extension = containerDirective("toggle");

export const spec = {
  name: "toggle",
  source: "containerDirective" as const,
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(ToggleView);
    },
  }),
};
