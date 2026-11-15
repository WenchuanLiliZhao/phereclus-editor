/**
 * The pages open in this window. Closing a tab leaves the page in the folder.
 * Back and forward walk the pages the current tab has shown.
 */

import { BackForward } from "../../src/components/back-forward/index.tsx";
import { UNTITLED_TITLE } from "../contract.ts";
import styles from "./tabs.module.scss";

export function Tabs({
  tabs,
  activeId,
  canBack,
  canForward,
  onActivate,
  onClose,
  onBack,
  onForward,
}: {
  tabs: readonly { id: string; title: string }[];
  activeId: string | null;
  canBack: boolean;
  canForward: boolean;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onBack: () => void;
  onForward: () => void;
}) {
  return (
    <div className={styles.bar}>
      <BackForward canBack={canBack} canForward={canForward} onBack={onBack} onForward={onForward} />
      <div className={styles.tablist} role="tablist" aria-label="Open pages">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            className={styles.tab}
            role="tab"
            aria-selected={tab.id === activeId}
            onClick={() => onActivate(tab.id)}
          >
            <span className={styles.tabTitle}>{tab.title.length === 0 ? UNTITLED_TITLE : tab.title}</span>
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
    </div>
  );
}
