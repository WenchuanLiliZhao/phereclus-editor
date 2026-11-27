/**
 * The environments and the marks of the folder.
 * Proof and Paragraph are preset. A form the folder adds stands with them, and the marks follow.
 */

import { useState } from "react";
import { Button } from "../../src/components/button";
import { Dropdown } from "../../src/components/dropdown";
import { builtinForms, defaultProofFace, presetMarks, type FormFace, type NotebookForm, type NotebookNotation } from "../../src/notation/notation.ts";
import { BodyMenu, carry } from "./settings-form.tsx";
import styles from "./notebook-settings.module.scss";

const TITLE_STYLES: { key: string; label: string; italic: boolean }[] = [
  { key: "italic", label: "Italic", italic: true },
  { key: "roman", label: "Roman", italic: false },
];

const TITLE_WEIGHTS: { key: string; label: string; bold: boolean }[] = [
  { key: "bold", label: "Bold", bold: true },
  { key: "regular", label: "Regular", bold: false },
];

function FaceMenus({ name, face, onFace }: { name: string; face: FormFace; onFace: (face: FormFace) => void }) {
  const style = TITLE_STYLES.find((row) => row.italic === face.titleItalic)?.label ?? "Italic";
  const weight = TITLE_WEIGHTS.find((row) => row.bold === face.titleBold)?.label ?? "Regular";
  return (
    <>
      <Dropdown
        size="medium"
        items={TITLE_STYLES.map((row) => ({
          key: row.key,
          label: row.label,
          selected: row.italic === face.titleItalic,
          onSelect: () => onFace({ ...face, titleItalic: row.italic }),
        }))}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label={`${name} title style`}>
            {style}
          </Button>
        }
      />
      <Dropdown
        size="medium"
        items={TITLE_WEIGHTS.map((row) => ({
          key: row.key,
          label: row.label,
          selected: row.bold === face.titleBold,
          onSelect: () => onFace({ ...face, titleBold: row.bold }),
        }))}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label={`${name} title weight`}>
            {weight}
          </Button>
        }
      />
      <BodyMenu name={name} body={face.body} onBody={(body) => onFace({ ...face, body })} />
    </>
  );
}

function freshFormId(forms: readonly NotebookForm[]): string {
  const used = new Set(forms.map((item) => item.id));
  if (!used.has("environment")) return "environment";
  let index = 2;
  while (used.has(`environment${index}`)) index += 1;
  return `environment${index}`;
}

function freshFormLabel(id: string): string {
  if (id === "environment") return "Environment";
  return `Environment ${id.slice("environment".length)}`;
}

function CustomFormRow({
  item,
  onChange,
  onRemove,
}: {
  item: NotebookForm;
  onChange: (next: NotebookForm) => void;
  onRemove: () => void;
}) {
  const [labelDraft, setLabelDraft] = useState<string | null>(null);
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so these controls are native. A rule inside the spec would use a control the package exports. */}
      <input
        className={styles.text}
        type="text"
        aria-label="Environment"
        value={labelDraft ?? item.label}
        onChange={(event) => {
          const value = event.target.value.trim();
          if (value === "") {
            setLabelDraft(event.target.value);
            return;
          }
          setLabelDraft(null);
          if (value !== item.label) onChange({ ...item, label: value });
        }}
        onBlur={() => setLabelDraft(null)}
      />
      <textarea
        className={styles.account}
        aria-label="Environment account"
        placeholder="What this environment is"
        rows={2}
        value={item.description}
        onChange={(event) => onChange({ ...item, description: event.target.value })}
      />
      <FaceMenus name={item.label} face={item} onFace={(face) => onChange({ ...item, ...face })} />
      <Button type="button" variant="outlined" size="medium" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

export function EnvironmentSettings({
  notation,
  onNotation,
}: {
  notation: NotebookNotation;
  onNotation: (next: NotebookNotation) => void;
}) {
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Environments</div>
      <p className={styles.line}>
        An environment is unnumbered. Its title may be italic, bold, or both, and its body may be italic or the voice of
        the sheet. A period follows the head unless the head already ends with punctuation. The text continues on that
        line. Proof and Paragraph are preset. A head typed in the text replaces the name.
      </p>
      {builtinForms.map((item) => (
        <div key={item.id} className={styles.entry}>
          <span className={styles.fieldName}>{item.label}</span>
          <p className={styles.accountCopy}>{item.description}</p>
          <FaceMenus
            name={item.label}
            face={item.id === "paragraph" ? notation.faces.paragraph : notation.faces.proof}
            onFace={(face) => {
              if (item.id !== "proof" && item.id !== "paragraph") return;
              onNotation({ ...notation, faces: { ...notation.faces, [item.id]: face } });
            }}
          />
        </div>
      ))}
      {notation.forms.map((item, index) => (
        <CustomFormRow
          key={item.id}
          item={item}
          onChange={(next) =>
            onNotation(carry(notation, { forms: notation.forms.map((form, place) => (place === index ? next : form)) }))
          }
          onRemove={() => onNotation(carry(notation, { forms: notation.forms.filter((form) => form.id !== item.id) }))}
        />
      ))}
      <Button
        type="button"
        variant="outlined"
        size="medium"
        onClick={() => {
          const id = freshFormId(notation.forms);
          onNotation(
            carry(notation, {
              forms: [...notation.forms, { id, label: freshFormLabel(id), description: "", ...defaultProofFace() }],
            }),
          );
        }}
      >
        New environment
      </Button>
    </div>
  );
}

export function MarkSettings() {
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Marks</div>
      <p className={styles.line}>
        qedstep and qed are preset. They stand in the text, not in a formula. Each stands at the right of its line, a
        quad after the words before it. When the quad and the mark do not fit, the mark stands alone on the next line,
        still at the right.
      </p>
      {presetMarks.map((item) => (
        <div key={item.name} className={styles.entry}>
          <span className={`${styles.fieldName} ${styles.code}`}>{item.name}</span>
          <p className={`${styles.line} ${styles.code}`}>{item.renders}</p>
          <p className={styles.accountCopy}>{item.description}</p>
        </div>
      ))}
    </div>
  );
}
