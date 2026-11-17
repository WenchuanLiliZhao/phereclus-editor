import { describe, expect, test } from "vitest";
import { applyNotebookPatch, formatNotebook, newNotebook, parseNotebook } from "./notebook.ts";

const earlier = new Date("2026-11-13T01:00:00.000Z");
const later = new Date("2026-11-13T02:00:00.000Z");

describe("notebook metadata", () => {
  test("starts empty at the creation instant", () => {
    expect(newNotebook(earlier)).toEqual({
      title: "",
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
    });
  });

  test("trims a title and leaves a title the patch does not name", () => {
    const created = newNotebook(earlier);
    const trimmed = applyNotebookPatch(created, { title: "  Field notes  " }, later);
    expect(trimmed).toEqual({
      title: "Field notes",
      created: earlier.toISOString(),
      updated: later.toISOString(),
    });
    expect(created.title).toBe("");
    expect(created.updated).toBe(earlier.toISOString());
    expect(applyNotebookPatch(trimmed, { title: "   " }, later).title).toBe("");

    const kept = applyNotebookPatch(trimmed, {}, later);
    expect(kept.title).toBe("Field notes");
    expect(kept.created).toBe(earlier.toISOString());
    expect(kept.updated).toBe(later.toISOString());
  });

  test("writes title, created, and updated, and reads them back", () => {
    const meta = {
      title: "Field notes",
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
    };
    expect(formatNotebook(meta)).toBe(
      '{\n  "title": "Field notes",\n  "created": "2026-11-13T01:00:00.000Z",\n  "updated": "2026-11-13T01:00:00.000Z"\n}\n',
    );
    expect(parseNotebook(formatNotebook(meta))).toEqual(meta);
    expect(
      parseNotebook(
        JSON.stringify({
          title: "  Field notes  ",
          created: "yesterday",
          updated: "today",
          brief: "ignored",
        }),
      ),
    ).toEqual({ title: "  Field notes  ", created: "yesterday", updated: "today" });
  });

  test("rejects a text that is not a notebook", () => {
    expect(() => parseNotebook("{")).toThrow("Invalid notebook.");
    expect(() => parseNotebook("null")).toThrow("Invalid notebook.");
    expect(() => parseNotebook("[]")).toThrow("Invalid notebook.");
    expect(() => parseNotebook(JSON.stringify({ title: "Field notes" }))).toThrow("Invalid notebook.");
    expect(() =>
      parseNotebook(
        JSON.stringify({
          title: "Field notes",
          created: earlier.toISOString(),
        }),
      ),
    ).toThrow("Invalid notebook.");
    expect(() =>
      parseNotebook(
        JSON.stringify({
          title: 1,
          created: earlier.toISOString(),
          updated: earlier.toISOString(),
        }),
      ),
    ).toThrow("Invalid notebook.");
    expect(() =>
      parseNotebook(
        JSON.stringify({
          title: "Field notes",
          created: 1,
          updated: earlier.toISOString(),
        }),
      ),
    ).toThrow("Invalid notebook.");
  });
});
