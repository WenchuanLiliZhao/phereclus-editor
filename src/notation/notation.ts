/**
 * The statements added beside the built-in ones, the TeX environments added beside Proof,
 * and the macros of formulas.
 * A built-in statement has a fixed account. A statement added here, and a macro,
 * are written with the notation, and each carries an account of what it is.
 * A statement added here can be referenced, and it has a counter.
 * An environment is unnumbered. Proof and Paragraph are preset. One added here is a `form`.
 * qedstep and qed are preset marks in the text. They are not stored, and they are not macros.
 * The opened folder stores one notation for every notebook, and with it the labels of its lists and the ink of a reference.
 * A notebook file may still carry the same shape. This stage does not apply that copy.
 */

import { statementKinds, type StatementCounter, type StatementKind } from "../numbering/settings.ts";
import { defaultListLabels, formatListLabels, parseListLabels, type ListLabels } from "./lists.ts";

/** The body of a statement or an environment. `normal` is the voice of the sheet. */
export type BodyVoice = "normal" | "italic";

/** Whether a title is italic, whether it is bold, and the body under it. */
export type FormFace = {
  readonly titleItalic: boolean;
  readonly titleBold: boolean;
  readonly body: BodyVoice;
};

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
  readonly body: BodyVoice;
};

/** A command a formula of this notebook may use. `name` has no backslash. `arguments` is how many it takes, from 0 to 9. `definition` is the TeX it renders as. */
export type NotebookMacro = {
  readonly name: string;
  readonly arguments: number;
  readonly definition: string;
  readonly description: string;
};

/** The name of an unnumbered environment, before its face. */
export type FormAccount = {
  readonly id: string;
  readonly label: string;
  readonly description: string;
};

/** An unnumbered environment this notebook adds. `id` is the kind stored on the block. `label` is the head when the block's own head is empty. */
export type NotebookForm = FormAccount & FormFace;

/** A mark the text places at the right of a line. It is not a macro. */
export type PresetMark = {
  readonly name: string;
  readonly renders: string;
  readonly description: string;
};

/** The words the preset statements show. A blank word is not stored. */
export type StatementWords = { readonly [K in StatementKind]: string };

/** The body of each preset statement. */
export type StatementVoices = { readonly [K in StatementKind]: BodyVoice };

/** The face of each preset environment. */
export type FormFaces = {
  readonly proof: FormFace;
  readonly paragraph: FormFace;
};

/**
 * The inks a reference may take.
 * `inherit` takes the color of the text around the reference, and it stands before the pigments.
 * The pigments follow in the order of the card. `blue` is the one a folder starts with.
 */
export const referenceInks = ["inherit", "red", "orange", "yellow", "green", "cyan", "blue", "purple"] as const;

/** `inherit`, or one pigment of the card. A pigment names the variable of that pigment. */
export type ReferenceInk = (typeof referenceInks)[number];

const referenceInkSet = new Set<string>(referenceInks);

/** The ink named by `value`. Any other value is the blue a folder starts with. */
export function referenceInkOf(value: unknown): ReferenceInk {
  if (typeof value === "string" && referenceInkSet.has(value)) return value as ReferenceInk;
  return "blue";
}

/** The statements this notebook adds, the words and bodies of the preset statements, the environments it adds, the macros stored with it, the labels of its lists, and the ink of a reference. */
export type NotebookNotation = {
  readonly words: StatementWords;
  readonly voices: StatementVoices;
  readonly faces: FormFaces;
  readonly environments: readonly CustomEnvironment[];
  readonly forms: readonly NotebookForm[];
  readonly macros: readonly NotebookMacro[];
  readonly lists: ListLabels;
  readonly reference: ReferenceInk;
};

/** The statements and forms whose faces the reading draws. A kind that is absent is the sheet. */
export type ReadingFace = {
  readonly statements: ReadonlyMap<string, BodyVoice>;
  readonly forms: ReadonlyMap<string, FormFace>;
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
    id: "axiom",
    label: "Axiom",
    description: "A proposition the book takes without proof.",
  },
  {
    id: "notation",
    label: "Notation",
    description: "A convention for how a sign is written.",
  },
  {
    id: "proposition",
    label: "Proposition",
    description: "A result the book asserts and proves, of less weight than a theorem.",
  },
  {
    id: "corollary",
    label: "Corollary",
    description: "A result that follows from a statement already proved.",
  },
  {
    id: "lemma",
    label: "Lemma",
    description: "A proposition proved in order to prove another.",
  },
  {
    id: "problem",
    label: "Problem",
    description: "A claim the book sets down and does not prove in the text.",
  },
  {
    id: "example",
    label: "Example",
    description: "An illustration of the preceding statement.",
  },
  {
    id: "note",
    label: "Note",
    description: "A short note on the preceding statement.",
  },
  {
    id: "remark",
    label: "Remark",
    description: "An aside on the preceding statement.",
  },
  {
    id: "postulation",
    label: "Postulation",
    description: "A working assumption the book takes, short of an axiom.",
  },
  {
    id: "solution",
    label: "Solution",
    description: "The resolution of a problem. Its counter runs through the book.",
  },
];

/** Proof and Paragraph are the preset environments. The head is this word until the block replaces it. */
export const builtinForms: readonly FormAccount[] = [
  {
    id: "proof",
    label: "Proof",
    description: "An argument that a statement holds. A head typed in the text replaces Proof.",
  },
  {
    id: "paragraph",
    label: "Paragraph",
    description: "An unnumbered block whose head is a title. The title is bold, and the body is the voice of the sheet.",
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
const builtinFormIds = new Set<string>(builtinForms.map((item) => item.id));
const presetMarkNames = new Set<string>(presetMarks.map((item) => item.name));
/** The word a preset statement shows when the folder has not stored one. */
export function defaultStatementWords(): StatementWords {
  return freshWords();
}

function freshWords(): { -readonly [K in StatementKind]: string } {
  const words = {} as { -readonly [K in StatementKind]: string };
  for (const item of builtinEnvironments) words[item.id] = item.label;
  return words;
}

/** The body each preset statement starts with. Each kind starts in the voice of the sheet. */
export function defaultStatementVoices(): StatementVoices {
  return freshVoices();
}

function freshVoices(): { -readonly [K in StatementKind]: BodyVoice } {
  const voices = {} as { -readonly [K in StatementKind]: BodyVoice };
  for (const kind of statementKinds) voices[kind] = "normal";
  return voices;
}

/** The face Proof starts with: an italic title, not bold, and a body in the voice of the sheet. */
export function defaultProofFace(): FormFace {
  return { titleItalic: true, titleBold: false, body: "normal" };
}

/** The face Paragraph starts with: a bold title in the voice of the sheet, and a body in that voice. */
export function defaultParagraphFace(): FormFace {
  return { titleItalic: false, titleBold: true, body: "normal" };
}

/** The face of each preset environment. Each call returns a new object. */
export function defaultFormFaces(): FormFaces {
  return { proof: defaultProofFace(), paragraph: defaultParagraphFace() };
}

function isPreset(kind: string): kind is StatementKind {
  return builtinIds.has(kind);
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
  const next = freshWords();
  for (const kind of statementKinds) next[kind] = words[kind];
  statementWords = next;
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

/** The words the heads use for environments this notebook adds. Proof and Paragraph are not among them. */
export function bindFormLabels(forms: readonly NotebookForm[]): void {
  formLabels = new Map(forms.map((item) => [item.id, item.label]));
}

/** The word at the head of an environment when the block does not replace it. An unknown kind has none. */
export function formWord(kind: string): string {
  const preset = builtinForms.find((item) => item.id === kind);
  if (preset) return preset.label;
  return formLabels.get(kind) ?? "";
}

/** Kinds a document may treat as environments: the preset forms, and these. */
export function formKindSet(forms: readonly NotebookForm[]): Set<string> {
  const kinds = new Set<string>(builtinFormIds);
  for (const item of forms) kinds.add(item.id);
  return kinds;
}

/** The faces the reading draws for this notation. Preset kinds are present, and so is each one the folder adds. */
export function readingFaceOf(notation: NotebookNotation): ReadingFace {
  const statements = new Map<string, BodyVoice>();
  for (const kind of statementKinds) statements.set(kind, notation.voices[kind]);
  for (const item of notation.environments) statements.set(item.id, item.body);
  const forms = new Map<string, FormFace>();
  forms.set("proof", notation.faces.proof);
  forms.set("paragraph", notation.faces.paragraph);
  for (const item of notation.forms) {
    forms.set(item.id, { titleItalic: item.titleItalic, titleBold: item.titleBold, body: item.body });
  }
  return { statements, forms };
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
  const words = freshWords();
  if (!isRecord(value)) return words;
  for (const kind of statementKinds) words[kind] = readWord(value[kind], words[kind]);
  return words;
}

function readBody(value: unknown, fallback: BodyVoice): BodyVoice {
  if (value === "normal" || value === "italic") return value;
  return fallback;
}

function readVoices(value: unknown): StatementVoices {
  const voices = freshVoices();
  if (!isRecord(value)) return voices;
  for (const kind of statementKinds) voices[kind] = readBody(value[kind], voices[kind]);
  return voices;
}

function readFace(value: unknown, fallback: FormFace): FormFace {
  if (!isRecord(value)) return { ...fallback };
  return {
    titleItalic: typeof value.titleItalic === "boolean" ? value.titleItalic : fallback.titleItalic,
    titleBold: typeof value.titleBold === "boolean" ? value.titleBold : fallback.titleBold,
    body: readBody(value.body, fallback.body),
  };
}

function readFaces(value: unknown): FormFaces {
  const faces = defaultFormFaces();
  if (!isRecord(value)) return faces;
  return {
    proof: readFace(value.proof, faces.proof),
    paragraph: readFace(value.paragraph, faces.paragraph),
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
  if (typeof value !== "string" || !/^[a-z][a-z0-9]*$/.test(value) || builtinFormIds.has(value)) return null;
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
    const face = readFace(item, defaultProofFace());
    forms.push({ id, label, description, titleItalic: face.titleItalic, titleBold: face.titleBold, body: face.body });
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
    environments.push({
      id,
      label,
      description,
      counter: readCounter(item.counter, id, own),
      body: readBody(item.body, "normal"),
    });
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
  return {
    words: readWords(value.words),
    voices: readVoices(value.voices),
    faces: readFaces(value.faces),
    environments,
    forms: readForms(value.forms),
    macros,
    lists: parseListLabels(value.lists),
    reference: referenceInkOf(value.reference),
  };
}

/** Notation for a notebook that does not store one. Each call returns a new object. */
export function defaultNotation(): NotebookNotation {
  return {
    words: defaultStatementWords(),
    voices: defaultStatementVoices(),
    faces: defaultFormFaces(),
    environments: [],
    forms: [],
    macros: [],
    lists: defaultListLabels(),
    reference: "blue",
  };
}

function formatCounter(counter: StatementCounter): StatementCounter {
  if (counter.relation === "share") return { relation: "share", with: counter.with };
  return { relation: counter.relation };
}

function formatFace(face: FormFace): FormFace {
  return { titleItalic: face.titleItalic, titleBold: face.titleBold, body: face.body };
}

/**
 * The notation object the settings file and a notebook file write.
 * The keys are words, voices, faces, environments, forms, macros, and lists.
 * The reference ink is written only when it is not the blue a folder starts with.
 */
export function formatNotation(notation: NotebookNotation) {
  const stored = {
    words: Object.fromEntries(statementKinds.map((kind) => [kind, notation.words[kind]])),
    voices: Object.fromEntries(statementKinds.map((kind) => [kind, notation.voices[kind]])),
    faces: {
      proof: formatFace(notation.faces.proof),
      paragraph: formatFace(notation.faces.paragraph),
    },
    environments: notation.environments.map((item) => ({
      id: item.id,
      label: item.label,
      description: item.description,
      counter: formatCounter(item.counter),
      body: item.body,
    })),
    forms: notation.forms.map((item) => ({
      id: item.id,
      label: item.label,
      description: item.description,
      titleItalic: item.titleItalic,
      titleBold: item.titleBold,
      body: item.body,
    })),
    macros: notation.macros.map((item: NotebookMacro) => ({
      name: item.name,
      arguments: item.arguments,
      definition: item.definition,
      description: item.description,
    })),
    lists: formatListLabels(notation.lists),
  };
  if (notation.reference === "blue") return stored;
  return { ...stored, reference: notation.reference };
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
