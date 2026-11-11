import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { fakeIssues, issueMention } from "../../data/fake-pm.ts";

export function IssueView({ node, selected }: NodeViewProps) {
  const [hover, setHover] = useState(false);
  const label = typeof node.attrs.label === "string" ? node.attrs.label : "";
  const issue = fakeIssues.find((item) => label.includes(item.id));
  const state = issue ? (selected ? "selected" : "idle") : "error";
  return (
    <NodeViewWrapper
      className={`block issue ${state}`}
      data-testid="issue-node"
      data-state={state}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {issue ? (
        <>
          <p>{issue.title}</p>
          <p>{issueMention(issue)}</p>
          <p>{issue.status}</p>
          {hover ? <p className="block-toolbar">Open</p> : null}
        </>
      ) : (
        <p>Unknown issue.</p>
      )}
    </NodeViewWrapper>
  );
}
