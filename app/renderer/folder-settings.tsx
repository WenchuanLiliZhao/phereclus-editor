/**
 * The pages of the folder settings.
 * A later page is one module and one row of this table.
 */

import type { JSX } from "react";
import { Braces, List, Pilcrow, TextQuote } from "lucide-react";
import type { StatementNumbering } from "../../src/numbering/index.ts";
import type { NotebookNotation } from "../../src/notation/notation.ts";
import { EnvironmentSettings, MarkSettings } from "./settings-environments.tsx";
import { ListSettings, ReferenceSettings } from "./settings-lists.tsx";
import { MacroSettings } from "./settings-macros.tsx";
import { SettingsPages } from "./settings-nav.tsx";
import { StatementSettings } from "./settings-statements.tsx";

export function FolderSettings({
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
    <SettingsPages
      title="Settings"
      storageKey="phereclus.editor.settings-width"
      pages={[
        {
          id: "statements",
          title: "Statements",
          icon: TextQuote,
          content: (
            <StatementSettings
              statements={statements}
              notation={notation}
              onStatements={onStatements}
              onNotation={onNotation}
            />
          ),
        },
        {
          id: "lists",
          title: "Lists",
          icon: List,
          content: (
            <>
              <ListSettings notation={notation} onNotation={onNotation} />
              <ReferenceSettings notation={notation} onNotation={onNotation} />
            </>
          ),
        },
        {
          id: "environments",
          title: "Environments",
          icon: Pilcrow,
          content: (
            <>
              <EnvironmentSettings notation={notation} onNotation={onNotation} />
              <MarkSettings />
            </>
          ),
        },
        {
          id: "macros",
          title: "Macros",
          icon: Braces,
          content: <MacroSettings notation={notation} onNotation={onNotation} />,
        },
      ]}
    />
  );
}
