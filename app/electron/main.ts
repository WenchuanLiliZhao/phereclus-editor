/**
 * The main process of the editor. It keeps the opened folder and answers
 * the workspace channels. A reply carries ids and the tree, and it does not
 * carry a filesystem path.
 */

import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ENTITY_ID_PATTERN } from "../../src/mentions.ts";
import {
  workspaceChannels,
  type CreatedPage,
  type PageMove,
} from "../contract.ts";
import {
  createPage,
  listTree,
  movePage,
  readBody,
  writeBody,
} from "../workspace/node-store.ts";

const here = dirname(fileURLToPath(import.meta.url));

let openedFolder: string | null = null;

function rememberEnvFolder(): void {
  const candidate = process.env.PHERECLUS_WORKSPACE;
  if (typeof candidate === "string" && candidate.length > 0 && existsSync(candidate)) {
    openedFolder = candidate;
  }
}

function unknownPage(): never {
  throw new Error("Unknown page.");
}

function pageId(value: unknown): string {
  if (typeof value !== "string" || !ENTITY_ID_PATTERN.test(value)) {
    unknownPage();
  }
  return value;
}

function parentPageId(value: unknown): string | null {
  if (value === null) {
    return null;
  }
  return pageId(value);
}

function pageMarkdown(value: unknown): string {
  if (typeof value !== "string") {
    unknownPage();
  }
  return value;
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
    throw new Error("No folder is open.");
  }
  return openedFolder;
}

ipcMain.handle(workspaceChannels.openFolder, async () => {
  const chosen = await dialog.showOpenDialog({
    properties: ["openDirectory"],
  });
  if (chosen.canceled) {
    return null;
  }
  const folder = chosen.filePaths[0];
  if (folder === undefined || folder.length === 0) {
    return null;
  }
  openedFolder = folder;
  return listTree(folder);
});

ipcMain.handle(workspaceChannels.listTree, () => {
  if (openedFolder === null) {
    return [];
  }
  return listTree(openedFolder);
});

ipcMain.handle(workspaceChannels.readBody, async (_event, id: unknown) => {
  const page = pageId(id);
  return readBody(requireFolder(), page);
});

ipcMain.handle(
  workspaceChannels.writeBody,
  async (_event, id: unknown, markdown: unknown) => {
    const page = pageId(id);
    const body = pageMarkdown(markdown);
    await writeBody(requireFolder(), page, body);
  },
);

ipcMain.handle(
  workspaceChannels.createPage,
  async (_event, parentId: unknown): Promise<CreatedPage> => {
    const parent = parentPageId(parentId);
    const root = requireFolder();
    const created = await createPage(root, parent);
    const tree = await listTree(root);
    return { id: created.id, title: created.title, tree };
  },
);

ipcMain.handle(workspaceChannels.movePage, async (_event, requested: unknown) => {
  const move = readMove(requested);
  const root = requireFolder();
  await movePage(root, move);
  return listTree(root);
});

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

void app.whenReady().then(() => {
  rememberEnvFolder();
  createWindow();
});
