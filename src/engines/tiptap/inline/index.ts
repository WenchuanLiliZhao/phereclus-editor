/**
 * A place that holds only inline content.
 * The table names each such place and what may be inserted there.
 * A place that is not in the table takes blocks.
 */

import type { ResolvedPos } from "@tiptap/pm/model";

export type InlineField = {
  name: string;
  reference: boolean;
  mention: boolean;
};

const fields: Record<string, InlineField> = {
  statementName: { name: "statementName", reference: false, mention: false },
  environmentHead: { name: "environmentHead", reference: false, mention: false },
  figcaption: { name: "figcaption", reference: true, mention: true },
};

/** The deck is its own editor. Its paragraph is not one of the names above. */
export const deckField: InlineField = { name: "deck", reference: true, mention: true };

/** The inline field at the caret, or null when that place takes blocks. */
export function inlineFieldAt($pos: ResolvedPos): InlineField | null {
  return fields[$pos.parent.type.name] ?? null;
}
