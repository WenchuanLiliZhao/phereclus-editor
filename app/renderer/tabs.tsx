/**
 * The pages open in this window. Closing a tab leaves the page in the folder.
 */

import styles from "./tabs.module.scss";

export type OpenTab = {
  id: string;
  title: string;
};

export function Tabs({
  tabs,
  activeId,
  onActivate,
  onClose,
}: {
  tabs: readonly OpenTab[];
  activeId: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
}) {
  return (
    <div className={styles.tablist} role="tablist" aria-label="Open pages">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={styles.tab}
          role="tab"
          aria-selected={tab.id === activeId}
          onClick={() => onActivate(tab.id)}
        >
          <span className={styles.tabTitle}>{tab.title}</span>
          <button
            type="button"
            className={styles.tabClose}
            aria-label="Close"
            onClick={(event) => {
              event.stopPropagation();
              onClose(tab.id);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
