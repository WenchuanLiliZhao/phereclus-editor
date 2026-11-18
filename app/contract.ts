/**
 * The seam between the workspace, the Electron main process, and the renderer.
 * It names the listing, a move, and the messages that cross the process boundary.
 * The document shape comes from the document module.
 * It does not read the disk and it does not draw.
 */

import type { DocNode } from "../src/document/node.ts";
import type { BookStyle, NumberingSettings, StatementNumbering } from "../src/numbering/index.ts";

export type { DocNode };

/** The metadata file of a node. */
export const META_FILE = "meta.json";

/** The document file of a node. */
export const BODY_FILE = "body.json";

/** The metadata file of a notebook, inside the notebook directory. */
export const NOTEBOOK_FILE = "notebook.json";

/** The introduction of a notebook, beside its metadata file. */
export const INTRO_FILE = "intro.json";

/** The sidebar of a notebook, beside its node directories. */
export const SIDEBAR_FILE = "sidebar.json";

/** The trash of a notebook, beside its node directories. */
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

/** The metadata every node in a notebook carries. */
export type NodeMeta = {
  title: string;
  aliases: readonly string[];
  brief: string;
  deck: string;
  created: IsoInstant;
  updated: IsoInstant;
};

/** The fields of a node's metadata a person may change. */
export type MetaPatch = Partial<Pick<NodeMeta, "title" | "aliases" | "brief" | "deck">>;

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

/** The sidebar file of a notebook. */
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

/** The trash file of a notebook. */
export type TrashFile = {
  version: typeof TRASH_VERSION;
  entries: readonly TrashEntry[];
};

/** One node in a notebook. `children` follow the sidebar, in display order. */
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

/** The tree and the trash of one notebook. */
export type WorkspaceListing = {
  tree: readonly PageNode[];
  trash: readonly TrashedPage[];
};

/**
 * One drag. `parentId` is null when the node lands at the root of its notebook.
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

/** The metadata of one notebook. */
export type NotebookMeta = {
  title: string;
  created: IsoInstant;
  updated: IsoInstant;
  style: BookStyle;
  numbering: NumberingSettings;
  statements: StatementNumbering;
};

/** The fields of a notebook's metadata a person may change. */
export type NotebookPatch = Partial<Pick<NotebookMeta, "title" | "style" | "numbering" | "statements">>;

/**
 * One notebook as the home lists it. A notebook whose file cannot be read is
 * listed with an empty title, empty instants, the mathematics style, the
 * default numbering, and the default statement settings.
 */
export type NotebookSummary = NotebookMeta & { id: string };

/** A notebook just created, together with the notebooks after the write. */
export type CreatedNotebook = {
  id: string;
  notebooks: readonly NotebookSummary[];
};

/**
 * What the renderer may ask of the main process.
 * The opened folder stays in the main process. These methods take ids, not paths.
 * A page is named by the id of its notebook and its own id, in that order.
 * `openFolder` yields null when the person cancels the dialog.
 * The window does not draw that command. The application menu asks the window to call it.
 * `onOpenFolderRequest` reports that ask, and the function it returns removes the listener.
 * `listNotebooks` yields an empty list when no folder is open.
 * `readIntro` yields an empty document when the notebook has no introduction file.
 */
export type WorkspaceApi = {
  openFolder(): Promise<readonly NotebookSummary[] | null>;
  onOpenFolderRequest(listener: () => void): () => void;
  listNotebooks(): Promise<readonly NotebookSummary[]>;
  createNotebook(title: string): Promise<CreatedNotebook>;
  updateNotebook(notebookId: string, patch: NotebookPatch): Promise<NotebookSummary>;
  readIntro(notebookId: string): Promise<BodyFile>;
  writeIntro(notebookId: string, body: BodyFile): Promise<NotebookSummary>;
  listTree(notebookId: string): Promise<WorkspaceListing>;
  readBody(notebookId: string, id: string): Promise<BodyFile>;
  writeBody(notebookId: string, id: string, body: BodyFile): Promise<NodeMeta>;
  readMeta(notebookId: string, id: string): Promise<NodeMeta>;
  updateMeta(notebookId: string, id: string, patch: MetaPatch): Promise<NodeMeta>;
  createPage(notebookId: string, parentId: string | null): Promise<CreatedPage>;
  movePage(notebookId: string, move: PageMove): Promise<WorkspaceListing>;
  moveToTrash(notebookId: string, id: string): Promise<WorkspaceListing>;
  putBack(notebookId: string, id: string): Promise<WorkspaceListing>;
  deletePermanently(notebookId: string, id: string): Promise<WorkspaceListing>;
  emptyTrash(notebookId: string): Promise<WorkspaceListing>;
};

export const workspaceChannels = {
  openFolder: "workspace:open-folder",
  listNotebooks: "workspace:list-notebooks",
  createNotebook: "workspace:create-notebook",
  updateNotebook: "workspace:update-notebook",
  readIntro: "workspace:read-intro",
  writeIntro: "workspace:write-intro",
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

/** Messages the shell sends to the window. They are not requests the window invokes. */
export const workspaceEvents = {
  openFolder: "workspace:open-folder-request",
} as const;

declare global {
  interface Window {
    workspace: WorkspaceApi;
  }
}
