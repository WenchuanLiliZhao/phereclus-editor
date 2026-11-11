import { useState } from "react";
import { Callout } from "../blocks/callout.tsx";
import { findIssue, IssueCard } from "../blocks/issue-card.tsx";
import type { BlockState } from "../blocks/types.ts";
import { fakeIssues, issueMention, type FakeIssue } from "../data/fake-pm.ts";
import { parseDocument, serializeDocument } from "../syntax/index.ts";

const states: BlockState[] = ["idle", "selected", "editing", "error"];

export function BlocksPage() {
  const [tone, setTone] = useState<"note" | "warning">("note");
  const sample = `:::callout{tone=${tone}}\nThe drawer sticks.\n:::\n`;
  const parsed = parseDocument(sample);
  const issue = fakeIssues[0];
  const [issues, setIssues] = useState<FakeIssue[]>(fakeIssues);
  const [open, setOpen] = useState(true);

  return (
    <main className="page">
      <h1>Blocks</h1>
      <p data-testid="callout-source">{serializeDocument(parsed)}</p>
      {states.map((state) => (
        <section key={state}>
          <h2>{state}</h2>
          <Callout state={state} tone={tone} onTone={setTone}>
            The drawer sticks.
          </Callout>
          <IssueCard state={state} issue={state === "error" ? undefined : issue} />
        </section>
      ))}
      {issue ? <p>{issueMention(issue)}</p> : null}
      <p data-testid="issue-lookup">{findIssue(issue ? issueMention(issue) : "")?.title}</p>
      <section>
        <h2>Toggle</h2>
        <button type="button" data-testid="toggle" onClick={() => setOpen((value) => !value)}>
          {open ? "Hide" : "Show"}
        </button>
        {open ? <p data-testid="toggle-body">The drawer sticks.</p> : null}
      </section>
      <section>
        <h2>Issue query</h2>
        <table data-testid="issue-query">
          <tbody>
            {issues.map((item) => (
              <tr key={item.id}>
                <td>{item.title}</td>
                <td>
                  <select
                    aria-label={`${item.title} status`}
                    value={item.status}
                    onChange={(event) => {
                      const status = event.target.value;
                      if (status !== "todo" && status !== "in-progress" && status !== "done") return;
                      setIssues((current) =>
                        current.map((row) => (row.id === item.id ? { ...row, status } : row)),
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
        <p data-testid="directive-unchanged">{sample}</p>
      </section>
    </main>
  );
}
