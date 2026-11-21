/**
 * The statements added beside the built-in ones, the TeX environments added beside Proof,
 * and the macros of formulas.
 * A built-in statement has a fixed account. A statement added here, and a macro,
 * are written with the notation, and each carries an account of what it is.
 * A statement added here can be referenced, and it has a counter.
 * An environment is unnumbered. Proof is preset. One added here is a `form`.
 * qedstep and qed are preset marks in the text. They are not stored, and they are not macros.
 * The opened folder stores one notation for every notebook, and with it the labels of its lists.
 * A notebook file may still carry the same shape. This stage does not apply that copy.
 */

import type { StatementCounter, StatementKind } from "../numbering/settings.ts";
import { defaultListLabels, parseListLabels, type ListLabels } from "./lists.ts";

/** A statement the mathematics style already numbers. */
export type BuiltinEnvironment = {
  readonly id: StatementKind;
  readonly label: string;
  readonly description: string;
};

/** A statement this notebook adds. `id` is the kind stored on the statement. */
export type CustomEnvironment = {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly counter: StatementCounter;
};

/** A command a formula of this notebook may use. `name` has no backslash. `arguments` is how many it takes, from 0 to 9. `definition` is the TeX it renders as. */
export type NotebookMacro = {
  readonly name: string;
  readonly arguments: number;
  readonly definition: string;
  readonly description: string;
};

/** An unnumbered environment this notebook adds. `id` is the kind stored on the block. `label` is the head when the block's own head is empty. */
export type NotebookForm = {
  readonly id: string;
  readonly label: string;
  readonly description: string;
};

/** A mark the text places at the right of a line. It is not a macro. */
export type PresetMark = {
  readonly name: string;
  readonly renders: string;
  readonly description: string;
};

/** The words the preset statements show. A blank word is not stored. */
export type StatementWords = {
  readonly theorem: string;
  readonly definition: string;
  readonly lemma: string;
  readonly axiom: string;
};

/** The statements this notebook adds, the words of the preset statements, the environments it adds, the macros stored with it, and the labels of its lists. */
export type NotebookNotation = {
  readonly words: StatementWords;
  readonly environments: readonly CustomEnvironment[];
  readonly forms: readonly NotebookForm[];
  readonly macros: readonly NotebookMacro[];
  readonly lists: ListLabels;
};

export const builtinEnvironments: readonly BuiltinEnvironment[] = [
  {
    id: "theorem",
    label: "Theorem",
    description: "A proposition the book asserts, and the proof that follows it.",
  },
  {
    id: "definition",
    label: "Definition",
    description: "A name the book gives to a notion, and the condition that fixes the name.",
  },
  {
    id: "lemma",
    label: "Lemma",
    description: "A proposition proved in order to prove another.",
  },
  {
    id: "axiom",
    label: "Axiom",
    description: "A proposition the book takes without proof.",
  },
];

/** Proof is the preset environment. Its head is this word until the block replaces it. */
export const builtinForms: readonly NotebookForm[] = [
  {
    id: "proof",
    label: "Proof",
    description: "An argument that a statement holds. A head typed in the text replaces Proof.",
  },
];

/**
 * The two marks a text may place at the right of a line.
 * qedstep closes a stage of a proof. qed closes the proof.
 */
export const presetMarks: readonly PresetMark[] = [
  {
    name: "qedstep",
    renders: "\\Box",
    description: "A stage of a proof is complete.",
  },
  {
    name: "qed",
    renders: "\\blacksquare",
    description: "The proof is complete.",
  },
];

const builtinIds = new Set<string>(builtinEnvironments.map((item) => item.id));
const presetMarkNames = new Set<string>(presetMarks.map((item) => item.name));

/** The word a preset statement shows when the folder has not stored one. */
export function defaultStatementWords(): StatementWords {
  return { theorem: "Theorem", definition: "Definition", lemma: "Lemma", axiom: "Axiom" };
}

function isPreset(kind: string): kind is keyof StatementWords {
  return kind === "theorem" || kind === "definition" || kind === "lemma" || kind === "axiom";
}

/** The word a preset statement shows in `notation`, or the label of a statement it adds. An unknown kind is its id. */
export function statementWord(kind: string, notation: NotebookNotation): string {
  if (isPreset(kind)) return notation.words[kind];
  return notation.environments.find((item) => item.id === kind)?.label ?? kind;
}

let customLabels = new Map<string, string>();
let formLabels = new Map<string, string>();
let statementWords = defaultStatementWords();

/** The words the heads and the references use for statements this notebook adds. */
export function bindCustomLabels(environments: readonly CustomEnvironment[]): void {
  customLabels = new Map(environments.map((item) => [item.id, item.label]));
}

/** The words the heads and the references use for the preset statements. */
export function bindStatementWords(words: StatementWords): void {
  statementWords = {
    theorem: words.theorem,
    definition: words.definition,
    lemma: words.lemma,
    axiom: words.axiom,
  };
}

/** The word at the head of a statement. An unknown kind has none. A blank preset word is the built-in word. */
export function environmentWord(kind: string): string {
  if (isPreset(kind)) {
    const word = statementWords[kind].trim();
    if (word.length > 0) return word;
    return builtinEnvironments.find((item) => item.id === kind)?.label ?? kind;
  }
  return customLabels.get(kind) ?? "";
}

/** Kinds a document may treat as statements: the preset kinds, and these. */
export function statementKindSet(environments: readonly CustomEnvironment[]): Set<string> {
  const kinds = new Set<string>(builtinIds);
  for (const item of environments) kinds.add(item.id);
  return kinds;
}

/** The words the heads use for environments this notebook adds. Proof is not among them. */
export function bindFormLabels(forms: readonly NotebookForm[]): void {
  formLabels = new Map(forms.map((item) => [item.id, item.label]));
}

/** The word at the head of an environment when the block does not replace it. An unknown kind has none. */
export function formWord(kind: string): string {
  if (kind === "proof") return builtinForms[0]?.label ?? "Proof";
  return formLabels.get(kind) ?? "";
}

/** Kinds a document may treat as environments: proof, and these. */
export function formKindSet(forms: readonly NotebookForm[]): Set<string> {
  const kinds = new Set<string>(["proof"]);
  for (const item of forms) kinds.add(item.id);
  return kinds;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The counter a statement takes when it is added and no other counter is stored. It shares Theorem's register. */
function sharedWithTheorem(): StatementCounter {
  return { relation: "share", with: "theorem" };
}

function readCounter(value: unknown, self: string, own: "book" | "page"): StatementCounter {
  if (!isRecord(value)) return sharedWithTheorem();
  if (value.relation === "book" || value.relation === "page") return { relation: value.relation };
  if (value.relation === "own") return { relation: own };
  if (value.relation === "sub") return { relation: "sub" };
  if (
    value.relation === "share" &&
    typeof value.with === "string" &&
    /^[a-z][a-z0-9]*$/.test(value.with) &&
    value.with !== self
  ) {
    return { relation: "share", with: value.with };
  }
  return sharedWithTheorem();
}

function readWord(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed.length === 0 ? fallback : trimmed;
}

function readWords(value: unknown): StatementWords {
  const base = defaultStatementWords();
  if (!isRecord(value)) return base;
  return {
    theorem: readWord(value.theorem, base.theorem),
    definition: readWord(value.definition, base.definition),
    lemma: readWord(value.lemma, base.lemma),
    axiom: readWord(value.axiom, base.axiom),
  };
}

function environmentId(value: unknown): string | null {
  if (typeof value !== "string" || !/^[a-z][a-z0-9]*$/.test(value) || builtinIds.has(value)) return null;
  return value;
}

function macroName(value: unknown): string | null {
  if (typeof value !== "string" || !/^[A-Za-z]+$/.test(value) || presetMarkNames.has(value)) return null;
  return value;
}

function formId(value: unknown): string | null {
  if (typeof value !== "string" || !/^[a-z][a-z0-9]*$/.test(value) || value === "proof") return null;
  return value;
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function readForms(value: unknown): NotebookForm[] {
  if (!Array.isArray(value)) return [];
  const forms: NotebookForm[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = formId(item.id);
    const label = text(item.label)?.trim() ?? "";
    const description = text(item.description);
    if (id === null || label === "" || description === null || seen.has(id)) continue;
    seen.add(id);
    forms.push({ id, label, description });
  }
  return forms;
}

/**
 * Read a notation value.
 * The result is null when the value is not an object with the statement array and the macro array.
 * A missing environment array is an empty list, so a notebook written before environments keeps its statements.
 * An item that is not usable is left out. A repeated id or name keeps the first.
 * qed and qedstep are marks, so a formula command of either name is left out.
 * A counter stored as `own` reads as `own` says. The caller learns that from the
 * statement numbering stored beside it.
 */
export function parseNotation(value: unknown, own: "book" | "page" = "page"): NotebookNotation | null {
  if (!isRecord(value) || !Array.isArray(value.environments) || !Array.isArray(value.macros)) return null;
  const environments: CustomEnvironment[] = [];
  const seenIds = new Set<string>();
  for (const item of value.environments) {
    if (!isRecord(item)) continue;
    const id = environmentId(item.id);
    const label = text(item.label)?.trim() ?? "";
    const description = text(item.description);
    if (id === null || label === "" || description === null || seenIds.has(id)) continue;
    seenIds.add(id);
    environments.push({ id, label, description, counter: readCounter(item.counter, id, own) });
  }
  const macros: NotebookMacro[] = [];
  const seenNames = new Set<string>();
  for (const item of value.macros) {
    if (!isRecord(item)) continue;
    const name = macroName(item.name);
    const definition = text(item.definition);
    const description = text(item.description);
    if (name === null || definition === null || description === null || seenNames.has(name)) continue;
    seenNames.add(name);
    macros.push({ name, arguments: readArguments(item.arguments, definition), definition, description });
  }
  return { words: readWords(value.words), environments, forms: readForms(value.forms), macros, lists: parseListLabels(value.lists) };
}

/** Notation for a notebook that does not store one. Each call returns a new object. */
export function defaultNotation(): NotebookNotation {
  return { words: defaultStatementWords(), environments: [], forms: [], macros: [], lists: defaultListLabels() };
}

function readArguments(value: unknown, definition: string): number {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 9) return value;
  return argumentCount(definition);
}

function argumentCount(definition: string): number {
  let highest = 0;
  for (const match of definition.matchAll(/#(\d)/g)) {
    const value = Number(match[1]);
    if (value > highest) highest = value;
  }
  return Math.min(highest, 9);
}

/**
 * The commands that open a formula, so each macro is defined before the source.
 * A name that is not letters is left out. The argument count is the one stored
 * with the command, and it is at most 9.
 */
export function macroPreface(macros: readonly NotebookMacro[]): string {
  let preface = "";
  for (const macro of macros) {
    if (!/^[A-Za-z]+$/.test(macro.name) || presetMarkNames.has(macro.name)) continue;
    const count = Math.min(Math.max(0, Math.floor(macro.arguments)), 9);
    const mark = count > 0 ? `[${count}]` : "";
    preface += `\\newcommand{\\${macro.name}}${mark}{${macro.definition}}`;
  }
  return preface;
}
