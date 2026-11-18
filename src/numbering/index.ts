/**
 * Numbering for the pages of a notebook.
 * Callers that spell a number go through a style. The core only structures it.
 */

export { defaultNumbering, numberTree, parseBookStyle, parseNumbering } from "./core.ts";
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
  Style,
} from "./settings.ts";
