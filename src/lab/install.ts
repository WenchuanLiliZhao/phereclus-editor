/**
 * Fills the slots the harness needs.
 * The product does not import this module, and the slots stay empty there.
 */

import { setIssueRecords } from "../blocks/issue/records.ts";
import { fakeIssues } from "./fake-pm.ts";
import { registerFixtureFigures } from "./figures.ts";

setIssueRecords(fakeIssues);
registerFixtureFigures();
