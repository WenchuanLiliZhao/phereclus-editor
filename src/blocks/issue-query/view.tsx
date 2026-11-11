import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { fakeIssues, type FakeIssue } from "../../data/fake-pm.ts";

type Status = FakeIssue["status"];

export function IssueQueryView({ node }: NodeViewProps) {
  const attrs = (node.attrs.attrs as Record<string, string> | undefined) ?? {};
  const wanted = new Set((attrs.status ?? "todo").split(",").filter(Boolean));
  const [rows, setRows] = useState(() =>
    fakeIssues.filter((issue) => (attrs.project ? issue.projectId === attrs.project : true)),
  );
  const visible = rows.filter((issue) => wanted.has(issue.status));
  const state = rows.length === 0 ? "error" : "idle";
  return (
    <NodeViewWrapper className={`block query ${state}`} data-testid="issue-query-node" data-state={state}>
      <table>
        <tbody>
          {visible.map((issue) => (
            <tr key={issue.id}>
              <td>{issue.title}</td>
              <td>
                <select
                  aria-label={`${issue.title} status`}
                  value={issue.status}
                  onChange={(event) => {
                    const status = event.target.value as Status;
                    if (status !== "todo" && status !== "in-progress" && status !== "done") return;
                    setRows((current) =>
                      current.map((row) => (row.id === issue.id ? { ...row, status } : row)),
                    );
                  }}
                >
                  <option value="todo">todo</option>
                  <option value="in-progress">in-progress</option>
                  <option value="done">done</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </NodeViewWrapper>
  );
}
