/**
 * The pages of one settings surface.
 * The column stands beside the sheet when the surface has more than one page.
 * The open page is kept here, and it is not an address and not a tab.
 */

import { useState, type JSX, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ListRow } from "../../src/components/list-row";
import { Masthead, Sheet } from "../../src/combinations/sheet";
import { Pane, PaneGroup } from "../../src/combinations/basic-layout";
import styles from "./settings-nav.module.scss";

/** One page of a settings surface. The id is stable. The title is the row. */
export type SettingsPage = {
  id: string;
  title: string;
  icon?: LucideIcon;
  content: ReactNode;
};

export function SettingsPages({
  title,
  pages,
  storageKey,
}: {
  title: string;
  pages: readonly SettingsPage[];
  storageKey?: string;
}): JSX.Element {
  const [open, setOpen] = useState(pages[0]?.id ?? "");
  const page = pages.find((item) => item.id === open) ?? pages[0];
  const showNav = pages.length > 1;
  return (
    <div className={styles.folio}>
      {showNav ? (
        <Pane
          id="settings-pages"
          label="Settings pages"
          ruleLabel="Settings pages width"
          storageKey={storageKey ?? null}
        >
          <PaneGroup>
            <div className={styles.nav}>
              {pages.map((item) => (
                <div key={item.id} className={item.id === page?.id ? styles.current : undefined}>
                  <ListRow line icon={item.icon} label={item.title} onPress={() => setOpen(item.id)} />
                </div>
              ))}
            </div>
          </PaneGroup>
        </Pane>
      ) : null}
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead title={title} />
          <div className={styles.form}>{page?.content}</div>
        </Sheet>
      </div>
    </div>
  );
}
