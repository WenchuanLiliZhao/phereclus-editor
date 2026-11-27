/**
 * Numbering for the pages of a notebook, and for its statements.
 * Callers that spell a number go through a style. The core only structures it.
 */

export {
  defaultNumbering,
  defaultStatementNumbering,
  formatStatementNumbering,
  isStatementKind,
  legacyOwn,
  numberStatements,
  numberTree,
  pageLevel,
  parseBookStyle,
  parseNumbering,
  parseStatementNumbering,
  withScheme,
} from "./core.ts";
export { appendixLevels, defaultLevelRule, schemeLevels, statementKinds } from "./settings.ts";
export { styleOf } from "./styles/index.ts";
export type {
  BookStyle,
  ExtraStatementCounter,
  LevelName,
  LevelRule,
  MatterRange,
  NumberingScheme,
  NumberingSettings,
  NumberNode,
  NumberPart,
  NumeralFormat,
  PageNumber,
  StatementCounter,
  StatementKind,
  StatementNumber,
  StatementNumbering,
  StatementOccurrence,
  Style,
} from "./settings.ts";
