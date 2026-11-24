/**
 * The column beside the open page.
 * Home and settings stand at the top. The table of contents opens with the
 * notebook the window is in, then the pages of that notebook.
 */

import { BookOpen, House, Settings } from "lucide-react";
import { Directory, ListRow, Pane, PaneGroup, type DirectoryItem } from "phereclus";
import { UNTITLED_TITLE, type OpenAppMenu, type PageNode } from "../contract.ts";
import { pageAddress } from "./address.ts";
import { copyText } from "./clipboard.ts";
import { OpenIn } from "./open-in.tsx";
import { openWhere, type OpenWhere } from "./session.ts";
import styles from "./sidebar.module.scss";
import warning from "./warning.module.scss";

function shownTitle(title: string): string {
  return title.length === 0 ? UNTITLED_TITLE : title;
}

function pageLabel(title: string, number: string) {
  const shown = shownTitle(title);
  if (number.length === 0) return shown;
  return (
    <>
      {number} {shown}
    </>
  );
}

function pageItems(
  nodes: readonly PageNode[],
  notebookId: string,
  currentPageId: string | null,
  numbers: ReadonlyMap<string, string>,
  unnumberedIds: readonly string[],
  onOpenPage: (id: string, title: string, where: OpenWhere) => void,
  onCreatePage: (parentId: string | null) => void | Promise<void>,
  onDelete: (id: string, title: string) => void,
  onToggleNumbered: (pageId: string) => void,
): DirectoryItem[] {
  return nodes.map((node) => ({
    id: node.id,
    current: node.id === currentPageId,
    content: (
      <ListRow
        label={pageLabel(node.title, numbers.get(node.id) ?? "")}
        onPress={(event) => onOpenPage(node.id, node.title, openWhere(event))}
        actionsLabel="Page actions"
        actions={[
          {
            key: "add",
            label: "Add page",
            onSelect: () => void onCreatePage(node.id),
          },
          {
            key: "delete",
            label: <span className={warning.label}>Delete</span>,
            onSelect: () => onDelete(node.id, shownTitle(node.title)),
          },
          {
            key: "copy",
            label: "Copy page id",
            onSelect: () => void copyText(pageAddress(notebookId, node.id)),
          },
          {
            key: "number",
            label: unnumberedIds.includes(node.id) ? "Number this page" : "Leave unnumbered",
            onSelect: () => onToggleNumbered(node.id),
          },
        ]}
      />
    ),
    children: pageItems(
      node.children,
      notebookId,
      currentPageId,
      numbers,
      unnumberedIds,
      onOpenPage,
      onCreatePage,
      onDelete,
      onToggleNumbered,
    ),
  }));
}

export function Sidebar({
  notebookId,
  title,
  tree,
  currentPageId,
  numbers,
  unnumberedIds,
  onOpenHome,
  onOpenSettings,
  onOpenNotebook,
  onOpenNotebookSettings,
  onOpenPage,
  onCreatePage,
  onDelete,
  onToggleNumbered,
  onItemsChange,
  workspaceTitle,
  apps,
  onOpenWorkspace,
  onCopyWorkspace,
}: {
  notebookId: string | null;
  title: string;
  tree: readonly PageNode[];
  currentPageId: string | null;
  numbers: ReadonlyMap<string, string>;
  unnumberedIds: readonly string[];
  onOpenHome: (event: { metaKey: boolean }) => void;
  onOpenSettings: (event: { metaKey: boolean }) => void;
  onOpenNotebook: (event: { metaKey: boolean }) => void;
  onOpenNotebookSettings: () => void;
  onOpenPage: (id: string, title: string, where: OpenWhere) => void;
  onCreatePage: (parentId: string | null) => void | Promise<void>;
  onDelete: (id: string, title: string) => void;
  onToggleNumbered: (pageId: string) => void;
  onItemsChange: (items: readonly DirectoryItem[]) => void;
  workspaceTitle: string;
  apps: OpenAppMenu | null;
  onOpenWorkspace: (appId: string) => void;
  onCopyWorkspace: () => void;
}) {
  return (
    <Pane
      id="sidebar-pages"
      label="Sidebar"
      ruleLabel="Sidebar width"
      storageKey="phereclus.editor.sidebar-width"
      foot={
        <div className={styles.foot}>
          <span className={styles.libraryName}>{workspaceTitle.length === 0 ? "Workspace" : workspaceTitle}</span>
          <OpenIn apps={apps} onOpen={onOpenWorkspace} onCopy={onCopyWorkspace} />
        </div>
      }
    >
      <PaneGroup>
        <div className={styles.lines}>
          <ListRow line icon={House} label="Home" onPress={(event) => onOpenHome(event)} />
          <ListRow line icon={Settings} label="Settings" onPress={(event) => onOpenSettings(event)} />
        </div>
      </PaneGroup>
      {notebookId === null ? null : (
        <PaneGroup label="Table of contents">
          <div className={styles.lines}>
            <ListRow
              line
              icon={BookOpen}
              label={shownTitle(title)}
              onPress={(event) => onOpenNotebook(event)}
              actionsLabel="Notebook actions"
              actions={[
                {
                  key: "settings",
                  label: "Notebook settings",
                  onSelect: onOpenNotebookSettings,
                },
              ]}
            />
            <Directory
              label="Table of contents"
              items={pageItems(
                tree,
                notebookId,
                currentPageId,
                numbers,
                unnumberedIds,
                onOpenPage,
                onCreatePage,
                onDelete,
                onToggleNumbered,
              )}
              onItemsChange={onItemsChange}
            />
          </div>
        </PaneGroup>
      )}
    </Pane>
  );
}
