/**
 * Walks a page tree and keeps counters.
 * It returns a structured number. It does not spell one, and it does not
 * assume that a number is the parts joined by a mark.
 */

import {
  appendixRules,
  bookMainRules,
  type LevelRule,
  type MatterRange,
  type NumberingSettings,
  type NumberNode,
  type NumberPart,
  type NumeralFormat,
  type PageNumber,
} from "./settings.ts";

const numeralFormats: readonly NumeralFormat[] = ["arabic", "roman", "Roman", "alph", "Alph"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFormat(value: unknown): value is NumeralFormat {
  return typeof value === "string" && numeralFormats.some((format) => format === value);
}

function copyRules(rules: readonly LevelRule[]): LevelRule[] {
  return rules.map((rule) => ({
    format: rule.format,
    shownBelow: rule.shownBelow,
    restarts: rule.restarts,
  }));
}

function parseRule(value: unknown): LevelRule | null {
  if (!isRecord(value)) return null;
  if (!isFormat(value.format)) return null;
  if (typeof value.shownBelow !== "boolean" || typeof value.restarts !== "boolean") return null;
  return { format: value.format, shownBelow: value.shownBelow, restarts: value.restarts };
}

function parseRules(value: unknown, allowEmpty: boolean): LevelRule[] | null {
  if (!Array.isArray(value)) return null;
  if (!allowEmpty && value.length === 0) return null;
  const rules: LevelRule[] = [];
  for (const item of value) {
    const rule = parseRule(item);
    if (rule === null) return null;
    rules.push(rule);
  }
  return rules;
}

function parseBoundary(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === "string" && value.length > 0) return value;
  return undefined;
}

function parseUnnumbered(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || item.length === 0) return null;
    if (seen.has(item)) continue;
    seen.add(item);
    ids.push(item);
  }
  return ids;
}

/**
 * Read a numbering value.
 * The result is null when a field is missing or ill-typed, or when `main`
 * has no level. An empty `main` is not a second way to turn numbering off.
 */
export function parseNumbering(value: unknown): NumberingSettings | null {
  if (!isRecord(value)) return null;
  if (typeof value.enabled !== "boolean" || typeof value.join !== "string") return null;
  const mainFrom = parseBoundary(value.mainFrom);
  const appendixFrom = parseBoundary(value.appendixFrom);
  const backFrom = parseBoundary(value.backFrom);
  if (mainFrom === undefined || appendixFrom === undefined || backFrom === undefined) return null;
  const main = parseRules(value.main, false);
  const appendix = parseRules(value.appendix, true);
  const unnumbered = parseUnnumbered(value.unnumbered);
  if (main === null || appendix === null || unnumbered === null) return null;
  return { enabled: value.enabled, mainFrom, appendixFrom, backFrom, join: value.join, main, appendix, unnumbered };
}

/** Numbering for a notebook that does not store one. Pages are not numbered. */
export function defaultNumbering(): NumberingSettings {
  return {
    enabled: false,
    mainFrom: null,
    appendixFrom: null,
    backFrom: null,
    join: ".",
    main: copyRules(bookMainRules),
    appendix: copyRules(appendixRules),
    unnumbered: [],
  };
}

/** A style id this editor does not know is read as mathematics. */
export function parseBookStyle(value: unknown): "mathematics" {
  if (value === "mathematics") return "mathematics";
  return "mathematics";
}

type Counters = {
  values: number[];
  parentAt: (string | undefined)[];
};

function stamp(node: NumberNode, numbers: Map<string, PageNumber | null>): void {
  numbers.set(node.id, null);
  for (const child of node.children) stamp(child, numbers);
}

function walk(
  nodes: readonly NumberNode[],
  depth: number,
  range: MatterRange,
  rules: readonly LevelRule[],
  counters: Counters,
  parentKey: string,
  ancestors: readonly NumberPart[],
  unnumbered: ReadonlySet<string>,
  numbers: Map<string, PageNumber | null>,
): void {
  for (const node of nodes) {
    const rule = rules[depth];
    if (unnumbered.has(node.id) || rule === undefined) {
      stamp(node, numbers);
      continue;
    }
    if (rule.restarts && counters.parentAt[depth] !== parentKey) {
      counters.values[depth] = 0;
      counters.parentAt[depth] = parentKey;
    }
    counters.values[depth] = (counters.values[depth] ?? 0) + 1;
    const self: NumberPart = {
      depth,
      value: counters.values[depth] ?? 1,
      format: rule.format,
      shown: true,
    };
    numbers.set(node.id, { range, parts: [...ancestors, self] });
    const carried: NumberPart = { ...self, shown: rule.shownBelow };
    walk(node.children, depth + 1, range, rules, counters, node.id, [...ancestors, carried], unnumbered, numbers);
  }
}

function numberRange(
  nodes: readonly NumberNode[],
  range: MatterRange,
  rules: readonly LevelRule[],
  unnumbered: ReadonlySet<string>,
  numbers: Map<string, PageNumber | null>,
): void {
  walk(nodes, 0, range, rules, { values: [], parentAt: [] }, `\0${range}`, [], unnumbered, numbers);
}

/**
 * The number of every page in `roots`.
 * A missing number is null: numbering is off, the page is front or back matter,
 * the page or an ancestor is unnumbered, or the page is deeper than the rules.
 * An unnumbered page does not advance a counter, and neither do its descendants.
 * A boundary id that is not a root is ignored. A boundary that does not fall
 * after the boundary before it is ignored as well.
 */
export function numberTree(
  roots: readonly NumberNode[],
  settings: NumberingSettings,
): ReadonlyMap<string, PageNumber | null> {
  const numbers = new Map<string, PageNumber | null>();
  if (!settings.enabled) {
    for (const root of roots) stamp(root, numbers);
    return numbers;
  }

  const ids = roots.map((root) => root.id);
  let mainAt = 0;
  if (settings.mainFrom !== null) {
    const found = ids.indexOf(settings.mainFrom);
    if (found >= 0) mainAt = found;
  }
  let appendixAt: number | null = null;
  if (settings.appendixFrom !== null) {
    const found = ids.indexOf(settings.appendixFrom);
    if (found > mainAt) appendixAt = found;
  }
  let backAt: number | null = null;
  if (settings.backFrom !== null) {
    const found = ids.indexOf(settings.backFrom);
    const after = appendixAt ?? mainAt;
    if (found > after) backAt = found;
  }

  const main: NumberNode[] = [];
  const appendix: NumberNode[] = [];
  const unnumbered = new Set(settings.unnumbered);
  for (let index = 0; index < roots.length; index += 1) {
    const root = roots[index];
    if (root === undefined) continue;
    if (index < mainAt || (backAt !== null && index >= backAt)) {
      stamp(root, numbers);
    } else if (appendixAt !== null && index >= appendixAt) {
      appendix.push(root);
    } else {
      main.push(root);
    }
  }
  numberRange(main, "main", settings.main, unnumbered, numbers);
  numberRange(appendix, "appendix", settings.appendix, unnumbered, numbers);
  return numbers;
}
