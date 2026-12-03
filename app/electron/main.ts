/**
 * The main process of the editor. It keeps the open workspace and answers
 * the workspace channels. A reply carries ids, notebooks, the listing, and
 * the name of a new directory, and it does not carry a filesystem path.
 */

import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  shell,
  type BrowserWindowConstructorOptions,
  type NativeImage,
  type IpcMainInvokeEvent,
  type MenuItemConstructorOptions,
  type MessageBoxOptions,
  type OpenDialogOptions,
} from "electron";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { lstat, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { workspaceFolderName } from "../../src/grammar/folder-name.ts";
import { ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import { parseBookStyle, parseNumbering, parseStatementNumbering } from "../../src/numbering/index.ts";
import { parseNotation } from "../../src/notation/notation.ts";
import {
  workspaceChannels,
  workspaceEvents,
  type BodyFile,
  type CreatedPage,
  type CreateWorkspaceResult,
  type WorkspaceInfo,
  type OpenWorkspaceResult,
  type RecentWorkspace,
  type RefreshPresetsResult,
  type MetaPatch,
  type NotebookPatch,
  type PageMove,
  type WorkspaceSettingsPatch,
} from "../contract.ts";
import { readBodyValue } from "../workspace/body.ts";
import { isDeckValue } from "../workspace/meta.ts";
import { createWorkspace, readWorkspaceTitle } from "../workspace/create.ts";
import { inspectFolder, normalizeWorkspace, NOTEBOOK_FOLDER } from "../workspace/open.ts";
import { inspectPresets, refreshPresets } from "../workspace/presets.ts";
import { readFigureFile } from "../workspace/figure-file.ts";
import { compileFigureProgram } from "../workspace/figure-program.ts";
import { readIntro, writeIntro } from "../workspace/intro.ts";
import {
  createNotebook,
  deleteNotebook,
  listNotebooks,
  resolveNotebook,
  updateNotebook,
} from "../workspace/notebook-store.ts";
import { defaultWorkspaceSettings, readSettings, updateSettings } from "../workspace/settings.ts";
import {
  createPage,
  deletePage,
  listTree,
  movePage,
  readBody,
  readMeta,
  releaseStoredTrash,
  updateMeta,
  writeBody,
} from "../workspace/node-store.ts";
import { detectOpenApps, knownOpenApp, openInApp, openPlatform, currentOpenApp } from "./open-apps.ts";
import { readReading, rememberCollapsed, rememberPage, rememberTabs } from "./reading.ts";
import { readOpenApp, readRecentWorkspaces, readRememberedWorkspace, rememberOpenApp, rememberWorkspace } from "./remembered.ts";
import { listAssets, resolveAsset } from "../workspace/assets.ts";
import { forgetObserved, watchWorkspace } from "../workspace/disk.ts";

const here = dirname(fileURLToPath(import.meta.url));
/** The square mark. Electron takes a bitmap, so the drawing is painted into one. */
const markFile = join(here, "../assets/red.svg");
/**
 * The plate macOS 26 masks a full-bleed icon down to, measured on a 1024 canvas.
 * The body is 824 pixels, set in 100 from each edge, and the corner radius is 213.
 */
const plateInset = 100;
const plateSide = 1024 - plateInset * 2;
const plateRadius = 213;

let openedFolder: string | null = null;
let stopWatch: (() => void) | null = null;
/** A launch named by `PHERECLUS_WORKSPACE` does not read or write the reading record. */
let readingHeld = false;

/** Watch the folder the shell holds. A change this process did not write is sent to every window. */
function followFolder(root: string | null): void {
  stopWatch?.();
  stopWatch = null;
  forgetObserved();
  if (root === null) return;
  stopWatch = watchWorkspace(root, (notices) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (window.isDestroyed() || window.webContents.isDestroyed()) continue;
      window.webContents.send(workspaceEvents.disk, notices);
    }
  });
}
/** A window opened only to paint the mark must not be read as the last window closing. */
let paintingMark = false;

// `PHERECLUS_WORKSPACE` names the workspace for a development run or a test, and it is not remembered.
// Otherwise the shell opens the workspace it created last.
async function restoreFolder(): Promise<void> {
  const candidate = process.env.PHERECLUS_WORKSPACE;
  if (typeof candidate === "string" && candidate.length > 0 && existsSync(candidate)) {
    openedFolder = candidate;
    readingHeld = true;
    return;
  }
  readingHeld = false;
  openedFolder = await readRememberedWorkspace(app.getPath("userData"));
}

function unknownPage(): never {
  throw new Error("Unknown page.");
}

function unknownNotebook(): never {
  throw new Error("Unknown notebook.");
}

function invalidSettings(): never {
  throw new Error("Invalid settings.");
}

function pageId(value: unknown): string {
  if (typeof value !== "string" || !ENTITY_ID_PATTERN.test(value)) {
    unknownPage();
  }
  return value;
}

function notebookId(value: unknown): string {
  if (typeof value !== "string" || !ENTITY_ID_PATTERN.test(value)) {
    unknownNotebook();
  }
  return value;
}

function parentPageId(value: unknown): string | null {
  if (value === null) {
    return null;
  }
  return pageId(value);
}

const now = (): Date => new Date();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readBodyPayload(value: unknown): BodyFile {
  return readBodyValue(value);
}

function readMetaPatch(value: unknown): MetaPatch {
  if (!isRecord(value)) {
    unknownPage();
  }
  const patch: MetaPatch = {};
  for (const key of Object.keys(value)) {
    if (key === "title") {
      if (typeof value.title !== "string") unknownPage();
      patch.title = value.title;
      continue;
    }
    if (key === "aliases") {
      if (!Array.isArray(value.aliases) || value.aliases.some((item) => typeof item !== "string")) {
        unknownPage();
      }
      patch.aliases = value.aliases;
      continue;
    }
    if (key === "brief") {
      if (typeof value.brief !== "string") unknownPage();
      patch.brief = value.brief;
      continue;
    }
    if (key === "deck") {
      if (!isDeckValue(value.deck)) unknownPage();
      patch.deck = value.deck;
      continue;
    }
    unknownPage();
  }
  return patch;
}

function readNotebookPatch(value: unknown): NotebookPatch {
  if (!isRecord(value)) {
    unknownNotebook();
  }
  const keys = Object.keys(value);
  if (keys.length === 0) unknownNotebook();
  const patch: NotebookPatch = {};
  for (const key of keys) {
    if (key === "title") {
      if (typeof value.title !== "string") unknownNotebook();
      patch.title = value.title;
      continue;
    }
    if (key === "style") {
      if (typeof value.style !== "string") unknownNotebook();
      patch.style = parseBookStyle(value.style);
      continue;
    }
    if (key === "numbering") {
      const numbering = parseNumbering(value.numbering);
      if (numbering === null) unknownNotebook();
      patch.numbering = numbering;
      continue;
    }
    if (key === "statements") {
      const statements = parseStatementNumbering(value.statements);
      if (statements === null) unknownNotebook();
      patch.statements = statements;
      continue;
    }
    if (key === "notation") {
      const notation = parseNotation(value.notation);
      if (notation === null) unknownNotebook();
      patch.notation = notation;
      continue;
    }
    unknownNotebook();
  }
  return patch;
}

function readSettingsPatch(value: unknown): WorkspaceSettingsPatch {
  if (typeof value !== "object" || value === null) invalidSettings();
  const record = value as { statements?: unknown; notation?: unknown };
  const keys = Object.keys(record);
  if (keys.length === 0) invalidSettings();
  const patch: WorkspaceSettingsPatch = {};
  for (const key of keys) {
    if (key === "statements") {
      const statements = parseStatementNumbering(record.statements);
      if (statements === null) invalidSettings();
      patch.statements = statements;
      continue;
    }
    if (key === "notation") {
      const notation = parseNotation(record.notation);
      if (notation === null) invalidSettings();
      patch.notation = notation;
      continue;
    }
    invalidSettings();
  }
  return patch;
}

function readMove(value: unknown): PageMove {
  if (typeof value !== "object" || value === null) {
    unknownPage();
  }
  const record = value as { id?: unknown; parentId?: unknown; index?: unknown };
  const index = record.index;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0) {
    unknownPage();
  }
  return {
    id: pageId(record.id),
    parentId: parentPageId(record.parentId),
    index,
  };
}

function requireFolder(): string {
  if (openedFolder === null) {
    throw new Error("No workspace is open.");
  }
  return openedFolder;
}

function externalAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") return url.href;
  } catch {
    return null;
  }
  return null;
}

ipcMain.handle(workspaceChannels.openExternal, async (_event, value: unknown) => {
  const url = externalAddress(value);
  if (url === null) return;
  await shell.openExternal(url);
});

ipcMain.handle(workspaceChannels.readWorkspace, async (): Promise<WorkspaceInfo | null> => {
  if (openedFolder === null) return null;
  return { title: await readWorkspaceTitle(openedFolder) };
});

ipcMain.handle(workspaceChannels.readReading, async () => {
  if (openedFolder === null) return null;
  return readReading(app.getPath("userData"), openedFolder, readingHeld);
});

ipcMain.handle(workspaceChannels.rememberPage, async (_event, notebook: unknown, page: unknown) => {
  if (openedFolder === null || typeof notebook !== "string" || typeof page !== "string") return;
  await rememberPage(app.getPath("userData"), openedFolder, notebook, page, readingHeld);
});

ipcMain.handle(workspaceChannels.rememberCollapsed, async (_event, notebook: unknown, collapsed: unknown) => {
  if (openedFolder === null || typeof notebook !== "string" || !Array.isArray(collapsed)) return;
  const ids = collapsed.filter((item): item is string => typeof item === "string");
  await rememberCollapsed(app.getPath("userData"), openedFolder, notebook, ids, readingHeld);
});

ipcMain.handle(workspaceChannels.rememberTabs, async (_event, tabs: unknown, active: unknown) => {
  if (openedFolder === null || !Array.isArray(tabs)) return;
  const index = typeof active === "number" && Number.isInteger(active) && active >= 0 ? active : 0;
  await rememberTabs(app.getPath("userData"), openedFolder, tabs, index, readingHeld);
});

// The parent is chosen here, so the window never receives a path.
ipcMain.handle(workspaceChannels.createWorkspace, async (event, title: unknown): Promise<CreateWorkspaceResult> => {
  if (typeof title !== "string" || title.trim() === "") {
    return { status: "refused", reason: "A workspace needs a title." };
  }
  const folder = workspaceFolderName(title);
  const options: OpenDialogOptions = {
    title: `Choose where to create "${folder}"`,
    buttonLabel: "Create Here",
    properties: ["openDirectory", "createDirectory"],
  };
  const owner = BrowserWindow.fromWebContents(event.sender);
  const chosen = owner === null ? await dialog.showOpenDialog(options) : await dialog.showOpenDialog(owner, options);
  const parent = chosen.filePaths[0];
  if (chosen.canceled || parent === undefined || parent.length === 0) return { status: "cancelled" };
  const created = await createWorkspace(parent, title, now());
  if (created.status === "refused") return created;
  openedFolder = created.root;
  readingHeld = false;
  followFolder(created.root);
  await rememberOpened(created.root);
  return {
    status: "created",
    workspace: { title: created.title },
    folder: created.folder,
    notebooks: await listNotebooks(created.root),
  };
});

async function confirm(event: IpcMainInvokeEvent, options: MessageBoxOptions): Promise<boolean> {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const answer = owner === null ? await dialog.showMessageBox(options) : await dialog.showMessageBox(owner, options);
  return answer.response === 0;
}

// The folder is chosen here, so the window never receives a path.
ipcMain.handle(workspaceChannels.openWorkspace, async (event): Promise<OpenWorkspaceResult> => {
  const options: OpenDialogOptions = {
    title: "Open a folder as a workspace",
    buttonLabel: "Open",
    properties: ["openDirectory"],
  };
  const owner = BrowserWindow.fromWebContents(event.sender);
  const chosen = owner === null ? await dialog.showOpenDialog(options) : await dialog.showOpenDialog(owner, options);
  const root = chosen.filePaths[0];
  if (chosen.canceled || root === undefined || root.length === 0) return { status: "cancelled" };
  return openKnownFolder(event, root);
});

ipcMain.handle(workspaceChannels.listRecent, async (): Promise<readonly RecentWorkspace[]> => {
  const paths = await readRecentWorkspaces(app.getPath("userData"));
  const listed: RecentWorkspace[] = [];
  for (const path of paths) {
    listed.push({ title: await readWorkspaceTitle(path), folder: basename(path) });
  }
  return listed;
});

ipcMain.handle(workspaceChannels.openRecent, async (event, index: unknown): Promise<OpenWorkspaceResult> => {
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0) {
    return { status: "refused", reason: "That workspace is no longer in the recent list." };
  }
  const paths = await readRecentWorkspaces(app.getPath("userData"));
  const root = paths[index];
  if (root === undefined) return { status: "refused", reason: "That workspace is no longer in the recent list." };
  return openKnownFolder(event, root);
});

async function openKnownFolder(event: IpcMainInvokeEvent, root: string): Promise<OpenWorkspaceResult> {
  let info;
  try {
    info = await lstat(root);
  } catch {
    return { status: "refused", reason: "The chosen place is not a folder." };
  }
  if (!info.isDirectory()) return { status: "refused", reason: "The chosen place is not a folder." };
  const report = await inspectFolder(root);
  if (report.notebook) return { status: "refused", reason: NOTEBOOK_FOLDER };
  if (report.missing.length > 0) {
    const accepted = await confirm(event, {
      type: "question",
      title: "Prepare this folder",
      message: "This folder is missing files a Phereclus workspace keeps. They can be added. Nothing already there is changed.",
      detail: report.missing.join("\n"),
      buttons: ["Add the files", "Cancel"],
      defaultId: 0,
      cancelId: 1,
    });
    if (!accepted) return { status: "cancelled" };
    await normalizeWorkspace(root, now());
  }
  openedFolder = root;
  readingHeld = false;
  followFolder(root);
  await rememberOpened(root);
  return {
    status: "opened",
    workspace: { title: await readWorkspaceTitle(root) },
    notebooks: await listNotebooks(root),
  };
}

async function rememberOpened(root: string): Promise<void> {
  try {
    await rememberWorkspace(app.getPath("userData"), root);
  } catch {
    // The workspace is open. Only the next launch would not find it.
  }
  await installMenu();
}

ipcMain.handle(workspaceChannels.readPresets, async () => {
  if (openedFolder === null) return null;
  return inspectPresets(openedFolder);
});

ipcMain.handle(workspaceChannels.refreshPresets, async (event): Promise<RefreshPresetsResult> => {
  const root = requireFolder();
  const report = await inspectPresets(root);
  if (report.newer) return { status: "newer", report };
  const modified = report.files.filter((file) => file.state === "modified");
  if (modified.length > 0) {
    const accepted = await confirm(event, {
      type: "question",
      title: "Update the Phereclus files",
      message: "These files differ from the ones Phereclus wrote. They will be moved to the Trash, and the current files will take their place.",
      detail: modified.map((file) => file.name).join("\n"),
      buttons: ["Update", "Cancel"],
      defaultId: 0,
      cancelId: 1,
    });
    if (!accepted) return { status: "cancelled", report };
  }
  return { status: "updated", report: await refreshPresets(root, (path) => shell.trashItem(path)) };
});

ipcMain.handle(workspaceChannels.listNotebooks, async () => {
  if (openedFolder === null) {
    return [];
  }
  return listNotebooks(openedFolder);
});

ipcMain.handle(workspaceChannels.listAssets, async () => {
  if (openedFolder === null) return [];
  return listAssets(openedFolder);
});

const execFileAsync = promisify(execFile);

/**
 * The icon file named by a bundle, with the `.icns` suffix the resources directory uses.
 * A name that leaves that directory is refused.
 */
function icnsFile(name: string): string | null {
  const file = name.endsWith(".icns") ? name : `${name}.icns`;
  if (file.startsWith(".") || file.includes("/") || file.includes("\\") || file.includes("\0")) return null;
  return file;
}

/** The icon name in a bundle's property list, or none when both keys are absent. */
async function bundleIconName(plist: string): Promise<string | null> {
  for (const key of ["CFBundleIconFile", "CFBundleIconName"]) {
    try {
      const { stdout } = await execFileAsync("plutil", ["-extract", key, "raw", "-o", "-", plist]);
      const name = stdout.trim();
      if (name.length > 0) return name;
    } catch {
      // This key is not in the list.
    }
  }
  return null;
}

/**
 * A PNG of the picture a macOS bundle draws for itself.
 * `app.getFileIcon` on a bundle returns one blank picture for every application,
 * so the picture is the `.icns` named in the bundle's property list.
 */
async function bundleIcon(appPath: string): Promise<Buffer | null> {
  const name = await bundleIconName(join(appPath, "Contents", "Info.plist"));
  const file = name === null ? null : icnsFile(name);
  if (file === null) return null;
  const icns = join(appPath, "Contents", "Resources", file);
  try {
    await lstat(icns);
  } catch {
    return null;
  }
  const dir = await mkdtemp(join(tmpdir(), "phereclus-icon-"));
  const png = join(dir, "icon.png");
  try {
    await execFileAsync("sips", ["-s", "format", "png", "-z", "64", "64", icns, "--out", png]);
    return await readFile(png);
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function systemIcon(path: string | null): Promise<string | null> {
  if (path === null) return null;
  try {
    if (path.endsWith(".app")) {
      const png = await bundleIcon(path);
      return png === null ? null : `data:image/png;base64,${png.toString("base64")}`;
    }
    const image = await app.getFileIcon(path, { size: "normal" });
    if (image.isEmpty()) return null;
    return image.toDataURL();
  } catch {
    return null;
  }
}

function markedApp(apps: readonly { id: string }[], stored: string | null): string {
  return currentOpenApp(apps, stored !== null && knownOpenApp(stored) ? stored : null);
}

async function openChosenDirectory(directory: string, appId: string, choice: "asset" | "workspace"): Promise<void> {
  if (!knownOpenApp(appId)) throw new Error("Unknown application.");
  const platform = openPlatform(process.platform);
  try {
    await rememberOpenApp(app.getPath("userData"), choice, appId);
  } catch {
    // The directory still opens. Only the next menu would not mark this choice.
  }
  await openInApp(platform, appId, directory, async (target) => {
    const error = await shell.openPath(target);
    if (error.length > 0) throw new Error(error);
  });
}

ipcMain.handle(workspaceChannels.listOpenApps, async () => {
  const platform = openPlatform(process.platform);
  const apps = await detectOpenApps(platform);
  const data = app.getPath("userData");
  const asset = await readOpenApp(data, "asset");
  const workspace = await readOpenApp(data, "workspace");
  return {
    apps: await Promise.all(
      apps.map(async (item) => ({ id: item.id, label: item.label, icon: await systemIcon(item.iconPath) })),
    ),
    asset: markedApp(apps, asset),
    workspace: markedApp(apps, workspace),
  };
});

ipcMain.handle(workspaceChannels.openAsset, async (_event, id: unknown, appId: unknown) => {
  if (typeof id !== "string") throw new Error("Unknown asset.");
  if (typeof appId !== "string") throw new Error("Unknown application.");
  await openChosenDirectory(await resolveAsset(requireFolder(), id), appId, "asset");
});

ipcMain.handle(workspaceChannels.copyAssetPath, async (_event, id: unknown) => {
  if (typeof id !== "string") throw new Error("Unknown asset.");
  clipboard.writeText(await resolveAsset(requireFolder(), id));
});

ipcMain.handle(workspaceChannels.openWorkspaceIn, async (_event, appId: unknown) => {
  if (typeof appId !== "string") throw new Error("Unknown application.");
  await openChosenDirectory(requireFolder(), appId, "workspace");
});

ipcMain.handle(workspaceChannels.copyWorkspacePath, async () => {
  clipboard.writeText(await realpath(requireFolder()));
});

ipcMain.handle(workspaceChannels.readSettings, async () => {
  if (openedFolder === null) return defaultWorkspaceSettings();
  return readSettings(openedFolder);
});

ipcMain.handle(workspaceChannels.updateSettings, async (_event, patch: unknown) => {
  return updateSettings(requireFolder(), readSettingsPatch(patch));
});

ipcMain.handle(workspaceChannels.createNotebook, async (_event, title: unknown) => {
  if (typeof title !== "string") unknownNotebook();
  const root = requireFolder();
  const created = await createNotebook(root, now(), title);
  return { id: created.id, notebooks: await listNotebooks(root) };
});

ipcMain.handle(workspaceChannels.updateNotebook, async (_event, notebook: unknown, patch: unknown) => {
  const id = notebookId(notebook);
  return updateNotebook(requireFolder(), id, readNotebookPatch(patch), now());
});

ipcMain.handle(workspaceChannels.readIntro, async (_event, notebook: unknown) => {
  return readIntro(requireFolder(), notebookId(notebook));
});

ipcMain.handle(workspaceChannels.writeIntro, async (_event, notebook: unknown, body: unknown) => {
  const stored = readBodyPayload(body);
  return writeIntro(requireFolder(), notebookId(notebook), stored, now());
});

async function trashPath(path: string): Promise<void> {
  await shell.trashItem(path);
}

async function openedNotebook(id: string): Promise<string> {
  const root = await resolveNotebook(requireFolder(), id);
  await releaseStoredTrash(root, trashPath);
  return root;
}

ipcMain.handle(workspaceChannels.listTree, async (_event, notebook: unknown) => {
  return listTree(await openedNotebook(notebookId(notebook)));
});

ipcMain.handle(workspaceChannels.readBody, async (_event, notebook: unknown, page: unknown) => {
  const id = notebookId(notebook);
  return readBody(await resolveNotebook(requireFolder(), id), pageId(page));
});

ipcMain.handle(workspaceChannels.readFigure, async (_event, notebook: unknown, page: unknown, src: unknown) => {
  const id = notebookId(notebook);
  return readFigureFile(await resolveNotebook(requireFolder(), id), pageId(page), pageId(src));
});

ipcMain.handle(workspaceChannels.readFigureProgram, async (_event, notebook: unknown, page: unknown, src: unknown) => {
  const id = notebookId(notebook);
  return compileFigureProgram(await resolveNotebook(requireFolder(), id), pageId(page), pageId(src));
});

ipcMain.handle(
  workspaceChannels.writeBody,
  async (_event, notebook: unknown, page: unknown, body: unknown) => {
    const id = notebookId(notebook);
    const stored = readBodyPayload(body);
    return writeBody(await resolveNotebook(requireFolder(), id), pageId(page), stored, now());
  },
);

ipcMain.handle(workspaceChannels.readMeta, async (_event, notebook: unknown, page: unknown) => {
  const id = notebookId(notebook);
  return readMeta(await resolveNotebook(requireFolder(), id), pageId(page));
});

ipcMain.handle(
  workspaceChannels.updateMeta,
  async (_event, notebook: unknown, page: unknown, patch: unknown) => {
    const id = notebookId(notebook);
    const change = readMetaPatch(patch);
    return updateMeta(await resolveNotebook(requireFolder(), id), pageId(page), change, now());
  },
);

ipcMain.handle(
  workspaceChannels.createPage,
  async (_event, notebook: unknown, parentId: unknown): Promise<CreatedPage> => {
    const parent = parentPageId(parentId);
    const root = await openedNotebook(notebookId(notebook));
    const created = await createPage(root, parent, now());
    const listing = await listTree(root);
    return { id: created.id, title: created.title, listing };
  },
);

ipcMain.handle(workspaceChannels.movePage, async (_event, notebook: unknown, requested: unknown) => {
  const move = readMove(requested);
  const root = await openedNotebook(notebookId(notebook));
  await movePage(root, move);
  return listTree(root);
});

ipcMain.handle(workspaceChannels.deletePage, async (_event, notebook: unknown, page: unknown) => {
  const root = await openedNotebook(notebookId(notebook));
  await deletePage(root, pageId(page), trashPath);
  return listTree(root);
});

ipcMain.handle(workspaceChannels.deleteNotebook, async (_event, notebook: unknown) => {
  const folder = requireFolder();
  await deleteNotebook(folder, notebookId(notebook), trashPath);
  return listNotebooks(folder);
});

function menuLabel(title: string, folder: string, titles: readonly string[]): string {
  const repeated = titles.filter((item) => item === title).length > 1;
  const label = repeated && folder !== title ? `${title} (${folder})` : title;
  return label.replace(/[\r\n]/g, " ");
}

async function installMenu(): Promise<void> {
  const paths = await readRecentWorkspaces(app.getPath("userData"));
  const entries: { title: string; folder: string }[] = [];
  for (const path of paths) {
    entries.push({ title: await readWorkspaceTitle(path), folder: basename(path) });
  }
  const titles = entries.map((entry) => entry.title);
  const recent: MenuItemConstructorOptions[] =
    entries.length === 0
      ? [{ label: "None", enabled: false }]
      : entries.map((entry, index) => ({
          label: menuLabel(entry.title, entry.folder, titles),
          click: () => {
            const target = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
            target?.webContents.send(workspaceEvents.openRecent, index);
          },
        }));
  const file: MenuItemConstructorOptions = {
    label: "File",
    submenu: [
      {
        label: "New Workspace…",
        accelerator: "CmdOrCtrl+Shift+N",
        click: () => {
          const target = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
          target?.webContents.send(workspaceEvents.newWorkspace);
        },
      },
      {
        label: "Open Workspace…",
        accelerator: "CmdOrCtrl+O",
        click: () => {
          const target = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
          target?.webContents.send(workspaceEvents.openWorkspace);
        },
      },
      { label: "Open Recent", submenu: recent },
      { type: "separator" },
      process.platform === "darwin" ? { role: "close" } : { role: "quit" },
    ],
  };
  const template: MenuItemConstructorOptions[] = [];
  if (process.platform === "darwin") {
    template.push({ role: "appMenu" });
  }
  template.push(file, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/**
 * The mark of the application, painted for a run whose bundle icon is not this one.
 * A packaged macOS app keeps the square in the bundle, and the system masks it.
 * The painting used here cuts that square to the same plate, so the corners outside it are clear.
 */
function markDocument(svg: string): string {
  const drawing = svg.replace("<svg ", '<svg width="1024" height="1024" ');
  const body =
    process.platform === "darwin"
      ? `<svg width="1024" height="1024" viewBox="0 0 1024 1024"><defs><clipPath id="plate"><rect x="${plateInset}" y="${plateInset}" width="${plateSide}" height="${plateSide}" rx="${plateRadius}"/></clipPath></defs><g clip-path="url(#plate)">${drawing}</g></svg>`
      : drawing;
  return `<!doctype html><html><head><style>html,body{margin:0;width:1024px;height:1024px;overflow:hidden;background:transparent}</style></head><body>${body}</body></html>`;
}

async function applicationIcon(): Promise<NativeImage | null> {
  if (!existsSync(markFile)) return null;
  if (process.platform === "darwin" && app.isPackaged) return null;
  const svg = await readFile(markFile, "utf8");
  const page = markDocument(svg);
  paintingMark = true;
  try {
    const view = new BrowserWindow({
      show: false,
      width: 1024,
      height: 1024,
      frame: false,
      transparent: true,
      webPreferences: { offscreen: true, sandbox: true },
    });
    try {
      await view.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
      await view.webContents.executeJavaScript(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      const image = await view.webContents.capturePage();
      return image.isEmpty() ? null : image;
    } finally {
      view.destroy();
    }
  } finally {
    paintingMark = false;
  }
}

function createWindow(icon: NativeImage | null): void {
  // On macOS the hidden title bar is the inset frame. The lights are centred on the row of tabs.
  // The window is opaque, so the sidebar and the page stand on the one paper the document paints.
  const frame: BrowserWindowConstructorOptions =
    process.platform === "darwin"
      ? {
          titleBarStyle: "hidden",
          trafficLightPosition: { x: 18, y: 18 },
        }
      : {};
  const window = new BrowserWindow({
    title: "Phereclus Editor",
    ...(icon ? { icon } : {}),
    ...frame,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: join(here, "preload.cjs"),
    },
  });

  // The window logs its address as a console line that starts with "[address] ".
  // That line is echoed here, and no other console line is.
  window.webContents.on("console-message", (details) => {
    if (details.message.startsWith("[address] ")) {
      console.log(details.message);
    }
  });

  const rendererUrl = process.env.ELECTRON_RENDERER_URL;
  if (typeof rendererUrl === "string" && rendererUrl.length > 0) {
    // A package rebuilt under the same version keeps its address on the dev server, and the cache of
    // this profile can still answer with the older sheet. The cache is cleared before the renderer loads.
    void window.webContents.session.clearCache().then(() => window.loadURL(rendererUrl));
    return;
  }
  void window.loadFile(join(here, "../../dist/index.html"));
}

app.on("window-all-closed", () => {
  if (!paintingMark) app.quit();
});

void app.whenReady().then(async () => {
  const icon = await applicationIcon();
  if (icon && process.platform === "darwin") app.dock?.setIcon(icon);
  await restoreFolder();
  followFolder(openedFolder);
  await installMenu();
  createWindow(icon);
});
