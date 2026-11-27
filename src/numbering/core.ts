/**
 * Walks a page tree and keeps counters.
 * It returns a structured number. It does not spell one, and it does not
 * assume that a number is the parts joined by a mark.
 * Statement counters are kept the same way: a structured number, not a spelling.
 */

import {
  appendixLevels,
  appendixRules,
  bookMainRules,
  defaultLevelRule,
  schemeLevels,
  type ExtraStatementCounter,
  type LevelName,
  type LevelRule,
  type MatterRange,
  type NumberingScheme,
  type NumberingSettings,
  type NumberNode,
  type NumberPart,
  type NumeralFormat,
  type PageNumber,
  type StatementCounter,
  type StatementKind,
  type StatementNumber,
  type StatementNumbering,
  type StatementOccurrence,
  statementKinds,
} from "./settings.ts";

const numeralFormats: readonly NumeralFormat[] = ["arabic", "roman", "Roman", "alph", "Alph"];
const numberingSchemes: readonly NumberingScheme[] = ["parts", "book", "article"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFormat(value: unknown): value is NumeralFormat {
  return typeof value === "string" && numeralFormats.some((format) => format === value);
}

function copyRule(rule: LevelRule): LevelRule {
  return { format: rule.format, shownBelow: rule.shownBelow, restarts: rule.restarts };
}

function copyRules(rules: readonly LevelRule[]): LevelRule[] {
  return rules.map((rule) => copyRule(rule));
}

function isScheme(value: unknown): value is NumberingScheme {
  return numberingSchemes.some((scheme) => scheme === value);
}

/**
 * A scheme named in the file, or one inferred from the length of `main`.
 * One level is an article, two is a book, and three or more is parts.
 */
function schemeFrom(value: unknown, mainLength: number): NumberingScheme {
  if (isScheme(value)) return value;
  if (mainLength === 1) return "article";
  if (mainLength === 2) return "book";
  return "parts";
}

/**
 * Keep the leading rules and drop the rest. A missing level takes the scheme's default.
 * The fit is by position. The names only choose the default of a level the file does not hold.
 */
function fitRules(rules: readonly LevelRule[], scheme: NumberingScheme, range: MatterRange): LevelRule[] {
  const names = range === "main" ? schemeLevels[scheme] : appendixLevels[scheme];
  return names.map((name, index) => {
    const rule = rules[index];
    if (rule === undefined) return defaultLevelRule(scheme, range, name);
    return rule;
  });
}

function rulesByName(names: readonly LevelName[], rules: readonly LevelRule[]): Map<LevelName, LevelRule> {
  const found = new Map<LevelName, LevelRule>();
  for (let index = 0; index < names.length; index += 1) {
    const name = names[index];
    const rule = rules[index];
    if (name === undefined || rule === undefined) continue;
    found.set(name, rule);
  }
  return found;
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
 * `scheme` may be omitted. A missing scheme, or a value other than `parts`,
 * `book`, or `article`, is inferred from the length of `main`: one level is an
 * article, two is a book, and three or more is parts. `main` and `appendix`
 * are then fitted to that scheme by position. Extra levels are dropped, and a
 * missing level takes `defaultLevelRule`. An empty `appendix` is filled.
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
  const scheme = schemeFrom(value.scheme, main.length);
  return {
    enabled: value.enabled,
    scheme,
    mainFrom,
    appendixFrom,
    backFrom,
    join: value.join,
    main: fitRules(main, scheme, "main"),
    appendix: fitRules(appendix, scheme, "appendix"),
    unnumbered,
  };
}

/**
 * The same numbering under `scheme`.
 * A level whose name the previous scheme had keeps that rule, in a new object.
 * A name the previous scheme did not have takes `defaultLevelRule`.
 * The appendix is mapped by the appendix names. `enabled`, the boundaries,
 * `join`, and `unnumbered` stay. The input and its rule objects are not changed.
 */
export function withScheme(settings: NumberingSettings, scheme: NumberingScheme): NumberingSettings {
  const main = rulesByName(schemeLevels[settings.scheme], settings.main);
  const appendix = rulesByName(appendixLevels[settings.scheme], settings.appendix);
  return {
    enabled: settings.enabled,
    scheme,
    mainFrom: settings.mainFrom,
    appendixFrom: settings.appendixFrom,
    backFrom: settings.backFrom,
    join: settings.join,
    main: schemeLevels[scheme].map((name) => {
      const rule = main.get(name);
      return rule === undefined ? defaultLevelRule(scheme, "main", name) : copyRule(rule);
    }),
    appendix: appendixLevels[scheme].map((name) => {
      const rule = appendix.get(name);
      return rule === undefined ? defaultLevelRule(scheme, "appendix", name) : copyRule(rule);
    }),
    unnumbered: [...settings.unnumbered],
  };
}

/** Numbering for a notebook that does not store one. Pages are not numbered. */
export function defaultNumbering(): NumberingSettings {
  return {
    enabled: false,
    scheme: "book",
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

/**
 * The level a numbered page stands at in `scheme`.
 * The level follows from the depth of the page's own component and from its range.
 */
export function pageLevel(number: PageNumber, scheme: NumberingScheme): LevelName | null {
  const own = number.parts[number.parts.length - 1];
  if (own === undefined) return null;
  const names = number.range === "main" ? schemeLevels[scheme] : appendixLevels[scheme];
  return names[own.depth] ?? null;
}

const statementKindSet = new Set<string>(statementKinds);

/** Whether `kind` is one of the preset statements. */
export function isStatementKind(kind: string): kind is StatementKind {
  return statementKindSet.has(kind);
}

/** A fresh copy of each preset counter, in the order the settings list them. */
export function formatStatementNumbering(statements: StatementNumbering): StatementNumbering {
  const formatted = {} as { -readonly [K in StatementKind]: StatementCounter };
  for (const kind of statementKinds) formatted[kind] = copyCounter(statements[kind]);
  return formatted;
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
 * visited. A missing preset other than those three is the default for that
 * kind, so a file written before the kind existed is still read. Unknown keys
 * are ignored.
 * `own` and `within` are read as `legacyOwn` states.
 * A sub may still name `of`. That name is ignored. The sub continues under the
 * previous statement that is not a sub.
 * The result is a fresh object.
 */
export function parseStatementNumbering(value: unknown): StatementNumbering | null {
  if (!isRecord(value)) return null;
  if (!("theorem" in value) || !("definition" in value) || !("lemma" in value)) return null;
  const own = legacyOwn(value);
  const defaults = defaultStatementNumbering();
  const settings = {} as { -readonly [K in StatementKind]: StatementCounter };
  for (const kind of statementKinds) {
    if (!(kind in value)) {
      settings[kind] = copyCounter(defaults[kind]);
      continue;
    }
    const counter = parseCounter(value[kind], kind, own);
    if (counter === null) return null;
    settings[kind] = counter;
  }
  if (shareRepeats(settings)) return null;
  return formatStatementNumbering(settings);
}

/**
 * Statement numbering for a folder that does not store one. Each call returns a new object.
 * Theorem begins with the page number. Definition, notation, proposition, corollary, lemma,
 * problem, and postulation share its register. Axiom and solution run through the book.
 * Example, note, and remark continue under the previous statement that is numbered within a page.
 */
export function defaultStatementNumbering(): StatementNumbering {
  const share = (): StatementCounter => ({ relation: "share", with: "theorem" });
  return {
    theorem: { relation: "page" },
    definition: share(),
    axiom: { relation: "book" },
    notation: share(),
    proposition: share(),
    corollary: share(),
    lemma: share(),
    problem: share(),
    example: { relation: "sub" },
    note: { relation: "sub" },
    remark: { relation: "sub" },
    postulation: share(),
    solution: { relation: "book" },
  };
}

type Lead = { values: number[]; formats: NumeralFormat[] };

/**
 * The prefix a statement within `page` prints.
 * The shown parts of the page come first. Each level of `rules` below the page is a zero.
 * That zero is the counter TeX prints for a level the cursor has not stepped, as section \(0\) at the head of a chapter.
 * A page with no number has an empty prefix. A page already at the last level gains no zero.
 */
function structuralLead(page: PageNumber | null, rules: readonly LevelRule[]): Lead {
  if (page === null) return { values: [], formats: [] };
  const values: number[] = [];
  const formats: NumeralFormat[] = [];
  for (const part of page.parts) {
    if (!part.shown) continue;
    values.push(part.value);
    formats.push(part.format);
  }
  const own = page.parts[page.parts.length - 1];
  if (own === undefined) return { values, formats };
  for (let depth = own.depth + 1; depth < rules.length; depth += 1) {
    const rule = rules[depth];
    if (rule === undefined) break;
    values.push(0);
    formats.push(rule.format);
  }
  return { values, formats };
}

type StatementHost = {
  key: string;
  page: PageNumber | null;
};

/**
 * The host of a page-relation statement.
 * The walk starts at the end of `chain`, which is the page, and moves toward the root.
 * An id in `unnumbered` is the shared register, with no prefix.
 * Otherwise the first id whose page number is present is the host. The register key is that id.
 * When no id has a number, the shared register is used and there is no prefix.
 * A page that is merely deeper than the numbered levels therefore keeps the nearest numbered ancestor.
 * A page that is unnumbered, or that has an unnumbered ancestor, keeps the shared register instead.
 */
function hostOf(
  chain: readonly string[],
  pages: ReadonlyMap<string, PageNumber | null>,
  unnumbered: ReadonlySet<string>,
): StatementHost {
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const id = chain[index];
    if (id === undefined) continue;
    if (unnumbered.has(id)) return { key: unnumberedKey, page: null };
    const page = pages.get(id) ?? null;
    if (page !== null) return { key: id, page };
  }
  return { key: unnumberedKey, page: null };
}

/** The structural prefix of `host`. Levels below the host are zero. A host without a number has none. */
function leadOf(host: StatementHost, numbering: NumberingSettings | null): Lead {
  if (host.page === null || numbering === null) return { values: [], formats: [] };
  const rules = host.page.range === "appendix" ? numbering.appendix : numbering.main;
  return structuralLead(host.page, rules);
}

/**
 * The number of each statement in `occurrences`, in the order given.
 * Shares are resolved before a register steps.
 * A statement through the book has one register and no prefix. It ignores the host.
 * A statement on a page takes its host from `chain`, which lists the ancestor
 * ids and then the page id. The walk starts at the page. An id in `unnumbered`
 * selects the shared register and no prefix. Otherwise the first id with a
 * page number is the host, and the register key is that id. The prefix is the
 * host's number, and each level of the structure below the host is zero. When
 * no id has a number, the shared register is used and there is no prefix. A
 * page that is only deeper than the rules therefore keeps a numbered ancestor,
 * already at the last level, and adds no zero. An unnumbered ancestor does not.
 * A sub does not step a register. It continues under the previous statement
 * that is numbered within a page, as that number and then 1, 2, 3, until a
 * statement that is not a sub appears. A statement through the book ends that
 * run and is not a parent. Before any parent, and after such a statement, the
 * parent is the host's prefix followed by 0.
 * When numbering is absent or disabled, a page relation has no prefix and uses
 * the shared register.
 * A repeated id keeps the later number.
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
  const unnumbered = new Set(active?.unnumbered ?? []);
  const registers = new Map<string, number>();
  const numbers = new Map<string, StatementNumber>();
  let previous: { parts: readonly number[]; formats: readonly NumeralFormat[] } | null = null;
  let subCount = 0;
  for (const occurrence of occurrences) {
    const owner = resolveOwner(occurrence.kind, settings, extras);
    const relation = counterOf(settings, owner, extras).relation;
    const host =
      pages === null || active === null
        ? { key: unnumberedKey, page: null }
        : hostOf(occurrence.chain, pages, unnumbered);
    const lead = leadOf(host, active);
    if (relation === "sub") {
      subCount += 1;
      const base = previous ?? { parts: [...lead.values, 0], formats: [...lead.formats, "arabic"] };
      numbers.set(occurrence.id, {
        kind: occurrence.kind,
        parts: [...base.parts, subCount],
        formats: [...base.formats, "arabic"],
        join,
      });
      continue;
    }

    const prefix = relation === "book" ? { values: [], formats: [] } : lead;
    const key = relation === "book" ? "" : host.key;
    const register = `${owner}\0${key}`;
    const value = (registers.get(register) ?? 0) + 1;
    registers.set(register, value);
    const parts = [...prefix.values, value];
    const formats: NumeralFormat[] = [...prefix.formats, "arabic"];
    previous = relation === "book" ? null : { parts, formats };
    subCount = 0;
    numbers.set(occurrence.id, { kind: occurrence.kind, parts, formats, join });
  }
  return numbers;
}
