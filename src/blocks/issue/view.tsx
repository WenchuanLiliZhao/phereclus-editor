import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { issueMention, issueRecords } from "./records.ts";

export function IssueView({ node, selected }: NodeViewProps) {
  const [hover, setHover] = useState(false);
  const issueId = typeof node.attrs.issueId === "string" ? node.attrs.issueId : "";
  const issue = issueRecords().find((item) => issueId === item.id || issueId.includes(item.id));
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
