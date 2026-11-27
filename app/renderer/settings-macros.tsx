/**
 * The macros of the folder.
 * A macro is a command a formula may use. The preset marks are not macros.
 */

import { useState } from "react";
import { Button } from "../../src/components/button";
import { presetMarks, type NotebookMacro, type NotebookNotation } from "../../src/notation/notation.ts";
import { carry } from "./settings-form.tsx";
import styles from "./notebook-settings.module.scss";

/** The next macro name. A name is letters, and it is the command without a backslash. */
function freshMacroName(macros: readonly NotebookMacro[]): string {
  const used = new Set(macros.map((item) => item.name));
  let name = "macro";
  while (used.has(name)) name += "a";
  return name;
}

function MacroRow({
  item,
  taken,
  onChange,
  onRemove,
}: {
  item: NotebookMacro;
  taken: ReadonlySet<string>;
  onChange: (next: NotebookMacro) => void;
  onRemove: () => void;
}) {
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [countDraft, setCountDraft] = useState<string | null>(null);
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so these controls are native. A rule inside the spec would use a control the package exports. */}
      <label className={styles.field}>
        <span className={styles.fieldName}>Command</span>
        <input
          className={`${styles.text} ${styles.code}`}
          type="text"
          aria-label="Command"
          placeholder="Letters, no backslash"
          spellCheck={false}
          value={nameDraft ?? item.name}
          onChange={(event) => {
            const value = event.target.value;
            if (!/^[A-Za-z]+$/.test(value) || taken.has(value)) {
              setNameDraft(value);
              return;
            }
            setNameDraft(null);
            onChange({ ...item, name: value });
          }}
          onBlur={() => setNameDraft(null)}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldName}>Arguments</span>
        <input
          className={`${styles.text} ${styles.code} ${styles.count}`}
          type="text"
          inputMode="numeric"
          aria-label="Arguments"
          placeholder="0–9"
          spellCheck={false}
          value={countDraft ?? String(item.arguments)}
          onChange={(event) => {
            const value = event.target.value;
            if (!/^[0-9]$/.test(value)) {
              setCountDraft(value);
              return;
            }
            setCountDraft(null);
            onChange({ ...item, arguments: Number(value) });
          }}
          onBlur={() => setCountDraft(null)}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldName}>Renders as</span>
        <textarea
          className={`${styles.account} ${styles.code}`}
          aria-label="Render target"
          placeholder="TeX, with #1 for the first argument"
          spellCheck={false}
          rows={2}
          value={item.definition}
          onChange={(event) => onChange({ ...item, definition: event.target.value })}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldName}>Account</span>
        <textarea
          className={styles.account}
          aria-label="Macro account"
          placeholder="What this command is"
          rows={2}
          value={item.description}
          onChange={(event) => onChange({ ...item, description: event.target.value })}
        />
      </label>
      <Button type="button" variant="outlined" size="medium" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

export function MacroSettings({
  notation,
  onNotation,
}: {
  notation: NotebookNotation;
  onNotation: (next: NotebookNotation) => void;
}) {
  const reserved = new Set(presetMarks.map((item) => item.name));

  function replaceMacro(index: number, next: NotebookMacro) {
    onNotation(carry(notation, { macros: notation.macros.map((item, place) => (place === index ? next : item)) }));
  }

  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Macros</div>
      <p className={styles.line}>
        A macro is a command in a formula. The command, the number of arguments, and the TeX it renders as are set
        apart.
      </p>
      {/* The command is typed in the row, so the row is keyed by its place. A key taken from the command would remount the row on each letter, and the field would lose focus. */}
      {notation.macros.map((item, index) => (
        <MacroRow
          key={index}
          item={item}
          taken={
            new Set([
              ...reserved,
              ...notation.macros.filter((_, place) => place !== index).map((macro) => macro.name),
            ])
          }
          onChange={(next) => replaceMacro(index, next)}
          onRemove={() => onNotation(carry(notation, { macros: notation.macros.filter((_, place) => place !== index) }))}
        />
      ))}
      <Button
        type="button"
        variant="outlined"
        size="medium"
        onClick={() =>
          onNotation(
            carry(notation, {
              macros: [
                ...notation.macros,
                { name: freshMacroName(notation.macros), arguments: 0, definition: "", description: "" },
              ],
            }),
          )
        }
      >
        New macro
      </Button>
    </div>
  );
}
