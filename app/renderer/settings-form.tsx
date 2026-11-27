/**
 * Fields the folder settings pages share.
 * A patch keeps every key of the notation that the patch does not name.
 * The body menu is the voice of a statement and of an environment.
 */

import { Button } from "../../src/components/button";
import { Dropdown } from "../../src/components/dropdown";
import type { BodyVoice, NotebookNotation } from "../../src/notation/notation.ts";

/** A notation patch that keeps the lists the patch does not name. */
export function carry(
  notation: NotebookNotation,
  patch: Partial<Pick<NotebookNotation, "environments" | "forms" | "macros">>,
): NotebookNotation {
  return {
    words: notation.words,
    voices: notation.voices,
    faces: notation.faces,
    environments: patch.environments ?? notation.environments,
    forms: patch.forms ?? notation.forms,
    macros: patch.macros ?? notation.macros,
    lists: notation.lists,
    reference: notation.reference,
  };
}

const BODY_VOICES: { key: string; label: string; body: BodyVoice }[] = [
  { key: "normal", label: "Normal", body: "normal" },
  { key: "italic", label: "Italic", body: "italic" },
];

export function BodyMenu({ name, body, onBody }: { name: string; body: BodyVoice; onBody: (body: BodyVoice) => void }) {
  const shown = BODY_VOICES.find((row) => row.body === body)?.label ?? "Normal";
  return (
    <Dropdown
      size="medium"
      items={BODY_VOICES.map((row) => ({
        key: row.key,
        label: row.label,
        selected: row.body === body,
        onSelect: () => onBody(row.body),
      }))}
      trigger={
        <Button type="button" variant="outlined" size="medium" aria-label={`${name} body`}>
          {shown}
        </Button>
      }
    />
  );
}
