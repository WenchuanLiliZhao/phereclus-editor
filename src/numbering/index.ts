/**
 * Numbering for the pages of a notebook, and for its statements.
 * Callers that spell a number go through a style. The core only structures it.
 */

export {
  defaultNumbering,
  defaultStatementNumbering,
  isStatementKind,
  legacyOwn,
  numberStatements,
  numberTree,
  parseBookStyle,
  parseNumbering,
  parseStatementNumbering,
} from "./core.ts";
export { styleOf } from "./styles/index.ts";
export type {
  BookStyle,
  LevelRule,
  MatterRange,
  NumberingSettings,
  NumberNode,
  NumberPart,
  NumeralFormat,
  PageNumber,
  Preset,
  PresetName,
  ExtraStatementCounter,
  StatementCounter,
  StatementKind,
  StatementNumber,
  StatementNumbering,
  StatementOccurrence,
  Style,
} from "./settings.ts";
