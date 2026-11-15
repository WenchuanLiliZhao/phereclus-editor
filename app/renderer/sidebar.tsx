/**
 * The page tree beside the open page.
 */

import { useRef, useState } from "react";
import { Ellipsis, Trash2 } from "lucide-react";
import { Button, Directory, type DirectoryItem } from "phereclus";
import { Dropdown } from "../../src/components/dropdown/index.tsx";
import { UNTITLED_TITLE, type PageNode } from "../contract.ts";
import { copyText } from "./clipboard.ts";
import { openWhere, type OpenWhere } from "./session.ts";
import { useSidebarPane } from "./sidebar-pane.ts";
import styles from "./sidebar.module.scss";

/** The distance, in pixels, at which Directory turns a press into a carry. */
const carryDistance = 4;

function PageName({
  id,
  title,
  onOpenPage,
}: {
  id: string;
  title: string;
  onOpenPage: (id: string, title: string, where: OpenWhere) => void;
}) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const label = title.length === 0 ? UNTITLED_TITLE : title;
  return (
    <button
      type="button"
      className={styles.pageName}
      onPointerDown={(event) => {
        origin.current = { x: event.clientX, y: event.clientY };
      }}
      onClick={(event) => {
        const start = origin.current;
        origin.current = null;
        if (start !== null) {
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (dx * dx + dy * dy >= carryDistance * carryDistance) {
            event.preventDefault();
            return;
          }
        }
        onOpenPage(id, title, openWhere(event));
      }}
    >
      {label}
    </button>
  );
}

function pageItems(
  nodes: readonly PageNode[],
  onOpenPage: (id: string, title: string, where: OpenWhere) => void,
  onCreatePage: (parentId: string | null, where: OpenWhere) => void,
  onMoveToTrash: (id: string) => void,
): DirectoryItem[] {
  return nodes.map((node) => ({
    id: node.id,
    content: (
      <div className={styles.pageRow}>
        <PageName id={node.id} title={node.title} onOpenPage={onOpenPage} />
        <div
          className={styles.pageMenu}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
        >
          <Dropdown
            align="end"
            trigger={
              <Button type="button" variant="ghost" size="small" aria-label="Page actions" startIcon={Ellipsis} />
            }
            items={[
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
        </div>
      </div>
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
  const [pane, setPane] = useState<HTMLElement | null>(null);
  const drag = useSidebarPane(pane);
  return (
    <aside ref={setPane} className={styles.sidebar} style={drag.paneStyle} aria-label="Pages">
      <div className={styles.sidebarScroll}>
        <div className={styles.sidebarHeader}>
          <Button type="button" variant="ghost" size="medium" onClick={() => void onOpenFolder()}>
            Open folder
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="medium"
            onClick={(event) => void onCreatePage(null, openWhere(event))}
          >
            New page
          </Button>
        </div>
        <p className={styles.sidebarLabel}>Pages</p>
        <div className={styles.tree}>
          <Directory
            label="Pages"
            items={pageItems(tree, onOpenPage, onCreatePage, onMoveToTrash)}
            onItemsChange={onItemsChange}
          />
        </div>
      </div>
      <div className={styles.libraryBar}>
        <span className={styles.libraryName}>Library</span>
        <Button type="button" variant="ghost" size="medium" startIcon={Trash2} onClick={() => onOpenTrash()}>
          Trash
        </Button>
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
