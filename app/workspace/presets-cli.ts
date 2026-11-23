/**
 * The command that reports and refreshes the files Phereclus owns.
 * A changed file is listed and left in place. Moving it to the Trash is the window's work.
 */

import { lstat } from "node:fs/promises";
import { inspectPresets, refreshPresets } from "./presets.ts";
import type { PresetReport } from "../contract.ts";

export type PresetsArgs = { root: string; check: boolean } | { error: string };

/** `npm run presets -- <workspace> [--check]`. */
export function parsePresetsArgs(argv: readonly string[]): PresetsArgs {
  const check = argv.includes("--check");
  const rest = argv.filter((arg) => arg !== "--check");
  const root = rest[0];
  if (rest.length !== 1 || root === undefined || root.startsWith("-")) {
    return { error: "Usage: npm run presets -- <workspace> [--check]" };
  }
  return { root, check };
}

/** One line for the revision, then one line for each owned file. */
export function formatReport(report: PresetReport): string {
  const lines = report.files.map((file) => `${file.state}\t${file.name}`);
  if (report.newer) lines.unshift("newer");
  return `${lines.join("\n")}\n`;
}

/**
 * Print the report.
 * `--check` changes nothing. Otherwise a missing file is added and an out-of-date file is replaced.
 * The status is 2 when the arguments or the folder are wrong, 1 when a file is not current, and 0 when every file is.
 */
export async function presetsCommand(argv: readonly string[]): Promise<number> {
  const parsed = parsePresetsArgs(argv);
  if ("error" in parsed) {
    console.error(parsed.error);
    return 2;
  }
  try {
    const info = await lstat(parsed.root);
    if (!info.isDirectory()) {
      console.error("The workspace is not a folder.");
      return 2;
    }
  } catch {
    console.error("The workspace is not a folder.");
    return 2;
  }
  if (parsed.check) {
    const report = await inspectPresets(parsed.root);
    console.log(formatReport(report));
    const dirty = report.newer || report.files.some((file) => file.state !== "current");
    return dirty ? 1 : 0;
  }
  const before = await inspectPresets(parsed.root);
  if (before.newer) {
    console.log(formatReport(before));
    return 1;
  }
  const after = await refreshPresets(parsed.root);
  console.log(formatReport(after));
  return after.files.some((file) => file.state !== "current") ? 1 : 0;
}
