import { ReactNodeViewRenderer } from "@tiptap/react";
import { leafDirective } from "../create-directive.ts";
import { IssueView } from "./view.tsx";

const extension = leafDirective("issue");

export const spec = {
  name: "issue",
  source: "leafDirective" as const,
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(IssueView);
    },
  }),
};
