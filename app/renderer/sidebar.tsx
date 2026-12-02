/**
 * The column beside the open page.
 * Home and settings stand at the top. The table of contents opens with the
 * title of the notebook the window is in, then the pages of that notebook.
 * A new page at the root of the notebook is made from that title.
 */

import { Ellipsis, House, Plus, Settings2 } from "lucide-react";
import { Button, type ButtonProps } from "../../src/components/button";
import { Directory, type DirectoryItem } from "../../src/components/directory";
import { Dropdown } from "../../src/components/dropdown";
import { ListRow } from "../../src/components/list-row";
import { Pane, PaneGroup } from "../../src/combinations/basic-layout";
import { UNTITLED_TITLE, type OpenAppMenu, type PageNode } from "../contract.ts";
import { pageAddress } from "./address.ts";
import { copyText } from "./clipboard.ts";
import { OpenIn } from "./open-in.tsx";
import { openWhere, type OpenWhere } from "./session.ts";
import styles from "./sidebar.module.scss";
import warning from "./warning.module.scss";

function idsInTree(nodes: readonly PageNode[]): Set<string> {
  const ids = new Set<string>();
  const walk = (list: readonly PageNode[]) => {
    for (const node of list) {
      ids.add(node.id);
      walk(node.children);
    }
  };
  walk(nodes);
  return ids;
}

/** The closed ids that are still rows of this tree. An id the tree no longer has is left out. */
function collapsedInTree(ids: readonly string[], nodes: readonly PageNode[]): ReadonlySet<string> {
  const known = idsInTree(nodes);
  const closed = new Set<string>();
  for (const id of ids) {
    if (known.has(id)) closed.add(id);
  }
  return closed;
}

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
  collapsedIds,
  onCollapsedChange,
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
  collapsedIds: readonly string[];
  onCollapsedChange: (ids: readonly string[]) => void;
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
      overlay={<div data-window-drag="" />}
    >
      <PaneGroup>
        <div className={styles.lines}>
          <ListRow line icon={House} label="Home" onPress={(event) => onOpenHome(event)} />
          <ListRow line icon={Settings2} label="Settings" onPress={(event) => onOpenSettings(event)} />
        </div>
      </PaneGroup>
      {notebookId === null ? null : (
        <PaneGroup
          heading={{ text: shownTitle(title), onPress: (event) => onOpenNotebook(event) }}
          tools={
            <>
              <span className={styles.reveal} data-reveal="">
                <Dropdown
                  align="end"
                  items={[
                    {
                      key: "settings",
                      label: "Notebook settings",
                      onSelect: onOpenNotebookSettings,
                    },
                  ]}
                  trigger={
                    <Button
                      type="button"
                      variant="ghost"
                      size="small"
                      aria-label="Notebook actions"
                      startIcon={Ellipsis as NonNullable<ButtonProps["startIcon"]>}
                    />
                  }
                />
              </span>
              <Button
                type="button"
                variant="ghost"
                size="small"
                aria-label="New page"
                startIcon={Plus as NonNullable<ButtonProps["startIcon"]>}
                onClick={() => {
                  void onCreatePage(null);
                }}
              />
            </>
          }
        >
          <div className={styles.lines}>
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
              collapsed={collapsedInTree(collapsedIds, tree)}
              onCollapsedChange={(closed) => onCollapsedChange([...closed])}
            />
          </div>
        </PaneGroup>
      )}
    </Pane>
  );
}
