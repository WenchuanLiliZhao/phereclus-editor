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

const statementKinds: readonly StatementKind[] = ["theorem", "definition", "lemma"];

/** A section key that has not been seen. It differs from every page id. */
const unsetKey = "\0unset";

/** A section that the within map does not hold. */
const missingKey = "\0";

function counterOf(
  settings: StatementNumbering,
  kind: string,
  extras: readonly ExtraStatementCounter[],
): StatementCounter {
  if (kind === "theorem" || kind === "definition" || kind === "lemma") return settings[kind];
  return extras.find((item) => item.id === kind)?.counter ?? { relation: "own" };
}

function counterTarget(value: unknown, self: string): value is string {
  return typeof value === "string" && /^[a-z][a-z0-9]*$/.test(value) && value !== self;
}

function copyCounter(counter: StatementCounter): StatementCounter {
  if (counter.relation === "share") return { relation: "share", with: counter.with };
  if (counter.relation === "sub") return { relation: "sub", of: counter.of };
  return { relation: "own" };
}

function parseCounter(value: unknown, self: string): StatementCounter | null {
  if (!isRecord(value)) return null;
  if (value.relation === "own") {
    if ("with" in value || "of" in value) return null;
    return { relation: "own" };
  }
  if (value.relation === "share") {
    if ("of" in value || !counterTarget(value.with, self)) return null;
    return { relation: "share", with: value.with };
  }
  if (value.relation === "sub") {
    if ("with" in value || !counterTarget(value.of, self)) return null;
    return { relation: "sub", of: value.of };
  }
  return null;
}

function parseWithin(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  return undefined;
}

/**
 * Follow `with` while the counter is a share.
 * The first own or sub is the owner. A repeated kind stops the walk.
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

/** Whether a walk from any kind repeats a kind. The numbering is then not legal. */
function shareOrSubRepeats(settings: StatementNumbering): boolean {
  for (const start of statementKinds) {
    const seen = new Set<string>();
    let current: string = start;
    for (let guard = 0; guard < statementKinds.length + 1; guard += 1) {
      if (seen.has(current)) return true;
      seen.add(current);
      if (current !== "theorem" && current !== "definition" && current !== "lemma") break;
      const counter = settings[current];
      if (counter.relation === "own") break;
      current = counter.relation === "share" ? counter.with : counter.of;
    }
  }
  return false;
}

/**
 * Read a statement-numbering value.
 * The result is null when a field is missing or ill-typed, or when a share
 * or a sub walks back onto a kind it has already visited. Unknown keys are ignored.
 * The result is a fresh object.
 */
export function parseStatementNumbering(value: unknown): StatementNumbering | null {
  if (!isRecord(value) || !("within" in value)) return null;
  const within = parseWithin(value.within);
  if (within === undefined) return null;
  if (!("theorem" in value) || !("definition" in value) || !("lemma" in value)) return null;
  const theorem = parseCounter(value.theorem, "theorem");
  const definition = parseCounter(value.definition, "definition");
  const lemma = parseCounter(value.lemma, "lemma");
  if (theorem === null || definition === null || lemma === null) return null;
  const settings: StatementNumbering = { within, theorem, definition, lemma };
  if (shareOrSubRepeats(settings)) return null;
  return {
    within,
    theorem: copyCounter(theorem),
    definition: copyCounter(definition),
    lemma: copyCounter(lemma),
  };
}

/** Statement numbering for a notebook that does not store one. Each call returns a new object. */
export function defaultStatementNumbering(): StatementNumbering {
  return {
    within: null,
    theorem: { relation: "own" },
    definition: { relation: "own" },
    lemma: { relation: "share", with: "theorem" },
  };
}

function sectionIndex(roots: readonly NumberNode[], depth: number): Map<string, number> {
  const index = new Map<string, number>();
  let next = 1;
  const walk = (nodes: readonly NumberNode[], at: number) => {
    for (const node of nodes) {
      if (at === depth) {
        index.set(node.id, next);
        next += 1;
      }
      walk(node.children, at + 1);
    }
  };
  walk(roots, 0);
  return index;
}

function listedKinds(extras: readonly ExtraStatementCounter[]): string[] {
  const kinds: string[] = [...statementKinds];
  for (const extra of extras) {
    if (!kinds.includes(extra.id)) kinds.push(extra.id);
  }
  return kinds;
}

function directDependents(
  owner: string,
  settings: StatementNumbering,
  extras: readonly ExtraStatementCounter[],
): string[] {
  const found: string[] = [];
  for (const kind of listedKinds(extras)) {
    const counter = counterOf(settings, kind, extras);
    if (counter.relation !== "sub") continue;
    if (resolveOwner(counter.of, settings, extras) === owner) found.push(kind);
  }
  return found;
}

function allDependents(
  owner: string,
  settings: StatementNumbering,
  extras: readonly ExtraStatementCounter[],
): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const queue = directDependents(owner, settings, extras);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined || seen.has(current)) continue;
    seen.add(current);
    found.push(current);
    queue.push(...directDependents(current, settings, extras));
  }
  return found;
}

function ownerParts(
  owner: string,
  settings: StatementNumbering,
  prefix: readonly number[],
  registers: ReadonlyMap<string, number>,
  seen: Set<string>,
  extras: readonly ExtraStatementCounter[],
): number[] {
  const counter = counterOf(settings, owner, extras);
  const value = registers.get(owner) ?? 0;
  if (counter.relation !== "sub" || seen.has(owner)) return [...prefix, value];
  seen.add(owner);
  const parent = resolveOwner(counter.of, settings, extras);
  return [...ownerParts(parent, settings, prefix, registers, seen, extras), value];
}

/**
 * The number of each statement in `occurrences`, in the order given.
 * Shares are resolved before a register steps. A repeated id keeps the later number.
 * The introduction is a separate call, with its own registers.
 * When `within` is a depth and the pages are numbered, the prefix is that
 * page's number through the depth. A page that stops one level short contributes
 * 0 for the missing depth. The counter begins again when the page at that depth
 * changes, or, on a shallower page, when the page itself changes.
 */
export function numberStatements(
  occurrences: readonly StatementOccurrence[],
  roots: readonly NumberNode[],
  settings: StatementNumbering,
  numbering?: NumberingSettings,
  extras: readonly ExtraStatementCounter[] = [],
): ReadonlyMap<string, StatementNumber> {
  const registers = new Map<string, number>();
  const keys = new Map<string, string>();
  const kinds: string[] = [...statementKinds];
  for (const extra of extras) {
    if (!kinds.includes(extra.id)) kinds.push(extra.id);
  }
  for (const occurrence of occurrences) {
    if (!kinds.includes(occurrence.kind)) kinds.push(occurrence.kind);
  }
  for (const kind of kinds) {
    const owner = resolveOwner(kind, settings, extras);
    if (counterOf(settings, owner, extras).relation === "share") continue;
    if (!registers.has(owner)) registers.set(owner, 0);
    if (counterOf(settings, owner, extras).relation === "own" && !keys.has(owner)) keys.set(owner, unsetKey);
  }

  const depth = settings.within;
  const numbered = depth !== null && numbering !== undefined && numbering.enabled;
  const sections = depth !== null && !numbered ? sectionIndex(roots, depth) : null;
  const pages = numbered && numbering !== undefined ? numberTree(roots, numbering) : null;
  const numbers = new Map<string, StatementNumber>();
  for (const occurrence of occurrences) {
    let prefix: readonly number[] = [];
    let prefixFormats: readonly NumeralFormat[] = [];
    let join: string | undefined;
    if (numbered && depth !== null && pages !== null && numbering !== undefined) {
      const anchor = occurrence.chain.length > depth ? (occurrence.chain[depth] ?? occurrence.pageId) : occurrence.pageId;
      const lead = indexPrefix(pages.get(occurrence.pageId) ?? null, depth, numbering);
      prefix = lead.values;
      prefixFormats = lead.formats;
      join = numbering.join;
      resetOwners(settings, registers, keys, anchor, kinds, extras);
    } else if (depth !== null && sections !== null) {
      let key = missingKey;
      prefix = [0];
      prefixFormats = ["arabic"];
      if (occurrence.chain.length > depth) {
        const id = occurrence.chain[depth] ?? "";
        const integer = sections.get(id);
        if (integer !== undefined) {
          key = id;
          prefix = [integer];
        }
      }
      resetOwners(settings, registers, keys, key, kinds, extras);
    }

    const owner = resolveOwner(occurrence.kind, settings, extras);
    registers.set(owner, (registers.get(owner) ?? 0) + 1);
    for (const dependent of allDependents(owner, settings, extras)) registers.set(dependent, 0);
    const parts = ownerParts(owner, settings, prefix, registers, new Set(), extras);
    numbers.set(occurrence.id, {
      kind: occurrence.kind,
      parts,
      formats: parts.map((_, index) => prefixFormats[index] ?? "arabic"),
      join,
    });
  }
  return numbers;
}

/** The page number through `depth`, with 0 for each depth the page does not reach. */
function indexPrefix(
  page: PageNumber | null,
  depth: number,
  numbering: NumberingSettings,
): { values: number[]; formats: NumeralFormat[] } {
  if (page === null) return { values: [], formats: [] };
  const shown = page.parts.filter((part) => part.shown && part.depth <= depth);
  const values = shown.map((part) => part.value);
  const formats = shown.map((part) => part.format);
  const reached = shown.reduce((deepest, part) => Math.max(deepest, part.depth), -1);
  const rules = page.range === "appendix" ? numbering.appendix : numbering.main;
  for (let missing = reached + 1; missing <= depth; missing += 1) {
    values.push(0);
    formats.push(rules[missing]?.format ?? "arabic");
  }
  return { values, formats };
}

function resetOwners(
  settings: StatementNumbering,
  registers: Map<string, number>,
  keys: Map<string, string>,
  key: string,
  kinds: readonly string[],
  extras: readonly ExtraStatementCounter[],
): void {
  for (const kind of kinds) {
    if (counterOf(settings, kind, extras).relation !== "own" || keys.get(kind) === key) continue;
    registers.set(kind, 0);
    keys.set(kind, key);
    for (const dependent of allDependents(kind, settings, extras)) registers.set(dependent, 0);
  }
}
