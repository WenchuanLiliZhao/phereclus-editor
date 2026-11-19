/**
 * A new statement id, drawn from the entity alphabet.
 */

import { ENTITY_ID_ALPHABET, ENTITY_ID_LENGTH } from "../../grammar/mentions.ts";

export function drawStatementId(): string {
  const bytes = new Uint8Array(ENTITY_ID_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let id = "";
  for (let index = 0; index < ENTITY_ID_LENGTH; index += 1) {
    id += ENTITY_ID_ALPHABET.charAt((bytes[index] ?? 0) % ENTITY_ID_ALPHABET.length);
  }
  return id;
}
