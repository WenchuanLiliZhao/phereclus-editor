import { describe, expect, test } from "vitest";
import { applyPatch, formatMeta, newMeta, parseMeta, touch } from "./meta.ts";

const earlier = new Date("2026-11-13T01:00:00.000Z");
const later = new Date("2026-11-13T02:00:00.000Z");

describe("metadata", () => {
  test("starts empty and keeps the creation instant when touched", () => {
    const created = newMeta(earlier);
    expect(created).toEqual({
      title: "",
      aliases: [],
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
    });
    const next = touch(created, later);
    expect(next.created).toBe(created.created);
    expect(next.updated).toBe(later.toISOString());
    expect(created.updated).toBe(earlier.toISOString());
  });

  test("trims a title and keeps the first of each alias", () => {
    const next = applyPatch(
      newMeta(earlier),
      { title: "  Home  ", aliases: [" a ", "", "a", " b ", "a"] },
      later,
    );
    expect(next.title).toBe("Home");
    expect(next.aliases).toEqual(["a", "b"]);
    expect(next.created).toBe(earlier.toISOString());
    expect(next.updated).toBe(later.toISOString());
  });

  test("leaves a field that the patch does not name", () => {
    const next = applyPatch({ ...newMeta(earlier), title: "Home", aliases: ["a"] }, {}, later);
    expect(next.title).toBe("Home");
    expect(next.aliases).toEqual(["a"]);
  });

  test("reads the text it writes", () => {
    const meta = applyPatch(newMeta(earlier), { title: "Home", aliases: ["a"] }, earlier);
    expect(parseMeta(formatMeta(meta))).toEqual(meta);
  });

  test("rejects metadata that is not the record", () => {
    expect(() => parseMeta("{")).toThrow("Invalid metadata.");
    expect(() => parseMeta("[]")).toThrow("Invalid metadata.");
    expect(() => parseMeta(JSON.stringify({ title: "Home" }))).toThrow("Invalid metadata.");
    expect(() =>
      parseMeta(
        JSON.stringify({
          title: "Home",
          aliases: ["a", 1],
          created: earlier.toISOString(),
          updated: earlier.toISOString(),
        }),
      ),
    ).toThrow("Invalid metadata.");
    expect(() =>
      parseMeta(
        JSON.stringify({
          title: "Home",
          aliases: [],
          created: "2026-11-13",
          updated: earlier.toISOString(),
        }),
      ),
    ).toThrow("Invalid metadata.");
  });
});
