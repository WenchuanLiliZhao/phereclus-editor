import { ReactNodeViewRenderer } from "@tiptap/react";
import { leafDirective } from "../create-directive.ts";
import { IssueQueryView } from "./view.tsx";

const extension = leafDirective("issue-query");

export const spec = {
  name: "issue-query",
  source: "leafDirective" as const,
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(IssueQueryView);
    },
  }),
};
