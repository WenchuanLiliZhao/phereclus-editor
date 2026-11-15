import { describe, expect, test } from "vitest";
import { ENTITY_ID_LENGTH, ENTITY_ID_PATTERN } from "../../src/grammar/mentions.ts";
import { allocateEntityId } from "./identity.ts";

function repeatId(character: string): string {
  return character.repeat(ENTITY_ID_LENGTH);
}

describe("allocateEntityId", () => {
  test("skips a taken id and keeps the next free draw", () => {
    const takenId = repeatId("a");
    const freeId = repeatId("b");
    const draws = [takenId, freeId];
    let index = 0;
    const id = allocateEntityId(new Set([takenId]), () => {
      const next = draws[index];
      index += 1;
      if (next === undefined) {
        throw new Error("draw was called too often");
      }
      return next;
    });
    expect(id).toBe(freeId);
    expect(index).toBe(2);
  });

  test("skips a draw that is not an entity id", () => {
    const freeId = repeatId("c");
    const draws = ["not-an-entity-id", freeId];
    let index = 0;
    const id = allocateEntityId(new Set<string>(), () => {
      const next = draws[index];
      index += 1;
      if (next === undefined) {
        throw new Error("draw was called too often");
      }
      return next;
    });
    expect(id).toBe(freeId);
  });

  test("throws when no draw is free", () => {
    const takenId = repeatId("a");
    let calls = 0;
    expect(() => {
      allocateEntityId(new Set([takenId]), () => {
        calls += 1;
        return takenId;
      });
    }).toThrow("No unique id is available.");
    expect(calls).toBe(32);
  });

  test("draws an id that is not already taken", () => {
    const takenId = repeatId("a");
    const id = allocateEntityId(new Set([takenId]));
    expect(id).toHaveLength(ENTITY_ID_LENGTH);
    expect(ENTITY_ID_PATTERN.test(id)).toBe(true);
    expect(id).not.toBe(takenId);
  });
});
