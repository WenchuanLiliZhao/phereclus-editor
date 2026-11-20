/**
 * Walks a page tree and keeps counters.
 * It returns a structured number. It does not spell one, and it does not
 * assume that a number is the parts joined by a mark.
 * Statement counters are kept the same way: a structured number, not a spelling.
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
  type ExtraStatementCounter,
  type StatementCounter,
  type StatementKind,
  type StatementNumber,
  type StatementNumbering,
  type StatementOccurrence,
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

const statementKinds: readonly StatementKind[] = ["theorem", "definition", "lemma", "axiom"];

/** Whether `kind` is one of the preset statements. */
export function isStatementKind(kind: string): kind is StatementKind {
  return kind === "theorem" || kind === "definition" || kind === "lemma" || kind === "axiom";
}

/** The register of the pages that have no number. It differs from every page id. */
const unnumberedKey = "\0unnumbered";

function counterOf(
  settings: StatementNumbering,
  kind: string,
  extras: readonly ExtraStatementCounter[],
): StatementCounter {
  if (isStatementKind(kind)) return settings[kind];
  return extras.find((item) => item.id === kind)?.counter ?? { relation: "share", with: "theorem" };
}

function counterTarget(value: unknown, self: string): value is string {
  return typeof value === "string" && /^[a-z][a-z0-9]*$/.test(value) && value !== self;
}

function copyCounter(counter: StatementCounter): StatementCounter {
  if (counter.relation === "share") return { relation: "share", with: counter.with };
  return { relation: counter.relation };
}

/**
 * What a stored `own` reads as.
 * A file written while one `within` served every counter stored null when the
 * counters ran through the book, and a depth when they began with a page number.
 */
export function legacyOwn(statements: unknown): "book" | "page" {
  return isRecord(statements) && statements.within === null ? "book" : "page";
}

function parseCounter(value: unknown, self: string, own: "book" | "page"): StatementCounter | null {
  if (!isRecord(value)) return null;
  if (value.relation === "book" || value.relation === "page" || value.relation === "own") {
    if ("with" in value || "of" in value) return null;
    return { relation: value.relation === "own" ? own : value.relation };
  }
  if (value.relation === "share") {
    if ("of" in value || !counterTarget(value.with, self)) return null;
    return { relation: "share", with: value.with };
  }
  if (value.relation === "sub") {
    if ("with" in value) return null;
    return { relation: "sub" };
  }
  return null;
}

/**
 * Follow `with` while the counter is a share.
 * The first counter that is not a share is the owner. A repeated kind stops the walk.
 */
function resolveOwner(
  kind: string,
  settings: StatementNumbering,
  extras: readonly ExtraStatementCounter[],
): string {
  let current = kind;
  const seen = new Set<string>();
  while (counterOf(settings, current, extras).relation === "share") {
    if (seen.has(current)) return current;
    seen.add(current);
    const counter = counterOf(settings, current, extras);
    if (counter.relation !== "share") break;
    current = counter.with;
  }
  return current;
}

/** Whether a walk along shares repeats a kind. The numbering is then not legal. */
function shareRepeats(settings: StatementNumbering): boolean {
  for (const start of statementKinds) {
    const seen = new Set<string>();
    let current: string = start;
    for (let guard = 0; guard < statementKinds.length + 1; guard += 1) {
      if (seen.has(current)) return true;
      seen.add(current);
      if (!isStatementKind(current)) break;
      const counter = settings[current];
      if (counter.relation !== "share") break;
      current = counter.with;
    }
  }
  return false;
}

/**
 * Read a statement-numbering value.
 * The result is null when theorem, definition, or lemma is missing, when a
 * counter is ill-typed, or when a share walks back onto a kind it has already
 * visited. A missing axiom is the default axiom, so a file written before
 * axiom existed is still read. Unknown keys are ignored.
 * `own` and `within` are read as `legacyOwn` states.
 * A sub may still name `of`. That name is ignored. The sub continues under the
 * previous statement that is not a sub.
 * The result is a fresh object.
 */
export function parseStatementNumbering(value: unknown): StatementNumbering | null {
  if (!isRecord(value)) return null;
  if (!("theorem" in value) || !("definition" in value) || !("lemma" in value)) return null;
  const own = legacyOwn(value);
  const theorem = parseCounter(value.theorem, "theorem", own);
  const definition = parseCounter(value.definition, "definition", own);
  const lemma = parseCounter(value.lemma, "lemma", own);
  const axiom = "axiom" in value ? parseCounter(value.axiom, "axiom", own) : defaultStatementNumbering().axiom;
  if (theorem === null || definition === null || lemma === null || axiom === null) return null;
  const settings: StatementNumbering = { theorem, definition, lemma, axiom };
  if (shareRepeats(settings)) return null;
  return {
    theorem: copyCounter(theorem),
    definition: copyCounter(definition),
    lemma: copyCounter(lemma),
    axiom: copyCounter(axiom),
  };
}

/**
 * Statement numbering for a folder that does not store one. Each call returns a new object.
 * Theorem begins with the page number. Definition and lemma share its register.
 * Axiom runs through the book.
 */
export function defaultStatementNumbering(): StatementNumbering {
  return {
    theorem: { relation: "page" },
    definition: { relation: "share", with: "theorem" },
    lemma: { relation: "share", with: "theorem" },
    axiom: { relation: "book" },
  };
}

/** The page's number as its parts are shown. A page without a number has none. */
function pagePrefix(page: PageNumber | null): { values: number[]; formats: NumeralFormat[] } {
  if (page === null) return { values: [], formats: [] };
  const shown = page.parts.filter((part) => part.shown);
  return { values: shown.map((part) => part.value), formats: shown.map((part) => part.format) };
}

/**
 * The number of each statement in `occurrences`, in the order given.
 * Shares are resolved before a register steps.
 * A statement through the book has one register and no prefix.
 * A statement within the page begins with that page's number, as the page shows
 * it, and its register begins again on each numbered page. On a page without a
 * number there is no prefix, and one register runs through every such page.
 * A sub does not step a register. It continues under the previous statement
 * that is not a sub, as that number and then 1, 2, 3, until a statement that is
 * not a sub appears. Before any such statement, the parent is the page number
 * followed by 0. A repeated id keeps the later number.
 * The introduction is a separate call, with its own registers.
 */
export function numberStatements(
  occurrences: readonly StatementOccurrence[],
  roots: readonly NumberNode[],
  settings: StatementNumbering,
  numbering?: NumberingSettings,
  extras: readonly ExtraStatementCounter[] = [],
): ReadonlyMap<string, StatementNumber> {
  const active = numbering !== undefined && numbering.enabled ? numbering : null;
  const pages = active === null ? null : numberTree(roots, active);
  const join = active?.join;
  const registers = new Map<string, number>();
  const numbers = new Map<string, StatementNumber>();
  let previous: { parts: readonly number[]; formats: readonly NumeralFormat[] } | null = null;
  let subCount = 0;
  for (const occurrence of occurrences) {
    const page = pages?.get(occurrence.pageId) ?? null;
    const owner = resolveOwner(occurrence.kind, settings, extras);
    const relation = counterOf(settings, owner, extras).relation;
    if (relation === "sub") {
      subCount += 1;
      const lead = pagePrefix(page);
      const base = previous ?? { parts: [...lead.values, 0], formats: [...lead.formats, "arabic"] };
      numbers.set(occurrence.id, {
        kind: occurrence.kind,
        parts: [...base.parts, subCount],
        formats: [...base.formats, "arabic"],
        join,
      });
      continue;
    }

    const lead = relation === "book" ? pagePrefix(null) : pagePrefix(page);
    const key = relation === "book" ? "" : page === null ? unnumberedKey : occurrence.pageId;
    const register = `${owner}\0${key}`;
    const value = (registers.get(register) ?? 0) + 1;
    registers.set(register, value);
    const parts = [...lead.values, value];
    const formats: NumeralFormat[] = [...lead.formats, "arabic"];
    previous = { parts, formats };
    subCount = 0;
    numbers.set(occurrence.id, { kind: occurrence.kind, parts, formats, join });
  }
  return numbers;
}
