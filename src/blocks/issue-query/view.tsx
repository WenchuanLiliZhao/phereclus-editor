import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { issueRecords, type IssueRecord } from "../issue/records.ts";

type Status = IssueRecord["status"];

export function IssueQueryView({ node }: NodeViewProps) {
  const status = typeof node.attrs.status === "string" && node.attrs.status.length > 0 ? node.attrs.status : "todo";
  const project = typeof node.attrs.project === "string" ? node.attrs.project : "";
  const wanted = new Set(status.split(",").filter(Boolean));
  const [rows, setRows] = useState(() =>
    issueRecords().filter((issue) => (project.length > 0 ? issue.projectId === project : true)),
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
