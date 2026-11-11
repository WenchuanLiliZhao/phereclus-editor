export interface FakeIssue {
  projectId: string;
  id: string;
  title: string;
  status: "todo" | "in-progress" | "done";
}

export const fakeProjectId = "V1StGXR8_Z5jdHi6B-myT";

export const fakeIssues: FakeIssue[] = [
  {
    projectId: fakeProjectId,
    id: "Abcdefghij0123456789a",
    title: "Spare key",
    status: "todo",
  },
  {
    projectId: fakeProjectId,
    id: "SecondIssue012345678b",
    title: "Drawer label",
    status: "in-progress",
  },
];

export function issueMention(issue: FakeIssue): string {
  return `@issue-${issue.projectId}::${issue.id}`;
}
