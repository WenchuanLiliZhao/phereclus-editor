/**
 * Draw an entity id that `taken` does not already hold.
 * A draw is kept only when it matches the id grammar and is absent from
 * `taken`. After 32 rejected draws, no id is available.
 */

import { randomInt } from "node:crypto";
import {
  ENTITY_ID_ALPHABET,
  ENTITY_ID_LENGTH,
  ENTITY_ID_PATTERN,
} from "../../src/grammar/mentions.ts";

function drawEntityId(): string {
  let id = "";
  for (let index = 0; index < ENTITY_ID_LENGTH; index += 1) {
    id += ENTITY_ID_ALPHABET.charAt(randomInt(ENTITY_ID_ALPHABET.length));
  }
  return id;
}

export function allocateEntityId(
  taken: ReadonlySet<string>,
  draw: () => string = drawEntityId,
): string {
  let remaining = 32;
  while (remaining > 0) {
    remaining -= 1;
    const id = draw();
    if (ENTITY_ID_PATTERN.test(id) && !taken.has(id)) {
      return id;
    }
  }
  throw new Error("No unique id is available.");
}
