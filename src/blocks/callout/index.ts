import { ReactNodeViewRenderer } from "@tiptap/react";
import { containerDirective } from "../create-directive.ts";
import { CalloutView } from "./view.tsx";

const extension = containerDirective("callout");

export const spec = {
  name: "callout",
  source: "containerDirective" as const,
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(CalloutView);
    },
  }),
};
