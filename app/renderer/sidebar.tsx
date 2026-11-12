/**
 * The page tree beside the open page.
 */

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, Directory, type ButtonProps, type DirectoryItem } from "phereclus";
import type { PageNode } from "../contract.ts";
import { useSidebarPane } from "./sidebar-pane.ts";
import styles from "./sidebar.module.scss";

function pageItems(
  nodes: readonly PageNode[],
  onOpenPage: (id: string, title: string) => void,
  onCreatePage: (parentId: string | null) => void,
): DirectoryItem[] {
  return nodes.map((node) => ({
    id: node.id,
    content: (
      <div className={styles.pageRow}>
        <button
          type="button"
          className={styles.pageName}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          onClick={() => onOpenPage(node.id, node.title)}
        >
          {node.title}
        </button>
        <Button
          type="button"
          variant="ghost"
          size="small"
          aria-label="New subpage"
          startIcon={Plus as NonNullable<ButtonProps["startIcon"]>}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            void onCreatePage(node.id);
          }}
        />
      </div>
    ),
    children: pageItems(node.children, onOpenPage, onCreatePage),
  }));
}

export function Sidebar({
  tree,
  onOpenFolder,
  onCreatePage,
  onOpenPage,
  onItemsChange,
}: {
  tree: readonly PageNode[];
  onOpenFolder: () => void | Promise<void>;
  onCreatePage: (parentId: string | null) => void | Promise<void>;
  onOpenPage: (id: string, title: string) => void;
  onItemsChange: (items: readonly DirectoryItem[]) => void;
}) {
  const [pane, setPane] = useState<HTMLElement | null>(null);
  const drag = useSidebarPane(pane);
  return (
    <aside ref={setPane} className={styles.sidebar} style={drag.paneStyle} aria-label="Pages">
      <div className={styles.sidebarScroll}>
        <div className={styles.sidebarHeader}>
          <Button type="button" variant="ghost" size="medium" onClick={() => void onOpenFolder()}>
            Open folder
          </Button>
          <Button type="button" variant="ghost" size="medium" onClick={() => void onCreatePage(null)}>
            New page
          </Button>
        </div>
        <p className={styles.sidebarLabel}>Pages</p>
        <div className={styles.tree}>
          <Directory label="Pages" items={pageItems(tree, onOpenPage, onCreatePage)} onItemsChange={onItemsChange} />
        </div>
      </div>
      <div
        className={styles.rule}
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Sidebar width"
        {...drag.separator}
      />
    </aside>
  );
}
