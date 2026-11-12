/**
 * The seam between the workspace, the Electron main process, and the renderer.
 * It names the tree, a move, and the messages that cross the process boundary.
 * It does not read the disk and it does not draw.
 */

/** The markdown file of a page. */
export const BODY_FILE = "body.md";

/** Sibling order beside `body.md`, and at the workspace root. */
export const ORDER_FILE = "order.json";

/** The title used when a page has no heading yet. */
export const UNTITLED_TITLE = "Untitled";

/** The body written when a page is created. Its first heading is `Untitled`. */
export const NEW_PAGE_MARKDOWN = "# Untitled\n\n";

/**
 * The visible name of a page, read from its markdown.
 * Take the first line that is not blank. Strip one run of leading `#` marks
 * and the spaces that follow them. A blank result is `Untitled`.
 */
export type PageTitle = (markdown: string) => string;

/** One page in the opened folder. `children` are nested pages, in display order. */
export type PageNode = {
  id: string;
  title: string;
  children: readonly PageNode[];
};

/** Sibling ids, in display order. */
export type OrderFile = {
  children: readonly string[];
};

/**
 * One drag. `parentId` is null when the page lands at the workspace root.
 * `index` is the position among the destination parent's children after the
 * page has left its previous place.
 */
export type PageMove = {
  id: string;
  parentId: string | null;
  index: number;
};

/** A page just created, together with the tree after the write. */
export type CreatedPage = {
  id: string;
  title: string;
  tree: readonly PageNode[];
};

/**
 * What the renderer may ask of the main process.
 * The opened folder stays in the main process. These methods take ids, not paths.
 * `openFolder` yields null when the person cancels the dialog.
 * `listTree` yields an empty list when no folder is open.
 */
export type WorkspaceApi = {
  openFolder(): Promise<readonly PageNode[] | null>;
  listTree(): Promise<readonly PageNode[]>;
  readBody(id: string): Promise<string>;
  writeBody(id: string, markdown: string): Promise<void>;
  createPage(parentId: string | null): Promise<CreatedPage>;
  movePage(move: PageMove): Promise<readonly PageNode[]>;
};

export const workspaceChannels = {
  openFolder: "workspace:open-folder",
  listTree: "workspace:list-tree",
  readBody: "workspace:read-body",
  writeBody: "workspace:write-body",
  createPage: "workspace:create-page",
  movePage: "workspace:move-page",
} as const;

declare global {
  interface Window {
    workspace: WorkspaceApi;
  }
}
