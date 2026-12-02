/**
 * A change on disk that this process did not just write.
 * The text last read or written is remembered. A later write is refused when
 * the file no longer matches, so an edit made outside the editor is not
 * replaced by a copy the editor still holds.
 * The watch covers the workspace record, the folder settings, each notebook,
 * and each page, including the figure directories of a page. It does not
 * follow a symbolic link, and it does not enter `assets/`.
 */

import { createHash, randomBytes } from "node:crypto";
import { watch, type FSWatcher } from "node:fs";
import { lstat, readdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import { STALE_FILE, type DiskNotice } from "../contract.ts";

const TEMP_FILE = /\.tmp-[0-9a-f]+$/;
const QUIET_MS = 80;

const remembered = new Map<string, string>();
const inflight = new Map<string, string>();
const announced = new Map<string, string>();

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function isEnoent(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

function partsOf(path: string): string[] {
  return path.split(/[/\\]/).filter((part) => part.length > 0 && part !== ".");
}

function temporary(path: string): boolean {
  return partsOf(path).some((part) => TEMP_FILE.test(part));
}

/** Drop every remembered file. The shell does this when the open folder changes. */
export function forgetObserved(): void {
  remembered.clear();
  inflight.clear();
  announced.clear();
}

/**
 * Remember the text of a file the editor has read.
 * A later write of that file is refused when the text on disk is no longer this.
 */
export function rememberText(path: string, text: string): void {
  const hash = sha256(text);
  remembered.set(path, hash);
  announced.delete(path);
}

/** Read a file and remember its text. */
export async function readNoted(path: string): Promise<string> {
  const text = await readFile(path, "utf8");
  rememberText(await realpath(path), text);
  return text;
}

async function writeAtomic(path: string, text: string): Promise<void> {
  const temporaryPath = `${path}.tmp-${randomBytes(8).toString("hex")}`;
  await writeFile(temporaryPath, text, "utf8");
  await rename(temporaryPath, path);
}

/**
 * Write `text` when the file still matches the text last remembered.
 * A missing file is created. A file that was never remembered is written.
 * A file that changed after it was remembered throws `Stale file.` and is left as it is.
 */
export async function commitText(path: string, text: string): Promise<void> {
  const hash = sha256(text);
  let current: string | null = null;
  let key = path;
  try {
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile()) throw new Error(STALE_FILE);
    current = await readFile(path, "utf8");
    key = await realpath(path);
  } catch (error) {
    if (error instanceof Error && error.message === STALE_FILE) throw error;
    if (!isEnoent(error)) throw error;
  }
  const known = remembered.get(key);
  if (current !== null && known !== undefined && sha256(current) !== known) throw new Error(STALE_FILE);
  inflight.set(key, hash);
  try {
    await writeAtomic(path, text);
    const written = await realpath(path);
    remembered.set(written, hash);
    announced.delete(written);
  } finally {
    if (inflight.get(key) === hash) inflight.delete(key);
  }
}

/**
 * The notice for one path relative to the workspace root.
 * A temporary file from an atomic write has none, and so does a path this editor does not show.
 */
export function noticeOf(path: string): DiskNotice | null {
  if (temporary(path)) return null;
  const part = partsOf(path);
  if (part.length === 0) return null;
  if (part[0] === "settings.json" && part.length === 1) return { kind: "settings" };
  if (part[0] === ".phereclus" && part[1] === "workspace.json") return { kind: "workspace" };
  if (part[0] === "assets") return { kind: "assets" };
  if (part[0] === ".phereclus" || part[0] === ".agents" || part[0] === "AGENTS.md" || part[0] === ".git") {
    return null;
  }
  const notebookId = part[0];
  if (notebookId === undefined || !ENTITY_ID_PATTERN.test(notebookId)) return null;
  if (part.length === 1) return { kind: "notebooks" };
  if (part.length === 2 && part[1] === "notebook.json") return { kind: "notebook", notebookId };
  if (part.length === 2 && part[1] === "intro.json") return { kind: "intro", notebookId };
  if (part.length === 2 && part[1] === "sidebar.json") return { kind: "tree", notebookId };
  const pageId = part[1];
  if (pageId === undefined || !ENTITY_ID_PATTERN.test(pageId)) return null;
  if (part.length === 2) return { kind: "tree", notebookId };
  if (part.length === 3 && (part[2] === "body.json" || part[2] === "meta.json")) {
    return { kind: "page", notebookId, pageId };
  }
  const src = part[3];
  if (part[2] === "figures" && src !== undefined && ENTITY_ID_PATTERN.test(src)) {
    return { kind: "figure", notebookId, pageId, src };
  }
  return null;
}

function held(path: string, text: string): boolean {
  const hash = sha256(text);
  return remembered.get(path) === hash || inflight.get(path) === hash || announced.get(path) === hash;
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    return !info.isSymbolicLink() && info.isDirectory();
  } catch (error) {
    if (isEnoent(error)) return false;
    throw error;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    return !info.isSymbolicLink() && info.isFile();
  } catch (error) {
    if (isEnoent(error)) return false;
    throw error;
  }
}

/**
 * Watch `root` and report a change this process did not just write.
 * The function it returns closes the watch.
 */
export function watchWorkspace(root: string, emit: (notices: readonly DiskNotice[]) => void): () => void {
  let closed = false;
  const watchers = new Map<string, FSWatcher>();
  let pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let canonical = root;

  const watchDir = (dir: string) => {
    if (closed || watchers.has(dir)) return;
    let watcher: FSWatcher;
    try {
      watcher = watch(dir, (_event, name) => {
        const suffix = name === null ? "" : name.toString();
        if (suffix !== "" && temporary(suffix)) return;
        const next = suffix === "" ? relative(canonical, dir) : relative(canonical, join(dir, suffix));
        if (next.startsWith("..")) return;
        pending.add(next);
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          void flush();
        }, QUIET_MS);
      });
    } catch {
      return;
    }
    watcher.on("error", () => {
      watcher.close();
      watchers.delete(dir);
    });
    watchers.set(dir, watcher);
  };

  const armPage = async (page: string) => {
    watchDir(page);
    const figures = join(page, "figures");
    if (!(await isDirectory(figures))) return;
    watchDir(figures);
    const entries = await readdir(figures, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
      if (!ENTITY_ID_PATTERN.test(entry.name)) continue;
      watchDir(join(figures, entry.name));
    }
  };

  const armNotebook = async (notebook: string) => {
    watchDir(notebook);
    const entries = await readdir(notebook, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
      if (!ENTITY_ID_PATTERN.test(entry.name)) continue;
      await armPage(join(notebook, entry.name));
    }
  };

  const armAll = async () => {
    watchDir(canonical);
    const record = join(canonical, ".phereclus");
    if (await isDirectory(record)) watchDir(record);
    const assets = join(canonical, "assets");
    if (await isDirectory(assets)) watchDir(assets);
    const entries = await readdir(canonical, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink() || !entry.isDirectory()) continue;
      if (!ENTITY_ID_PATTERN.test(entry.name)) continue;
      const notebook = join(canonical, entry.name);
      if (!(await isFile(join(notebook, "notebook.json")))) continue;
      await armNotebook(notebook);
    }
  };

  const armRelative = async (rel: string) => {
    const abs = join(canonical, rel);
    if (!(await isDirectory(abs))) return;
    const part = partsOf(rel);
    if (part.length === 0) {
      await armAll();
      return;
    }
    if (part.length === 1 && ENTITY_ID_PATTERN.test(part[0] ?? "")) {
      if (await isFile(join(abs, "notebook.json"))) await armNotebook(abs);
      return;
    }
    if (part.length === 2 && ENTITY_ID_PATTERN.test(part[0] ?? "") && ENTITY_ID_PATTERN.test(part[1] ?? "")) {
      await armPage(abs);
      return;
    }
    if (part.length === 3 && part[2] === "figures") {
      watchDir(abs);
      return;
    }
    if (part.length === 4 && part[2] === "figures" && ENTITY_ID_PATTERN.test(part[3] ?? "")) watchDir(abs);
  };

  const flush = async () => {
    if (closed) return;
    const paths = [...pending];
    pending = new Set();
    for (const path of paths) {
      try {
        await armRelative(path);
      } catch {
        // A directory that disappeared is reported below, when its files are gone.
      }
    }
    const notices: DiskNotice[] = [];
    const seen = new Set<string>();
    const push = (notice: DiskNotice | null) => {
      if (notice === null) return;
      const key = JSON.stringify(notice);
      if (seen.has(key)) return;
      seen.add(key);
      notices.push(notice);
    };
    for (const path of paths) {
      if (temporary(path)) continue;
      const abs = join(canonical, path);
      let text: string | null = null;
      let key = abs;
      try {
        const info = await lstat(abs);
        if (info.isSymbolicLink()) continue;
        if (info.isFile()) {
          text = await readFile(abs, "utf8");
          key = await realpath(abs);
        }
      } catch (error) {
        if (!isEnoent(error)) continue;
      }
      if (text !== null && held(key, text)) continue;
      if (text !== null) announced.set(key, sha256(text));
      push(noticeOf(path));
      // A page directory event does not name the file. The page is read again either way.
      const part = partsOf(path);
      if (
        part.length === 2 &&
        ENTITY_ID_PATTERN.test(part[0] ?? "") &&
        ENTITY_ID_PATTERN.test(part[1] ?? "") &&
        text === null
      ) {
        push({ kind: "page", notebookId: part[0] ?? "", pageId: part[1] ?? "" });
      }
    }
    if (notices.length > 0) emit(notices);
  };

  void realpath(root).then(
    (next) => {
      if (closed) return;
      canonical = next;
      return armAll();
    },
    () => undefined,
  );

  return () => {
    closed = true;
    if (timer !== null) clearTimeout(timer);
    for (const watcher of watchers.values()) watcher.close();
    watchers.clear();
  };
}
