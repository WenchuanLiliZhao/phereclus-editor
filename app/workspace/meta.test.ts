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
      brief: "",
      deck: "",
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
    });
    const next = touch({ ...created, brief: "A note", deck: "A line" }, later);
    expect(next.created).toBe(created.created);
    expect(next.updated).toBe(later.toISOString());
    expect(next.brief).toBe("A note");
    expect(next.deck).toBe("A line");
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

  test("trims a brief and a deck", () => {
    const next = applyPatch(newMeta(earlier), { brief: "  A note  ", deck: "  A line  " }, later);
    expect(next.brief).toBe("A note");
    expect(next.deck).toBe("A line");
    expect(next.title).toBe("");
    expect(next.aliases).toEqual([]);
    expect(next.updated).toBe(later.toISOString());
  });

  test("leaves a field that the patch does not name", () => {
    const current = {
      ...newMeta(earlier),
      title: "Home",
      aliases: ["a"],
      brief: "A note",
      deck: "A line",
    };
    const next = applyPatch(current, { title: "House" }, later);
    expect(next.title).toBe("House");
    expect(next.aliases).toEqual(["a"]);
    expect(next.brief).toBe("A note");
    expect(next.deck).toBe("A line");
  });

  test("reads the text it writes", () => {
    const meta = applyPatch(
      newMeta(earlier),
      { title: "Home", aliases: ["a"], brief: "A note", deck: "A line" },
      earlier,
    );
    expect(parseMeta(formatMeta(meta))).toEqual(meta);
  });

  test("reads a file that omits brief and deck", () => {
    const base = {
      title: "Home",
      aliases: ["a"],
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
    };
    expect(parseMeta(JSON.stringify(base))).toEqual({ ...base, brief: "", deck: "" });
    expect(parseMeta(JSON.stringify({ ...base, deck: "A line" }))).toEqual({
      ...base,
      brief: "",
      deck: "A line",
    });
    expect(parseMeta(JSON.stringify({ ...base, brief: "A note" }))).toEqual({
      ...base,
      brief: "A note",
      deck: "",
    });
  });

  test("stores a marked deck as a paragraph and a plain paragraph as text", () => {
    const marked = {
      type: "paragraph",
      content: [{ type: "text", text: "A line", marks: [{ type: "bold" }] }],
    };
    const next = applyPatch(newMeta(earlier), { deck: marked }, later);
    expect(next.deck).toEqual(marked);
    expect(parseMeta(formatMeta(next)).deck).toEqual(marked);
    const plain = applyPatch(
      next,
      { deck: { type: "paragraph", content: [{ type: "text", text: "  Plain  " }] } },
      later,
    );
    expect(plain.deck).toBe("Plain");
    const base = {
      title: "Home",
      aliases: ["a"],
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
    };
    expect(() => parseMeta(JSON.stringify({ ...base, deck: { type: "doc" } }))).toThrow("Invalid metadata.");
    expect(() => parseMeta(JSON.stringify({ ...base, deck: null }))).toThrow("Invalid metadata.");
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
    const stored = {
      title: "Home",
      aliases: ["a"],
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
    };
    expect(() => parseMeta(JSON.stringify({ ...stored, brief: 1 }))).toThrow("Invalid metadata.");
    expect(() => parseMeta(JSON.stringify({ ...stored, deck: null }))).toThrow("Invalid metadata.");
  });
});
