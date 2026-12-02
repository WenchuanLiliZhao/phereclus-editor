/**
 * The files Phereclus owns in a workspace, and the revision of those files.
 * `.phereclus/presets.json` records the revision that last prepared the folder.
 * The history is the SHA-256 of each owned file at each revision. A file that
 * still matches an older revision can be replaced. A file that matches none
 * was changed by the person.
 */

import { createHash, randomBytes } from "node:crypto";
import { lstat, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { PresetReport, PresetState } from "../contract.ts";
import agentsText from "./template/AGENTS.md?raw";
import figuresSkill from "./template/skills/figures/SKILL.md?raw";
import notebookSkill from "./template/skills/notebook/SKILL.md?raw";
import pageSkill from "./template/skills/page/SKILL.md?raw";
import skillsAgentsText from "./template/skills-AGENTS.md?raw";
import workspaceSkill from "./template/skills/workspace/SKILL.md?raw";
import rulesAgentsText from "./template/rules-AGENTS.md?raw";
import userAgentsText from "./template/user-AGENTS.md?raw";
import userRulesText from "./template/user-rules-AGENTS.md?raw";

/** The revision of the files this editor writes. */
export const PRESETS_REV = 15;

/** The directory of the workspace record, the same directory `create.ts` names. */
const RECORD_DIR = ".phereclus";

/** The name of the revision file, inside the workspace record directory. */
export const PRESETS_FILE = "presets.json";

/** The revision file, from the workspace root. */
export const PRESETS_PATH = `${RECORD_DIR}/${PRESETS_FILE}`;

/** The person's skill registry. It is written when missing and never replaced. */
export const USER_AGENTS_PATH = ".agents/skills/user/AGENTS.md";

/** The person's rule registry. It is written when missing and never replaced. */
export const USER_RULES_PATH = ".agents/rules/user/AGENTS.md";

const OWNED: readonly (readonly [string, string])[] = [
  ["AGENTS.md", agentsText],
  [".agents/skills/phereclus/AGENTS.md", skillsAgentsText],
  [".agents/skills/phereclus/workspace/SKILL.md", workspaceSkill],
  [".agents/skills/phereclus/notebook/SKILL.md", notebookSkill],
  [".agents/skills/phereclus/page/SKILL.md", pageSkill],
  [".agents/skills/phereclus/figures/SKILL.md", figuresSkill],
  [".agents/rules/phereclus/AGENTS.md", rulesAgentsText],
];

const USER_FILES: readonly (readonly [string, string])[] = [
  [USER_AGENTS_PATH, userAgentsText],
  [USER_RULES_PATH, userRulesText],
];

/** The files Phereclus owns, by path from the workspace root. */
export function ownedPresets(): ReadonlyMap<string, string> {
  return new Map(OWNED);
}

/** The text of the person's skill registry when it is first written. */
export function userAgentsTemplate(): string {
  return userAgentsText;
}

/** The text of the person's rule registry when it is first written. */
export function userRulesTemplate(): string {
  return userRulesText;
}

/** The person's registries, by path from the workspace root. Each is written when missing and never replaced. */
export function userPresets(): ReadonlyMap<string, string> {
  return new Map(USER_FILES);
}

/** The text of the revision file. */
export function presetsRecordText(rev: number): string {
  return `${JSON.stringify({ rev }, null, 2)}\n`;
}

/**
 * SHA-256 of each owned file at each revision, in hex.
 * Revision 1 is the templates before the person's registry moved out of `AGENTS.md`.
 * Revision 3 records the page skill after a footnote became a node.
 * Revision 4 points the root `AGENTS.md` at the skill and rule directories, and adds `AGENTS.md` under `.agents/skills/phereclus/` and `.agents/rules/phereclus/`.
 * Revision 5 records the page skill after a table could be inserted and merged.
 * Revision 6 records the workspace, notebook, and page skills after the preset statements and their faces.
 * Revision 7 records the notebook skill after a notebook named its structure.
 * Revision 8 records the page skill after a page could be referenced.
 * Revision 9 records the workspace skill after a reference took an ink.
 * Revision 10 records the workspace skill after a reference could inherit its text color.
 * Revision 11 records the page skill after a reference could store a snapshot.
 * Revision 12 restores the page skill of revision 10, because a reference no longer stores a snapshot.
 * Revision 13 records the workspace and page skills after a proof drew its own qed.
 * Revision 14 records the page skill after that square became open.
 * Revision 15 records the workspace and page skills after the editor began to watch the disk.
 * The entry for `PRESETS_REV` is the templates this editor writes.
 */
export const PRESET_HISTORY: readonly { rev: number; sha256: Readonly<Record<string, string>> }[] = [
  {
    rev: 1,
    sha256: {
      "AGENTS.md": "ba74808e35a93700e5b0fcb4fccfcd28fb3493c22ba37976146670a713ab1704",
      ".agents/skills/phereclus/workspace/SKILL.md": "a721b1a7ce86dd08718fa00673a10512b41fb6bf4de3076ee89f12f5b77945d6",
      ".agents/skills/phereclus/notebook/SKILL.md": "97fb9f9865d43205e7f7974753c84ec7458be2c3e6fb1d912837bee886d07277",
      ".agents/skills/phereclus/page/SKILL.md": "9ae12ce8cbebb0f8722ec811c6a20c274a50bf614fa43e3247d8644f9e6a060a",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
    },
  },
  {
    rev: 2,
    sha256: {
      "AGENTS.md": "ddf61b17e5dd02e0760ded752193dbdad858dc59e85caf427351ab6c365e75d4",
      ".agents/skills/phereclus/workspace/SKILL.md": "34350298ca0f9f1af02b7c0facdb9eacc47c466a1154916b2f4b798dad872b3f",
      ".agents/skills/phereclus/notebook/SKILL.md": "97fb9f9865d43205e7f7974753c84ec7458be2c3e6fb1d912837bee886d07277",
      ".agents/skills/phereclus/page/SKILL.md": "9ae12ce8cbebb0f8722ec811c6a20c274a50bf614fa43e3247d8644f9e6a060a",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
    },
  },
  {
    rev: 3,
    sha256: {
      "AGENTS.md": "ddf61b17e5dd02e0760ded752193dbdad858dc59e85caf427351ab6c365e75d4",
      ".agents/skills/phereclus/workspace/SKILL.md": "34350298ca0f9f1af02b7c0facdb9eacc47c466a1154916b2f4b798dad872b3f",
      ".agents/skills/phereclus/notebook/SKILL.md": "97fb9f9865d43205e7f7974753c84ec7458be2c3e6fb1d912837bee886d07277",
      ".agents/skills/phereclus/page/SKILL.md": "f7ee10f1ed4e6d12522e771846efdd5dcf5018114cb53d031c433d5b0578071d",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
    },
  },
  {
    rev: 4,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "e3d638ae12b459ef3b1cb04f8d85ac98cad5f2f883347b255a602b082105c9fa",
      ".agents/skills/phereclus/notebook/SKILL.md": "97fb9f9865d43205e7f7974753c84ec7458be2c3e6fb1d912837bee886d07277",
      ".agents/skills/phereclus/page/SKILL.md": "f7ee10f1ed4e6d12522e771846efdd5dcf5018114cb53d031c433d5b0578071d",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 5,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "b06e61ccda5c53fd369309443b789da05adce65a442d7aed6173345a5c5737fe",
      ".agents/skills/phereclus/notebook/SKILL.md": "97fb9f9865d43205e7f7974753c84ec7458be2c3e6fb1d912837bee886d07277",
      ".agents/skills/phereclus/page/SKILL.md": "667fb8c86ff19511bbdaa9125477f53682752cb9f0c997923f63dc5c4f8255f0",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 6,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "df78ae9a820f61ea5e548331e478c5bfaf62c49260c617467fbb9471a59f8b0a",
      ".agents/skills/phereclus/notebook/SKILL.md": "ec7e24d5cb442f6e0432afd1deba3f6a6a2e1b0fc95234a12bf16dd2552f5b20",
      ".agents/skills/phereclus/page/SKILL.md": "051ffcd7f43df81417e5a47b045ac74f78a08722464aef1c80c690338a2519ee",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 7,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "df78ae9a820f61ea5e548331e478c5bfaf62c49260c617467fbb9471a59f8b0a",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "051ffcd7f43df81417e5a47b045ac74f78a08722464aef1c80c690338a2519ee",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 8,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "df78ae9a820f61ea5e548331e478c5bfaf62c49260c617467fbb9471a59f8b0a",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "af156b6c0d8d214499ec0f98595c281389a59018e46fd9a64a5450701dca3fcb",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 9,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "05c93a5439f1835292a550fd46260dfafd84aa3f0e118a1e9697f4472c455c80",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "af156b6c0d8d214499ec0f98595c281389a59018e46fd9a64a5450701dca3fcb",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 10,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "189f21bf3ed5582cee82d15bfeb44aa453157cb5307ce5774ace0f21863cdadc",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "af156b6c0d8d214499ec0f98595c281389a59018e46fd9a64a5450701dca3fcb",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 11,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "189f21bf3ed5582cee82d15bfeb44aa453157cb5307ce5774ace0f21863cdadc",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "e299d1f4d547f1fc8408915e0ead54e0b9545ec9aefc530598d174dd30e1c090",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 12,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "189f21bf3ed5582cee82d15bfeb44aa453157cb5307ce5774ace0f21863cdadc",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "af156b6c0d8d214499ec0f98595c281389a59018e46fd9a64a5450701dca3fcb",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 13,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "bf2d8801bc58bc69c4295c05d061376595f5a98d2f7403320a805bc5f26614f1",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "13aa2a5f22a54380667fe5a7c9265d5744fc26cc3ef36c66a740c7e5b3f18948",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 14,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "bf2d8801bc58bc69c4295c05d061376595f5a98d2f7403320a805bc5f26614f1",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "f84266d23c28325da7b9b808e96465c9c87828b749e1acb0e381db2a7b855385",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
  {
    rev: 15,
    sha256: {
      "AGENTS.md": "28a01855e23dce857eaf264522966269e611da4b92d625908a01f96c9e2ffc06",
      ".agents/skills/phereclus/AGENTS.md": "3bfc24d960925340f64294c0c5098ecc8d874f006d8d3c03782caef5522abb99",
      ".agents/skills/phereclus/workspace/SKILL.md": "df06b740329440ed1befa246e66853b0436133bbff4605a4a6fd56cf48a0b232",
      ".agents/skills/phereclus/notebook/SKILL.md": "93b531c01adb3ec1b81bac3e677a9e6825d5dd527971283abfd0ee20287dc0de",
      ".agents/skills/phereclus/page/SKILL.md": "9f08fcf0d046469ce43086678f997392653e2c5fe32fd79e401d6d249fb8b229",
      ".agents/skills/phereclus/figures/SKILL.md": "1dc14eb6b12461a5a665d70318d7ab6f2e5f2bed602be4f4ca3e22b537e26307",
      ".agents/rules/phereclus/AGENTS.md": "6c52ba1f8f1b964ce3dabaedfe3ccfc52bf675e182e78a890a4e552849914ef5",
    },
  },
];

/** Moves one file aside. The window passes the system trash. */
export type TrashFile = (path: string) => Promise<void>;

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function readRegular(path: string): Promise<string | null> {
  try {
    const info = await lstat(path);
    if (!info.isFile()) return null;
  } catch (error) {
    if (isEnoent(error)) return null;
    throw error;
  }
  return readFile(path, "utf8");
}

function currentHash(name: string): string | null {
  const text = ownedPresets().get(name);
  if (text === undefined) return null;
  return sha256(text);
}

function knownHash(name: string, hash: string): boolean {
  return PRESET_HISTORY.some((entry) => entry.sha256[name] === hash);
}

function stateOf(name: string, text: string | null): PresetState {
  if (text === null) return "missing";
  const hash = sha256(text);
  if (hash === currentHash(name)) return "current";
  if (knownHash(name, hash)) return "outdated";
  return "modified";
}

function recordedRev(text: string | null): number | null {
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const rev = (parsed as { rev?: unknown }).rev;
    if (typeof rev === "number" && Number.isInteger(rev) && rev >= 1) return rev;
  } catch {
    return null;
  }
  return null;
}

/** The state of each file Phereclus owns. `newer` means a later editor prepared the folder. */
export async function inspectPresets(root: string): Promise<PresetReport> {
  const rev = recordedRev(await readRegular(join(root, PRESETS_PATH)));
  const files = [];
  for (const [name] of OWNED) {
    files.push({ name, state: stateOf(name, await readRegular(join(root, name))) });
  }
  return { newer: rev !== null && rev > PRESETS_REV, files };
}

const USER_SKILLS = "## User skills";

/**
 * The data rows of the User skills table in an older `AGENTS.md`.
 * The header and the rule are not rows. A file without that section has none.
 */
export function userSkillRows(agents: string): readonly string[] {
  const at = agents.indexOf(USER_SKILLS);
  if (at < 0) return [];
  const rows: string[] = [];
  let inTable = false;
  let pastRule = false;
  for (const line of agents.slice(at).split("\n")) {
    if (!inTable) {
      if (line.startsWith("| Skill |")) inTable = true;
      continue;
    }
    if (!pastRule) {
      if (/^\|\s*-+/.test(line)) pastRule = true;
      continue;
    }
    if (!line.startsWith("|")) break;
    const trimmed = line.trim();
    if (trimmed.length > 0) rows.push(trimmed);
  }
  return rows;
}

async function writeAtomic(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${randomBytes(8).toString("hex")}`;
  await writeFile(temporary, text, "utf8");
  await rename(temporary, path);
}

async function mergeUserRows(root: string, rows: readonly string[]): Promise<void> {
  const file = join(root, USER_AGENTS_PATH);
  const existing = await readRegular(file);
  const present = new Set((existing ?? "").split("\n").map((line) => line.trim()));
  const extra = rows.filter((row) => !present.has(row));
  if (existing !== null && extra.length === 0) return;
  const base = existing ?? userAgentsText;
  const body = base.endsWith("\n") ? base : `${base}\n`;
  const text = extra.length === 0 ? body : `${body}${extra.join("\n")}\n`;
  await writeAtomic(file, text);
}

/**
 * Bring the owned files up to this revision.
 * A missing file is added. An out-of-date file is replaced.
 * A changed file is given to `trash` and then replaced. Without `trash`, a changed file is left in place.
 * Rows the person added under User skills are copied into the person's skill registry first.
 * The person's rule registry is written when it is missing, and an existing one is left in place.
 * A folder prepared by a later revision is left untouched.
 */
export async function refreshPresets(root: string, trash?: TrashFile): Promise<PresetReport> {
  const before = await inspectPresets(root);
  if (before.newer) return before;
  const agents = await readRegular(join(root, "AGENTS.md"));
  await mergeUserRows(root, agents === null ? [] : userSkillRows(agents));
  const rules = userPresets().get(USER_RULES_PATH);
  if (rules !== undefined && (await readRegular(join(root, USER_RULES_PATH))) === null) {
    await writeAtomic(join(root, USER_RULES_PATH), rules);
  }
  const presets = ownedPresets();
  for (const file of before.files) {
    if (file.state === "current") continue;
    const text = presets.get(file.name);
    if (text === undefined) continue;
    const path = join(root, file.name);
    if (file.state === "modified") {
      if (trash === undefined) continue;
      await trash(path);
    }
    await writeAtomic(path, text);
  }
  await writeAtomic(join(root, PRESETS_PATH), presetsRecordText(PRESETS_REV));
  return inspectPresets(root);
}
