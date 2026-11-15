/**
 * The issues the harness shows.
 * The blocks do not import this module.
 */

import { issueMention, type IssueRecord } from "../blocks/issue/records.ts";

export const fakeProjectId = "V1StGXR8_Z5jdHi6B-myT";

export const fakeIssues: IssueRecord[] = [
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

export const labMentions = fakeIssues.map((issue) => ({ id: issueMention(issue) }));
