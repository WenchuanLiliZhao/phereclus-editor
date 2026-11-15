/**
 * The page tree beside the open page.
 */

import { FilePlus, FolderOpen, Trash2 } from "lucide-react";
import { Button, Directory, ListRow, Pane, PaneGroup, type DirectoryItem } from "phereclus";
import { UNTITLED_TITLE, type PageNode } from "../contract.ts";
import { copyText } from "./clipboard.ts";
import { openWhere, type OpenWhere } from "./session.ts";
import styles from "./sidebar.module.scss";

function pageItems(
  nodes: readonly PageNode[],
  onOpenPage: (id: string, title: string, where: OpenWhere) => void,
  onCreatePage: (parentId: string | null, where: OpenWhere) => void,
  onMoveToTrash: (id: string) => void,
): DirectoryItem[] {
  return nodes.map((node) => ({
    id: node.id,
    content: (
      <ListRow
        label={node.title.length === 0 ? UNTITLED_TITLE : node.title}
        onPress={(event) => onOpenPage(node.id, node.title, openWhere(event))}
        actionsLabel="Page actions"
        actions={[
          {
            key: "add",
            label: "Add page",
            onSelect: () => void onCreatePage(node.id, "current"),
          },
          {
            key: "trash",
            label: "Move to trash",
            onSelect: () => void onMoveToTrash(node.id),
          },
          {
            key: "copy",
            label: "Copy page id",
            onSelect: () => void copyText(node.id),
          },
        ]}
      />
    ),
    children: pageItems(node.children, onOpenPage, onCreatePage, onMoveToTrash),
  }));
}

export function Sidebar({
  tree,
  onOpenFolder,
  onCreatePage,
  onMoveToTrash,
  onOpenTrash,
  onOpenPage,
  onItemsChange,
}: {
  tree: readonly PageNode[];
  onOpenFolder: () => void | Promise<void>;
  onCreatePage: (parentId: string | null, where: OpenWhere) => void | Promise<void>;
  onMoveToTrash: (id: string) => void | Promise<void>;
  onOpenTrash: () => void;
  onOpenPage: (id: string, title: string, where: OpenWhere) => void;
  onItemsChange: (items: readonly DirectoryItem[]) => void;
}) {
  return (
    <Pane
      id="sidebar-pages"
      label="Pages"
      ruleLabel="Sidebar width"
      storageKey="phereclus.editor.sidebar-width"
      foot={
        <>
          <span className={styles.libraryName}>Library</span>
          <Button type="button" variant="ghost" size="medium" startIcon={Trash2} onClick={() => onOpenTrash()}>
            Trash
          </Button>
        </>
      }
    >
      <PaneGroup>
        <div className={styles.commands}>
          <Button
            type="button"
            variant="ghost"
            size="medium"
            startIcon={FolderOpen}
            className={styles.command}
            onClick={() => void onOpenFolder()}
          >
            Open folder
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="medium"
            startIcon={FilePlus}
            className={styles.command}
            onClick={(event) => void onCreatePage(null, openWhere(event))}
          >
            New page
          </Button>
        </div>
      </PaneGroup>
      <PaneGroup label="Pages">
        <Directory
          label="Pages"
          items={pageItems(tree, onOpenPage, onCreatePage, onMoveToTrash)}
          onItemsChange={onItemsChange}
        />
      </PaneGroup>
    </Pane>
  );
}
