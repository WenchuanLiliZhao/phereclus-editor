/**
 * The settings of the opened folder.
 * The pages stand in a column beside the sheet. A notebook does not replace them.
 * How it would is left open.
 */

import type { JSX } from "react";
import type { StatementNumbering } from "../../src/numbering/index.ts";
import type { NotebookNotation } from "../../src/notation/notation.ts";
import { FolderSettings } from "./folder-settings.tsx";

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
    <FolderSettings
      statements={statements}
      notation={notation}
      onStatements={onStatements}
      onNotation={onNotation}
    />
  );
}
