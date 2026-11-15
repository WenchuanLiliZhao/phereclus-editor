/**
 * The pages in the trash, in the order the listing gives them.
 * A row puts a page back or asks before it is deleted. Empty trash asks once
 * for the pages listed when the dialog opened. Closing the dialog deletes nothing.
 */

import { useState } from "react";
import { Ellipsis } from "lucide-react";
import { Button, Pop } from "phereclus";
import { Dropdown } from "../../src/components/dropdown/index.tsx";
import { UNTITLED_TITLE, type TrashedPage } from "../contract.ts";
import styles from "./trash.module.scss";

function shownTitle(title: string): string {
  return title.length === 0 ? UNTITLED_TITLE : title;
}

function emptyTrashNotice(count: number): string {
  if (count === 1) return "Empty trash deletes 1 page. It cannot be put back.";
  return `Empty trash deletes ${count} pages. They cannot be put back.`;
}

export function TrashList({
  pages,
  onOpen,
  onPutBack,
  onDeletePermanently,
  onEmptyTrash,
}: {
  pages: readonly TrashedPage[];
  onOpen: (id: string, title: string) => void;
  onPutBack: (id: string) => void | Promise<void>;
  onDeletePermanently: (id: string) => void | Promise<void>;
  onEmptyTrash: (ids: readonly string[]) => void | Promise<void>;
}) {
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
  const [pendingEmpty, setPendingEmpty] = useState<readonly string[] | null>(null);

  function askEmpty() {
    if (pages.length === 0) return;
    setPendingEmpty(pages.map((page) => page.id));
  }

  return (
    <div className={styles.list}>
      {pages.length === 0 ? (
        <p className={styles.empty}>The trash is empty.</p>
      ) : (
        <div className={styles.rows}>
          {pages.map((page) => {
            const title = shownTitle(page.title);
            return (
              <div key={page.id} className={styles.row}>
                <button type="button" className={styles.name} onClick={() => onOpen(page.id, page.title)}>
                  {title}
                </button>
                <div className={styles.menu}>
                  <Dropdown
                    align="end"
                    trigger={
                      <Button type="button" variant="ghost" size="small" aria-label="Page actions" startIcon={Ellipsis} />
                    }
                    items={[
                      {
                        key: "put-back",
                        label: "Put back",
                        onSelect: () => void onPutBack(page.id),
                      },
                      {
                        key: "delete",
                        label: "Delete permanently",
                        onSelect: () => setPendingDelete({ id: page.id, title }),
                      },
                    ]}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className={styles.emptying}>
        <Button type="button" variant="ghost" size="medium" onClick={askEmpty}>
          Empty trash
        </Button>
      </div>
      <Pop open={pendingDelete !== null} label="Delete page" onClose={() => setPendingDelete(null)}>
        {pendingDelete === null ? null : (
          <>
            <p className={styles.copy}>{`Delete "${pendingDelete.title}" permanently.`}</p>
            <p className={styles.copy}>The page cannot be put back.</p>
            <Button
              type="button"
              variant="outlined"
              size="medium"
              className={styles.confirm}
              onClick={() => {
                const id = pendingDelete.id;
                setPendingDelete(null);
                void onDeletePermanently(id);
              }}
            >
              Delete permanently
            </Button>
          </>
        )}
      </Pop>
      <Pop open={pendingEmpty !== null} label="Empty trash" onClose={() => setPendingEmpty(null)}>
        {pendingEmpty === null ? null : (
          <>
            <p className={styles.copy}>{emptyTrashNotice(pendingEmpty.length)}</p>
            <Button
              type="button"
              variant="outlined"
              size="medium"
              className={styles.confirm}
              onClick={() => {
                const ids = pendingEmpty;
                setPendingEmpty(null);
                void onEmptyTrash(ids);
              }}
            >
              Empty trash
            </Button>
          </>
        )}
      </Pop>
    </div>
  );
}
