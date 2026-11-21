/**
 * Completion of a formula's source.
 * A command and an environment name are offered while they are being typed.
 * An opening delimiter writes its closer, and the caret stays between them.
 */

/** A macro the folder adds. The name has no backslash. */
export type CompletionMacro = {
  readonly name: string;
  readonly arguments: number;
  readonly description: string;
};

/** A command or an environment the formula face already knows. */
export type CompletionName = { readonly name: string };

/** One row of the suggestion list. */
export type Suggestion = {
  readonly name: string;
  readonly arguments: number;
  readonly detail: string;
  readonly custom: boolean;
};

/** The word the caret is in. `from` is where a replacement starts. */
export type Stem =
  | { readonly kind: "command"; readonly from: number; readonly to: number; readonly prefix: string }
  | { readonly kind: "environment"; readonly from: number; readonly to: number; readonly prefix: string; readonly begin: boolean };

const OPENERS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const CLOSERS = new Set(Object.values(OPENERS));

/** How many rows the list shows. */
export const suggestionLimit = 8;

function lettersBefore(source: string, caret: number): { start: number; prefix: string } {
  let start = caret;
  while (start > 0 && /[A-Za-z]/.test(source[start - 1] ?? "")) start -= 1;
  return { start, prefix: source.slice(start, caret) };
}

function lettersAfter(source: string, caret: number): number {
  let end = caret;
  while (end < source.length && /[A-Za-z]/.test(source[end] ?? "")) end += 1;
  return end;
}

/**
 * The command or the environment name at `caret`.
 * A command begins at its backslash. An environment name is the letters inside `\begin{` or `\end{`.
 */
export function stemAt(source: string, caret: number): Stem | null {
  const { start, prefix } = lettersBefore(source, caret);
  const to = lettersAfter(source, caret);
  if (start > 0 && source[start - 1] === "{") {
    const head = source.slice(0, start - 1);
    const begin = /\\begin$/.test(head);
    const end = /\\end$/.test(head);
    if (begin || end) return { kind: "environment", from: start, to, prefix, begin };
  }
  if (start > 0 && source[start - 1] === "\\" && source[start - 2] !== "\\") {
    return { kind: "command", from: start - 1, to, prefix };
  }
  return null;
}

/**
 * How well `name` continues `prefix`. A lower score is closer.
 * The result is null when `name` does not begin with `prefix`.
 */
function score(name: string, prefix: string): number | null {
  if (!name.startsWith(prefix)) return null;
  return name.length - prefix.length;
}

/** The rows for `prefix`, best first, and no more than `limit`. */
export function suggestions(
  prefix: string,
  pool: readonly Suggestion[],
  limit = suggestionLimit,
): Suggestion[] {
  const ranked: { item: Suggestion; score: number }[] = [];
  for (const item of pool) {
    const value = score(item.name, prefix);
    if (value === null) continue;
    ranked.push({ item, score: value + (item.custom ? 0 : 1) });
  }
  ranked.sort((left, right) => left.score - right.score || left.item.name.localeCompare(right.item.name));
  return ranked.slice(0, limit).map((row) => row.item);
}

/** Commands the list may offer: the face's commands, with a folder macro taking the same name. */
export function commandPool(
  commands: readonly CompletionName[],
  macros: readonly CompletionMacro[],
): Suggestion[] {
  const pool = new Map<string, Suggestion>();
  for (const command of commands) {
    pool.set(command.name, { name: command.name, arguments: 0, detail: "", custom: false });
  }
  for (const macro of macros) {
    if (!/^[A-Za-z]+$/.test(macro.name)) continue;
    pool.set(macro.name, {
      name: macro.name,
      arguments: Math.min(Math.max(0, Math.floor(macro.arguments)), 9),
      detail: macro.description,
      custom: true,
    });
  }
  return [...pool.values()];
}

/** Environments the list may offer. */
export function environmentPool(environments: readonly CompletionName[]): Suggestion[] {
  return environments.map((item) => ({ name: item.name, arguments: 0, detail: "Environment", custom: false }));
}

/**
 * The source after `item` replaces `stem`, and where the caret then stands.
 * A macro with arguments leaves the caret in the first group.
 * `\begin` also writes the matching `\end` when it is not already there.
 */
export function applySuggestion(
  source: string,
  stem: Stem,
  item: Suggestion,
): { source: string; caret: number } {
  if (stem.kind === "command") {
    const groups = "{}".repeat(item.arguments);
    const insert = `\\${item.name}${groups}`;
    const caret = item.arguments > 0 ? stem.from + item.name.length + 2 : stem.from + insert.length;
    return { source: source.slice(0, stem.from) + insert + source.slice(stem.to), caret };
  }
  const rest = source.slice(stem.to);
  const closed = rest.startsWith("}");
  const name = `${item.name}${closed ? "" : "}"}`;
  let next = source.slice(0, stem.from) + name + rest;
  let caret = stem.from + item.name.length + 1;
  if (stem.begin && !next.includes(`\\end{${item.name}}`)) {
    next = `${next.slice(0, caret)}\n\n\\end{${item.name}}${next.slice(caret)}`;
    caret += 1;
  }
  return { source: next, caret };
}

/** An opening delimiter wraps the selection, or an empty pair, and the caret stands before the closer. */
export function closingPair(
  source: string,
  start: number,
  end: number,
  key: string,
): { source: string; caret: number } | null {
  const close = OPENERS[key];
  if (close === undefined) return null;
  const selected = source.slice(start, end);
  return {
    source: source.slice(0, start) + key + selected + close + source.slice(end),
    caret: start + 1 + selected.length,
  };
}

/** Typing a closer that is already the next character moves past it. */
export function overtypeCloser(
  source: string,
  start: number,
  end: number,
  key: string,
): { source: string; caret: number } | null {
  if (start !== end || !CLOSERS.has(key) || source[start] !== key) return null;
  return { source, caret: start + 1 };
}

/** Backspace between an empty pair removes both delimiters. */
export function pairBackspace(
  source: string,
  start: number,
  end: number,
): { source: string; caret: number } | null {
  if (start !== end || start === 0) return null;
  const open = source[start - 1] ?? "";
  const close = OPENERS[open];
  if (close === undefined || source[start] !== close) return null;
  return { source: source.slice(0, start - 1) + source.slice(start + 1), caret: start - 1 };
}
