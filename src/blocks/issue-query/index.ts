import { ReactNodeViewRenderer } from "@tiptap/react";
import { blockNode } from "../block-node.ts";
import { IssueQueryView } from "./view.tsx";

const extension = blockNode({
  name: "issueQuery",
  atom: true,
  attrs: {
    status: { default: "" },
    project: { default: "" },
  },
});

export const spec = {
  name: "issueQuery",
  extension,
  editorExtension: extension.extend({
    addNodeView() {
      return ReactNodeViewRenderer(IssueQueryView);
    },
  }),
};
