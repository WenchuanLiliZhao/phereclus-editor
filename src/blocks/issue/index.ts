import { ReactNodeViewRenderer } from "@tiptap/react";
import { blockNode } from "../block-node.ts";
import { IssueView } from "./view.tsx";

const extension = blockNode({
  name: "issue",
  atom: true,
  attrs: { issueId: { default: "" } },
});

export const spec = {
  name: "issue",
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(IssueView);
    },
  }),
};
