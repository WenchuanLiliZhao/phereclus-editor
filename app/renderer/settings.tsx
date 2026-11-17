/**
 * The settings of the window.
 * The opening is a sheet, and nothing stands under it until the settings are decided.
 */

import type { JSX } from "react";
import { Masthead, Sheet } from "phereclus";
import styles from "./settings.module.scss";

export function SettingsView(): JSX.Element {
  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead title="Settings" />
        </Sheet>
      </div>
    </div>
  );
}
