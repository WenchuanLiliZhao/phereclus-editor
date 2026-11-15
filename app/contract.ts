/**
 * The seam between the workspace, the Electron main process, and the renderer.
 * It names the listing, a move, and the messages that cross the process boundary.
 * The document shape comes from the document module.
 * It does not read the disk and it does not draw.
 */

import type { DocNode } from "../src/document/node.ts";

export type { DocNode };

/** The metadata file of a node. */
export const META_FILE = "meta.json";

/** The document file of a node. */
export const BODY_FILE = "body.json";

/** The sidebar of the workspace, beside the node directories. */
export const SIDEBAR_FILE = "sidebar.json";

/** The trash of the workspace, beside the node directories. */
export const TRASH_FILE = "trash.json";

/** The document file version this editor writes. */
export const BODY_VERSION = 1;

/** The sidebar file version this editor writes. */
export const SIDEBAR_VERSION = 1;

/** The trash file version this editor writes. */
export const TRASH_VERSION = 1;

/** The title shown when a node has none. */
export const UNTITLED_TITLE = "Untitled";

/** An ISO 8601 instant in UTC, as `Date.prototype.toISOString` writes it. */
export type IsoInstant = string;

/** The metadata every node in a workspace carries. */
export type NodeMeta = {
  title: string;
  aliases: readonly string[];
  created: IsoInstant;
  updated: IsoInstant;
};

/** The fields of a node's metadata a person may change. */
export type MetaPatch = Partial<Pick<NodeMeta, "title" | "aliases">>;

/** The document file of one node. */
export type BodyFile = {
  version: typeof BODY_VERSION;
  doc: DocNode;
};

/** One entry of the sidebar, and the entries it holds, in display order. */
export type SidebarItem = {
  id: string;
  children: readonly SidebarItem[];
};

/** The sidebar file at the workspace root. */
export type SidebarFile = {
  version: typeof SIDEBAR_VERSION;
  items: readonly SidebarItem[];
};

/**
 * One entry of the trash file.
 * `parentId` is the parent the page had, or null when it stood at the root.
 * `index` is the place it had among that parent's children.
 */
export type TrashEntry = {
  id: string;
  parentId: string | null;
  index: number;
};

/** The trash file at the workspace root. */
export type TrashFile = {
  version: typeof TRASH_VERSION;
  entries: readonly TrashEntry[];
};

/** One node in the opened folder. `children` follow the sidebar, in display order. */
export type PageNode = {
  id: string;
  title: string;
  children: readonly PageNode[];
};

/** One trashed page as the window lists it. The title is read from the node. */
export type TrashedPage = {
  id: string;
  title: string;
  parentId: string | null;
  index: number;
};

/** The tree and the trash of an opened folder. */
export type WorkspaceListing = {
  tree: readonly PageNode[];
  trash: readonly TrashedPage[];
};

/**
 * One drag. `parentId` is null when the node lands at the workspace root.
 * `index` is the position among the destination parent's children after the
 * node has left its previous place.
 */
export type PageMove = {
  id: string;
  parentId: string | null;
  index: number;
};

/** A node just created, together with the listing after the write. */
export type CreatedPage = {
  id: string;
  title: string;
  listing: WorkspaceListing;
};

/**
 * What the renderer may ask of the main process.
 * The opened folder stays in the main process. These methods take ids, not paths.
 * `openFolder` yields null when the person cancels the dialog.
 * `listTree` yields an empty tree and an empty trash when no folder is open.
 */
export type WorkspaceApi = {
  openFolder(): Promise<WorkspaceListing | null>;
  listTree(): Promise<WorkspaceListing>;
  readBody(id: string): Promise<BodyFile>;
  writeBody(id: string, body: BodyFile): Promise<NodeMeta>;
  readMeta(id: string): Promise<NodeMeta>;
  updateMeta(id: string, patch: MetaPatch): Promise<NodeMeta>;
  createPage(parentId: string | null): Promise<CreatedPage>;
  movePage(move: PageMove): Promise<WorkspaceListing>;
  moveToTrash(id: string): Promise<WorkspaceListing>;
  putBack(id: string): Promise<WorkspaceListing>;
  deletePermanently(id: string): Promise<WorkspaceListing>;
  emptyTrash(): Promise<WorkspaceListing>;
};

export const workspaceChannels = {
  openFolder: "workspace:open-folder",
  listTree: "workspace:list-tree",
  readBody: "workspace:read-body",
  writeBody: "workspace:write-body",
  readMeta: "workspace:read-meta",
  updateMeta: "workspace:update-meta",
  createPage: "workspace:create-page",
  movePage: "workspace:move-page",
  moveToTrash: "workspace:move-to-trash",
  putBack: "workspace:put-back",
  deletePermanently: "workspace:delete-permanently",
  emptyTrash: "workspace:empty-trash",
} as const;

declare global {
  interface Window {
    workspace: WorkspaceApi;
  }
}
