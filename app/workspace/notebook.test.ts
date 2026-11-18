import { describe, expect, test } from "vitest";
import { defaultNumbering, type BookStyle } from "../../src/numbering/index.ts";
import { applyNotebookPatch, formatNotebook, newNotebook, parseNotebook } from "./notebook.ts";

const earlier = new Date("2026-11-13T01:00:00.000Z");
const later = new Date("2026-11-13T02:00:00.000Z");

const fieldNotes = `{
  "title": "Field notes",
  "created": "2026-11-13T01:00:00.000Z",
  "updated": "2026-11-13T01:00:00.000Z",
  "style": "mathematics",
  "numbering": {
    "enabled": false,
    "mainFrom": null,
    "appendixFrom": null,
    "backFrom": null,
    "join": ".",
    "main": [
      {
        "format": "arabic",
        "shownBelow": true,
        "restarts": false
      },
      {
        "format": "arabic",
        "shownBelow": true,
        "restarts": true
      }
    ],
    "appendix": [
      {
        "format": "Alph",
        "shownBelow": true,
        "restarts": false
      },
      {
        "format": "arabic",
        "shownBelow": true,
        "restarts": true
      }
    ],
    "unnumbered": []
  }
}
`;

describe("notebook metadata", () => {
  test("starts empty at the creation instant", () => {
    expect(newNotebook(earlier)).toEqual({
      title: "",
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
      style: "mathematics",
      numbering: defaultNumbering(),
    });
  });

  test("trims a title and leaves a title the patch does not name", () => {
    const created = newNotebook(earlier);
    const trimmed = applyNotebookPatch(created, { title: "  Field notes  " }, later);
    expect(trimmed).toEqual({
      title: "Field notes",
      created: earlier.toISOString(),
      updated: later.toISOString(),
      style: "mathematics",
      numbering: created.numbering,
    });
    expect(created.title).toBe("");
    expect(created.updated).toBe(earlier.toISOString());
    expect(applyNotebookPatch(trimmed, { title: "   " }, later).title).toBe("");

    const kept = applyNotebookPatch(trimmed, {}, later);
    expect(kept.title).toBe("Field notes");
    expect(kept.created).toBe(earlier.toISOString());
    expect(kept.updated).toBe(later.toISOString());
    expect(kept.style).toBe("mathematics");
    expect(kept.numbering).toEqual(trimmed.numbering);
  });

  test("stores a style and a numbering, and rejects an invalid numbering", () => {
    const created = newNotebook(earlier);
    const numbering = { ...defaultNumbering(), enabled: true, unnumbered: ["page"] };
    const patched = applyNotebookPatch(created, { style: "mathematics", numbering }, later);
    expect(patched.style).toBe("mathematics");
    expect(patched.numbering).toEqual(numbering);
    expect(patched.numbering.main).not.toBe(numbering.main);
    expect(patched.numbering.appendix).not.toBe(numbering.appendix);
    expect(patched.numbering.unnumbered).not.toBe(numbering.unnumbered);
    expect(patched.numbering.main[0]).not.toBe(numbering.main[0]);
    numbering.unnumbered.push("other");
    expect(patched.numbering.unnumbered).toEqual(["page"]);
    expect(applyNotebookPatch(patched, { style: "lecture" as BookStyle }, later).style).toBe("mathematics");
    expect(created.numbering.enabled).toBe(false);
    expect(() =>
      applyNotebookPatch(created, { numbering: { enabled: true } as typeof numbering }, later),
    ).toThrow("Invalid numbering.");
  });

  test("writes title, created, updated, style, and numbering, and reads them back", () => {
    const meta = {
      title: "Field notes",
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
      style: "mathematics" as const,
      numbering: defaultNumbering(),
    };
    expect(formatNotebook(meta)).toBe(fieldNotes);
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
    ).toEqual({
      title: "  Field notes  ",
      created: "yesterday",
      updated: "today",
      style: "mathematics",
      numbering: defaultNumbering(),
    });
  });

  test("reads an old notebook as mathematics with the default numbering", () => {
    const old =
      '{\n  "title": "Field notes",\n  "created": "2026-11-13T01:00:00.000Z",\n  "updated": "2026-11-13T01:00:00.000Z"\n}\n';
    const meta = parseNotebook(old);
    expect(meta).toEqual({
      title: "Field notes",
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
      style: "mathematics",
      numbering: defaultNumbering(),
    });
    const saved = formatNotebook(meta);
    expect(saved.length).toBeGreaterThan(old.length);
    expect(parseNotebook(saved)).toEqual(meta);
    expect(
      parseNotebook(
        JSON.stringify({
          title: "Field notes",
          created: "yesterday",
          updated: "today",
          style: "physics",
          numbering: { enabled: "no" },
        }),
      ),
    ).toEqual({
      title: "Field notes",
      created: "yesterday",
      updated: "today",
      style: "mathematics",
      numbering: defaultNumbering(),
    });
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
