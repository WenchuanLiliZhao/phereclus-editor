/**
 * The seam between the workspace, the Electron main process, and the renderer.
 * It names the listing, a move, and the messages that cross the process boundary.
 * The document shape comes from the document module.
 * It does not read the disk and it does not draw.
 */

import type { DocNode } from "../src/document/node.ts";
import type { BookStyle, NumberingSettings, StatementNumbering } from "../src/numbering/index.ts";
import type { NotebookNotation } from "../src/notation/notation.ts";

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

/** The settings of the opened folder, beside the notebook directories. */
export const SETTINGS_FILE = "settings.json";

/** The error a write throws when the file changed after the editor last read it. */
export const STALE_FILE = "Stale file.";

/**
 * A change on disk that the editor did not just write.
 * `notebooks` is a notebook added or removed. `notebook` is that notebook's own file.
 * `tree` is the sidebar, or a page directory. `page` is `meta.json` or `body.json`.
 * `figure` is a file under `figures/<src>/`.
 */
export type DiskNotice =
  | { kind: "workspace" }
  | { kind: "settings" }
  | { kind: "assets" }
  | { kind: "notebooks" }
  | { kind: "notebook"; notebookId: string }
  | { kind: "intro"; notebookId: string }
  | { kind: "tree"; notebookId: string }
  | { kind: "page"; notebookId: string; pageId: string }
  | { kind: "figure"; notebookId: string; pageId: string; src: string };

/** The directory of assets, beside the notebook directories. */
export const ASSETS_DIR = "assets";

/** The document file version this editor writes. */
export const BODY_VERSION = 1;

/** The sidebar file version this editor writes. */
export const SIDEBAR_VERSION = 1;

/** The title shown when a node has none. */
export const UNTITLED_TITLE = "Untitled";

/** An ISO 8601 instant in UTC, as `Date.prototype.toISOString` writes it. */
export type IsoInstant = string;

/**
 * A deck is plain text, or one paragraph when it holds a mark or an inline node.
 * An empty deck is `""`.
 */
export type DeckValue = string | DocNode;

/** The metadata every node in a notebook carries. */
export type NodeMeta = {
  title: string;
  aliases: readonly string[];
  brief: string;
  deck: DeckValue;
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

/**
 * One tab a later launch opens. The kind is the place that tab shows.
 * Home and the window settings name no notebook. A notebook, its settings, and a page do.
 */
export type ReadingTab =
  | { kind: "home" }
  | { kind: "settings" }
  | { kind: "notebook"; notebookId: string }
  | { kind: "notebookSettings"; notebookId: string }
  | { kind: "page"; notebookId: string; pageId: string };

/**
 * The page last read in the open folder, the tabs open there, and the rows closed in each notebook.
 * `collapsed` maps a notebook id to the page ids that are closed. A missing notebook is open.
 * `tabs` is null when this record was written before tabs were stored. An empty list is a row the reader closed.
 * `active` is the index of the tab in front. It is ignored when `tabs` is null or empty.
 */
export type ReadingPlace = {
  notebookId: string | null;
  pageId: string | null;
  collapsed: Readonly<Record<string, readonly string[]>>;
  tabs: readonly ReadingTab[] | null;
  active: number;
};

/** The sidebar file of a notebook. */
export type SidebarFile = {
  version: typeof SIDEBAR_VERSION;
  items: readonly SidebarItem[];
};

/** One node in a notebook. `children` follow the sidebar, in display order. */
export type PageNode = {
  id: string;
  title: string;
  children: readonly PageNode[];
};

/** The page tree of one notebook, in the order the sidebar records. */
export type WorkspaceListing = {
  tree: readonly PageNode[];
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
  notation: NotebookNotation;
};

/** The fields of a notebook's metadata a person may change. */
export type NotebookPatch = Partial<Pick<NotebookMeta, "title" | "style" | "numbering" | "statements" | "notation">>;

/**
 * Statements, environments, and macros for every notebook in the opened folder.
 * A notebook may still carry the same two keys. This stage does not apply those
 * keys. How a notebook would replace this value is left open.
 */
export type WorkspaceSettings = {
  statements: StatementNumbering;
  notation: NotebookNotation;
};

/** The fields of the folder settings a person may change. */
export type WorkspaceSettingsPatch = Partial<WorkspaceSettings>;

/**
 * One notebook as the home lists it. A notebook whose file cannot be read is
 * listed with an empty title, empty instants, the mathematics style, the
 * default numbering, and the default statement settings.
 */
export type NotebookSummary = NotebookMeta & { id: string };

/** One directory under `assets`, named by that directory. */
export type AssetSummary = { id: string };

/**
 * One application that can open an asset directory.
 * `icon` is a data URL of the picture the system draws for that application, or null when it has none.
 * It is not a path.
 */
export type OpenAppChoice = { id: string; label: string; icon: string | null };

/**
 * The applications installed on this computer, in menu order.
 * `asset` is the choice an asset row marks. `workspace` is the choice the sidebar foot marks.
 * Each is the file manager when no choice has been stored for it, and when its stored choice is not among `apps`.
 * The two choices do not stand in for each other.
 */
export type OpenApps = { apps: readonly OpenAppChoice[]; asset: string; workspace: string };

/**
 * One open-in control.
 * `current` is the choice that control marks.
 */
export type OpenAppMenu = { apps: readonly OpenAppChoice[]; current: string };

/** A notebook just created, together with the notebooks after the write. */
export type CreatedNotebook = {
  id: string;
  notebooks: readonly NotebookSummary[];
};

/** The workspace the shell holds. Its path stays in the main process. */
export type WorkspaceInfo = { title: string };

/**
 * One folder the shell has opened.
 * `folder` is the name of the directory, not its path. The path stays in the main process.
 */
export type RecentWorkspace = { title: string; folder: string };

/** How one file Phereclus owns compares with the file this editor writes. */
export type PresetState = "missing" | "current" | "outdated" | "modified";

/**
 * The files Phereclus owns.
 * `name` is a path from the workspace root. `newer` means a later editor prepared the folder.
 */
export type PresetReport = {
  newer: boolean;
  files: readonly { name: string; state: PresetState }[];
};

/**
 * The outcome of opening a folder. A refusal carries the sentence the window shows.
 * The path stays in the main process.
 */
export type OpenWorkspaceResult =
  | { status: "opened"; workspace: WorkspaceInfo; notebooks: readonly NotebookSummary[] }
  | { status: "cancelled" }
  | { status: "refused"; reason: string };

/** The outcome of bringing the files Phereclus owns up to this editor. */
export type RefreshPresetsResult =
  | { status: "updated"; report: PresetReport }
  | { status: "cancelled"; report: PresetReport }
  | { status: "newer"; report: PresetReport };

/**
 * The outcome of creating a workspace. `folder` is the name of the new directory, not its path.
 * A refusal carries the sentence the window shows.
 */
export type CreateWorkspaceResult =
  | { status: "created"; workspace: WorkspaceInfo; folder: string; notebooks: readonly NotebookSummary[] }
  | { status: "cancelled" }
  | { status: "refused"; reason: string };

/**
 * What the renderer may ask of the main process.
 * The workspace stays in the main process. These methods take ids, not paths.
 * A page is named by the id of its notebook and its own id, in that order.
 * `readWorkspace` yields null when no workspace is open.
 * `createWorkspace` asks the person where to place the new directory, then opens it.
 * `openWorkspace` asks the person for an existing folder, adds the files it lacks after confirmation, and opens it.
 * `listRecent` names folders opened before, newest first. It carries no path.
 * `openRecent` opens the folder at that place in the list `listRecent` last returned.
 * The application menu asks the window to show the form; `onNewWorkspaceRequest` reports that ask,
 * and the function it returns removes the listener.
 * `onOpenWorkspaceRequest` reports the menu ask to open a folder, and the function it returns removes the listener.
 * `onOpenRecentRequest` reports a choice from Open Recent. The number is the place in `listRecent`. The function it returns removes the listener.
 * `inset` is whether the frame is inset. The inset frame is the hidden title bar of macOS.
 * `readPresets` yields null when no workspace is open.
 * `refreshPresets` replaces a missing or out-of-date file, and asks before moving a changed file to the Trash.
 * `listNotebooks` yields an empty list when no workspace is open.
 * `listAssets` yields an empty list when no workspace is open, and when `assets` is not a directory.
 * `listOpenApps` names the applications this computer can open a directory with, each with the system icon as a data URL. It carries no path. It names the asset choice and the workspace choice apart.
 * `openAsset` opens that directory in the named application and stores the choice for asset rows.
 * `copyAssetPath` puts the absolute path on the clipboard. The window does not receive it.
 * `openWorkspaceIn` opens the workspace directory in the named application and stores the choice for the sidebar foot.
 * `copyWorkspacePath` puts the absolute path of the workspace directory on the clipboard. The window does not receive it.
 * `readIntro` yields an empty document when the notebook has no introduction file.
 * `onDisk` reports a change on disk that the editor did not just write.
 * The function it returns removes the listener. A write that finds the file already changed rejects with `Stale file.`
 * `readReading` is the page last read in the open folder, the tabs open there, and the rows closed in each notebook.
 * It is null when no folder is open, and when this launch was named by `PHERECLUS_WORKSPACE`.
 * `rememberPage` records that page and leaves the closed rows and the tabs. `rememberCollapsed` replaces the closed rows of one notebook.
 * `rememberTabs` replaces the open tabs and their order. When the tab in front is a page, that page becomes the page last read.
 * None of the three receives a path. A launch named by `PHERECLUS_WORKSPACE` does not write them.
 */
export type WorkspaceApi = {
  readWorkspace(): Promise<WorkspaceInfo | null>;
  createWorkspace(title: string): Promise<CreateWorkspaceResult>;
  openWorkspace(): Promise<OpenWorkspaceResult>;
  listRecent(): Promise<readonly RecentWorkspace[]>;
  openRecent(index: number): Promise<OpenWorkspaceResult>;
  onNewWorkspaceRequest(listener: () => void): () => void;
  onOpenWorkspaceRequest(listener: () => void): () => void;
  onOpenRecentRequest(listener: (index: number) => void): () => void;
  /** Whether the frame is inset. The inset frame is the hidden title bar of macOS. */
  readonly inset: boolean;
  readPresets(): Promise<PresetReport | null>;
  refreshPresets(): Promise<RefreshPresetsResult>;
  listNotebooks(): Promise<readonly NotebookSummary[]>;
  listAssets(): Promise<readonly AssetSummary[]>;
  listOpenApps(): Promise<OpenApps>;
  openAsset(id: string, appId: string): Promise<void>;
  copyAssetPath(id: string): Promise<void>;
  openWorkspaceIn(appId: string): Promise<void>;
  copyWorkspacePath(): Promise<void>;
  /** The folder settings. A missing file is the default. No open folder is the default. */
  readSettings(): Promise<WorkspaceSettings>;
  updateSettings(patch: WorkspaceSettingsPatch): Promise<WorkspaceSettings>;
  createNotebook(title: string): Promise<CreatedNotebook>;
  updateNotebook(notebookId: string, patch: NotebookPatch): Promise<NotebookSummary>;
  readIntro(notebookId: string): Promise<BodyFile>;
  writeIntro(notebookId: string, body: BodyFile): Promise<NotebookSummary>;
  listTree(notebookId: string): Promise<WorkspaceListing>;
  readBody(notebookId: string, id: string): Promise<BodyFile>;
  /** The data URL of one image stored with a page. A missing file rejects. */
  readFigure(notebookId: string, pageId: string, src: string): Promise<string>;
  /** The compiled script and style of a program stored with a page. A refused import rejects. */
  readFigureProgram(notebookId: string, pageId: string, src: string): Promise<CompiledFigure>;
  writeBody(notebookId: string, id: string, body: BodyFile): Promise<NodeMeta>;
  readMeta(notebookId: string, id: string): Promise<NodeMeta>;
  updateMeta(notebookId: string, id: string, patch: MetaPatch): Promise<NodeMeta>;
  createPage(notebookId: string, parentId: string | null): Promise<CreatedPage>;
  movePage(notebookId: string, move: PageMove): Promise<WorkspaceListing>;
  deletePage(notebookId: string, id: string): Promise<WorkspaceListing>;
  deleteNotebook(notebookId: string): Promise<readonly NotebookSummary[]>;
  /** Opens an `http`, `https`, or `mailto` address. Any other address is ignored. */
  openExternal(url: string): Promise<void>;
  onDisk(listener: (notices: readonly DiskNotice[]) => void): () => void;
  readReading(): Promise<ReadingPlace | null>;
  rememberPage(notebookId: string, pageId: string): Promise<void>;
  rememberCollapsed(notebookId: string, collapsed: readonly string[]): Promise<void>;
  rememberTabs(tabs: readonly ReadingTab[], active: number): Promise<void>;
};

/** A program compiled for a sandboxed frame. The source is not included. */
export type CompiledFigure = { script: string; css: string };

export const workspaceChannels = {
  readWorkspace: "workspace:read-workspace",
  createWorkspace: "workspace:create-workspace",
  openWorkspace: "workspace:open-workspace",
  listRecent: "workspace:list-recent",
  openRecent: "workspace:open-recent",
  readPresets: "workspace:read-presets",
  refreshPresets: "workspace:refresh-presets",
  listNotebooks: "workspace:list-notebooks",
  listAssets: "workspace:list-assets",
  listOpenApps: "workspace:list-open-apps",
  openAsset: "workspace:open-asset",
  copyAssetPath: "workspace:copy-asset-path",
  openWorkspaceIn: "workspace:open-workspace-in",
  copyWorkspacePath: "workspace:copy-workspace-path",
  readSettings: "workspace:read-settings",
  updateSettings: "workspace:update-settings",
  createNotebook: "workspace:create-notebook",
  updateNotebook: "workspace:update-notebook",
  readIntro: "workspace:read-intro",
  writeIntro: "workspace:write-intro",
  listTree: "workspace:list-tree",
  readBody: "workspace:read-body",
  readFigure: "workspace:read-figure",
  readFigureProgram: "workspace:read-figure-program",
  writeBody: "workspace:write-body",
  readMeta: "workspace:read-meta",
  updateMeta: "workspace:update-meta",
  createPage: "workspace:create-page",
  movePage: "workspace:move-page",
  deletePage: "workspace:delete-page",
  deleteNotebook: "workspace:delete-notebook",
  openExternal: "workspace:open-external",
  readReading: "workspace:read-reading",
  rememberPage: "workspace:remember-page",
  rememberCollapsed: "workspace:remember-collapsed",
  rememberTabs: "workspace:remember-tabs",
} as const;

/** Messages the shell sends to the window. They are not requests the window invokes. */
export const workspaceEvents = {
  newWorkspace: "workspace:new-workspace-request",
  openWorkspace: "workspace:open-workspace-request",
  openRecent: "workspace:open-recent-request",
  disk: "workspace:disk",
} as const;

declare global {
  interface Window {
    workspace: WorkspaceApi;
  }
}
