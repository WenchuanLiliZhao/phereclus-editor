/**
 * The main process of the editor. It keeps the open workspace and answers
 * the workspace channels. A reply carries ids, notebooks, the listing, and
 * the name of a new directory, and it does not carry a filesystem path.
 */

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  shell,
  type IpcMainInvokeEvent,
  type MenuItemConstructorOptions,
  type MessageBoxOptions,
  type OpenDialogOptions,
} from "electron";
import { existsSync } from "node:fs";
import { lstat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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
import { readRememberedWorkspace, rememberWorkspace } from "./remembered.ts";

const here = dirname(fileURLToPath(import.meta.url));

let openedFolder: string | null = null;

// `PHERECLUS_WORKSPACE` names the workspace for a development run or a test, and it is not remembered.
// Otherwise the shell opens the workspace it created last.
async function restoreFolder(): Promise<void> {
  const candidate = process.env.PHERECLUS_WORKSPACE;
  if (typeof candidate === "string" && candidate.length > 0 && existsSync(candidate)) {
    openedFolder = candidate;
    return;
  }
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
  try {
    await rememberWorkspace(app.getPath("userData"), created.root);
  } catch {
    // The workspace is open. Only the next launch would not find it.
  }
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
  try {
    await rememberWorkspace(app.getPath("userData"), root);
  } catch {
    // The workspace is open. Only the next launch would not find it.
  }
  return {
    status: "opened",
    workspace: { title: await readWorkspaceTitle(root) },
    notebooks: await listNotebooks(root),
  };
});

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

function installMenu(): void {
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

function createWindow(): void {
  const window = new BrowserWindow({
    title: "Phereclus",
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
    void window.loadURL(rendererUrl);
    return;
  }
  void window.loadFile(join(here, "../../dist/index.html"));
}

app.on("window-all-closed", () => {
  app.quit();
});

void app.whenReady().then(async () => {
  await restoreFolder();
  installMenu();
  createWindow();
});
