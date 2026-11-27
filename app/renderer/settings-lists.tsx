/**
 * The lists of the folder, and the ink of a reference.
 * The ink is one control, so it stands on this page rather than on a page of its own.
 */

import { useState } from "react";
import { Button } from "../../src/components/button";
import { Dropdown } from "../../src/components/dropdown";
import { spellLabel, type ListFont } from "../../src/notation/lists.ts";
import { referenceInks, type NotebookNotation, type ReferenceInk } from "../../src/notation/notation.ts";
import styles from "./notebook-settings.module.scss";

const LEVEL_NAMES = ["First", "Second", "Third", "Fourth"];

function levelName(index: number): string {
  return LEVEL_NAMES[index] ?? `Level ${index + 1}`;
}

const LIST_FONTS: { key: string; label: string; font: ListFont | null }[] = [
  { key: "text", label: "As the text", font: null },
  { key: "upright", label: "Upright", font: "upright" },
  { key: "bold", label: "Bold", font: "bold" },
  { key: "italic", label: "Italic", font: "italic" },
];

export function ListSettings({
  notation,
  onNotation,
}: {
  notation: NotebookNotation;
  onNotation: (next: NotebookNotation) => void;
}) {
  const lists = notation.lists;

  function setEnumerate(index: number, patch: { label?: string; font?: ListFont | null }) {
    onNotation({
      ...notation,
      lists: {
        ...lists,
        enumerate: lists.enumerate.map((level, place) => (place === index ? { ...level, ...patch } : level)),
      },
    });
  }

  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Lists</div>
      {lists.enumerate.map((level, index) => (
        <EnumerateLevelRow
          key={`enumerate-${index}`}
          name={levelName(index)}
          label={level.label}
          font={level.font}
          onLabel={(label) => setEnumerate(index, { label })}
          onFont={(font) => setEnumerate(index, { font })}
        />
      ))}
    </div>
  );
}

function EnumerateLevelRow({
  name,
  label,
  font,
  onLabel,
  onFont,
}: {
  name: string;
  label: string;
  font: ListFont | null;
  onLabel: (label: string) => void;
  onFont: (font: ListFont | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = LIST_FONTS.find((row) => row.font === font)?.label ?? "As the text";
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so this control is native. A rule inside the spec would use a control the package exports. */}
      <input
        className={styles.text}
        type="text"
        aria-label={`Enumerate ${name} label`}
        value={draft ?? label}
        onChange={(event) => {
          const value = event.target.value.trim();
          if (value === "") {
            setDraft(event.target.value);
            return;
          }
          setDraft(null);
          if (value !== label) onLabel(value);
        }}
        onBlur={() => setDraft(null)}
      />
      <Dropdown
        size="medium"
        items={LIST_FONTS.map((row) => ({
          key: row.key,
          label: row.label,
          selected: row.font === font,
          onSelect: () => onFont(row.font),
        }))}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label={`Enumerate ${name} font`}>
            {shown}
          </Button>
        }
      />
      <div className={styles.line}>{[1, 2, 3].map((value) => spellLabel(draft?.trim() || label, value)).join(" ")}</div>
    </div>
  );
}

/** Statements, environments, marks, macros, and the labels of ordered lists. The workspace settings view places this on its sheet. */
const referenceInkLabels: Record<ReferenceInk, string> = {
  inherit: "Inherit",
  red: "Red",
  orange: "Orange",
  yellow: "Yellow",
  green: "Green",
  cyan: "Cyan",
  blue: "Blue",
  purple: "Purple",
};

function InkName({ ink }: { ink: ReferenceInk }) {
  return (
    <span className={styles.ink}>
      <span className={styles.swatch} data-reference-ink={ink} />
      {referenceInkLabels[ink]}
    </span>
  );
}

export function ReferenceSettings({
  notation,
  onNotation,
}: {
  notation: NotebookNotation;
  onNotation: (next: NotebookNotation) => void;
}) {
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>References</div>
      <div className={styles.field}>
        <span className={styles.fieldName}>Color</span>
        <Dropdown
          size="medium"
          items={referenceInks.map((ink) => ({
            key: ink,
            label: <InkName ink={ink} />,
            selected: ink === notation.reference,
            onSelect: () => onNotation({ ...notation, reference: ink }),
          }))}
          trigger={
            <Button type="button" variant="outlined" size="medium" aria-label="Reference color">
              <InkName ink={notation.reference} />
            </Button>
          }
        />
      </div>
    </div>
  );
}
