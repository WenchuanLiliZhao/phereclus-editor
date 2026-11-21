/**
 * The settings of an opened folder.
 * They stand in `settings.json` at the root, beside the notebook directories.
 * A notebook may still store statements and notation. This stage does not apply
 * those keys. How a notebook would replace this file is left open.
 */

import { randomBytes } from "node:crypto";
import { readFile, realpath, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  defaultStatementNumbering,
  legacyOwn,
  parseStatementNumbering,
  type StatementCounter,
} from "../../src/numbering/index.ts";
import { formatListLabels } from "../../src/notation/lists.ts";
import { defaultNotation, parseNotation, type NotebookForm, type NotebookMacro } from "../../src/notation/notation.ts";
import {
  SETTINGS_FILE,
  type WorkspaceSettings,
  type WorkspaceSettingsPatch,
} from "../contract.ts";

function invalid(): never {
  throw new Error("Invalid settings.");
}

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function writeAtomic(path: string, text: string): Promise<void> {
  const temporary = `${path}.tmp-${randomBytes(8).toString("hex")}`;
  await writeFile(temporary, text, "utf8");
  await rename(temporary, path);
}

function formatCounter(counter: StatementCounter): StatementCounter {
  if (counter.relation === "share") return { relation: "share", with: counter.with };
  return { relation: counter.relation };
}

/** Read a settings value. The result is null when either half cannot be read. */
export function parseWorkspaceSettings(value: unknown): WorkspaceSettings | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as { statements?: unknown; notation?: unknown };
  const statements = parseStatementNumbering(record.statements);
  const notation = parseNotation(record.notation, legacyOwn(record.statements));
  if (statements === null || notation === null) return null;
  return { statements, notation };
}

/** Settings for a folder that does not store them. Each call returns a new object. */
export function defaultWorkspaceSettings(): WorkspaceSettings {
  return { statements: defaultStatementNumbering(), notation: defaultNotation() };
}

/**
 * The text of the settings file, with a trailing newline.
 * The keys are statements, then notation.
 */
export function formatWorkspaceSettings(settings: WorkspaceSettings): string {
  return (
    JSON.stringify(
      {
        statements: {
          theorem: formatCounter(settings.statements.theorem),
          definition: formatCounter(settings.statements.definition),
          lemma: formatCounter(settings.statements.lemma),
          axiom: formatCounter(settings.statements.axiom),
        },
        notation: {
          words: {
            theorem: settings.notation.words.theorem,
            definition: settings.notation.words.definition,
            lemma: settings.notation.words.lemma,
            axiom: settings.notation.words.axiom,
          },
          environments: settings.notation.environments.map((item) => ({
            id: item.id,
            label: item.label,
            description: item.description,
            counter: formatCounter(item.counter),
          })),
          forms: settings.notation.forms.map((item: NotebookForm) => ({
            id: item.id,
            label: item.label,
            description: item.description,
          })),
          macros: settings.notation.macros.map((item: NotebookMacro) => ({
            name: item.name,
            arguments: item.arguments,
            definition: item.definition,
            description: item.description,
          })),
          lists: formatListLabels(settings.notation.lists),
        },
      },
      null,
      2,
    ) + "\n"
  );
}

/**
 * The settings at `root`.
 * A missing file, a file that is not JSON, and a file that is not settings are the default.
 * The default is not written back.
 */
export async function readSettings(root: string): Promise<WorkspaceSettings> {
  const path = join(await realpath(root), SETTINGS_FILE);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if (isEnoent(error)) return defaultWorkspaceSettings();
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return defaultWorkspaceSettings();
  }
  return parseWorkspaceSettings(parsed) ?? defaultWorkspaceSettings();
}

/**
 * Apply a patch and write the file.
 * A field the patch does not name is left as it is.
 * A patch that is not settings throws `Invalid settings.`
 */
export async function updateSettings(root: string, patch: WorkspaceSettingsPatch): Promise<WorkspaceSettings> {
  const current = await readSettings(root);
  const next = parseWorkspaceSettings({
    statements: patch.statements ?? current.statements,
    notation: patch.notation ?? current.notation,
  });
  if (next === null) invalid();
  await writeAtomic(join(await realpath(root), SETTINGS_FILE), formatWorkspaceSettings(next));
  return next;
}
