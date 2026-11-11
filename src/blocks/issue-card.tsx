import { fakeIssues, issueMention, type FakeIssue } from "../data/fake-pm.ts";
import type { BlockProps } from "./types.ts";

export function IssueCard({ state, issue }: BlockProps & { issue: FakeIssue | undefined }) {
  if (!issue || state === "error") {
    return (
      <article className={`block issue ${state}`} data-testid={`issue-${state}`}>
        <p>Unknown issue.</p>
      </article>
    );
  }
  return (
    <article className={`block issue ${state}`} data-testid={`issue-${state}`}>
      <p>{issue.title}</p>
      <p>{issueMention(issue)}</p>
      <p>{issue.status}</p>
      {state === "selected" ? <p className="block-toolbar">Open</p> : null}
    </article>
  );
}

export function findIssue(mention: string): FakeIssue | undefined {
  return fakeIssues.find((issue) => mention.includes(issue.id));
}
