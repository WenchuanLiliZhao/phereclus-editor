/**
 * The settings of the opened folder.
 * Statements, environments, marks, macros, and the labels of lists apply to every notebook.
 * A notebook does not replace them. How it would is left open.
 */

import type { JSX } from "react";
import { Masthead, Sheet } from "phereclus";
import type { StatementNumbering } from "../../src/numbering/index.ts";
import type { NotebookNotation } from "../../src/notation/notation.ts";
import { WorkspaceNotationSettings } from "./notebook-settings.tsx";
import styles from "./settings.module.scss";

export function SettingsView({
  statements,
  notation,
  onStatements,
  onNotation,
}: {
  statements: StatementNumbering;
  notation: NotebookNotation;
  onStatements: (next: StatementNumbering) => void;
  onNotation: (next: NotebookNotation) => void;
}): JSX.Element {
  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead title="Settings" />
          <div className={styles.form}>
            <WorkspaceNotationSettings
              statements={statements}
              notation={notation}
              onStatements={onStatements}
              onNotation={onNotation}
            />
          </div>
        </Sheet>
      </div>
    </div>
  );
}
