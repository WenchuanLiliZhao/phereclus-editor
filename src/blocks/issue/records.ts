/**
 * The issues a host may give the issue block.
 * The block reads the list and does not choose it.
 * The lab supplies a sample. The product leaves the list empty.
 */

export type IssueRecord = {
  projectId: string;
  id: string;
  title: string;
  status: "todo" | "in-progress" | "done";
};

export function issueMention(issue: Pick<IssueRecord, "projectId" | "id">): string {
  return `@issue-${issue.projectId}::${issue.id}`;
}

let current: readonly IssueRecord[] = [];

export function issueRecords(): readonly IssueRecord[] {
  return current;
}

export function setIssueRecords(next: readonly IssueRecord[]): void {
  current = next;
}
