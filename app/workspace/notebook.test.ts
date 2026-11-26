import { describe, expect, test } from "vitest";
import { defaultNumbering, defaultStatementNumbering, statementKinds, type BookStyle } from "../../src/numbering/index.ts";
import { defaultNotation } from "../../src/notation/notation.ts";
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
    "scheme": "book",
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
  },
  "statements": {
    "theorem": {
      "relation": "page"
    },
    "definition": {
      "relation": "share",
      "with": "theorem"
    },
    "axiom": {
      "relation": "book"
    },
    "notation": {
      "relation": "share",
      "with": "theorem"
    },
    "proposition": {
      "relation": "share",
      "with": "theorem"
    },
    "corollary": {
      "relation": "share",
      "with": "theorem"
    },
    "lemma": {
      "relation": "share",
      "with": "theorem"
    },
    "problem": {
      "relation": "share",
      "with": "theorem"
    },
    "example": {
      "relation": "sub"
    },
    "note": {
      "relation": "sub"
    },
    "remark": {
      "relation": "sub"
    },
    "postulation": {
      "relation": "share",
      "with": "theorem"
    },
    "solution": {
      "relation": "book"
    }
  },
  "notation": {
    "words": {
      "theorem": "Theorem",
      "definition": "Definition",
      "axiom": "Axiom",
      "notation": "Notation",
      "proposition": "Proposition",
      "corollary": "Corollary",
      "lemma": "Lemma",
      "problem": "Problem",
      "example": "Example",
      "note": "Note",
      "remark": "Remark",
      "postulation": "Postulation",
      "solution": "Solution"
    },
    "voices": {
      "theorem": "normal",
      "definition": "normal",
      "axiom": "normal",
      "notation": "normal",
      "proposition": "normal",
      "corollary": "normal",
      "lemma": "normal",
      "problem": "normal",
      "example": "normal",
      "note": "normal",
      "remark": "normal",
      "postulation": "normal",
      "solution": "normal"
    },
    "faces": {
      "proof": {
        "titleItalic": true,
        "titleBold": false,
        "body": "normal"
      },
      "paragraph": {
        "titleItalic": false,
        "titleBold": true,
        "body": "normal"
      }
    },
    "environments": [],
    "forms": [],
    "macros": [],
    "lists": {
      "enumerate": [
        {
          "label": "1."
        },
        {
          "label": "(a)"
        },
        {
          "label": "i."
        },
        {
          "label": "A."
        }
      ]
    }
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
      statements: defaultStatementNumbering(),
      notation: defaultNotation(),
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
      statements: created.statements,
      notation: created.notation,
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
    expect(kept.statements).toEqual(trimmed.statements);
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
      statements: defaultStatementNumbering(),
      notation: defaultNotation(),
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
      statements: defaultStatementNumbering(),
      notation: defaultNotation(),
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
      statements: defaultStatementNumbering(),
      notation: defaultNotation(),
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
      statements: defaultStatementNumbering(),
      notation: defaultNotation(),
    });
  });

  test("keeps page numbering when statements are missing or bad", () => {
    const numbering = { ...defaultNumbering(), enabled: true, join: "-" };
    const base = {
      title: "Field notes",
      created: earlier.toISOString(),
      updated: earlier.toISOString(),
      numbering,
    };
    const missing = parseNotebook(JSON.stringify(base));
    expect(missing.numbering.enabled).toBe(true);
    expect(missing.numbering.join).toBe("-");
    expect(missing.statements).toEqual(defaultStatementNumbering());
    const bad = parseNotebook(
      JSON.stringify({
        ...base,
        statements: { within: -1 },
      }),
    );
    expect(bad.numbering).toEqual(missing.numbering);
    expect(bad.statements).toEqual(defaultStatementNumbering());
  });

  test("rejects a bad statements patch and leaves the numbering", () => {
    const created = newNotebook(earlier);
    const numbering = created.numbering;
    expect(() =>
      applyNotebookPatch(created, { statements: { within: null } as never }, later),
    ).toThrow("Invalid statements.");
    expect(created.numbering).toEqual(numbering);
    expect(created.numbering.enabled).toBe(false);
    expect(() =>
      applyNotebookPatch(
        created,
        { numbering: { enabled: true } as never, statements: { within: "no" } as never },
        later,
      ),
    ).toThrow("Invalid numbering.");
    expect(created.numbering).toEqual(numbering);
  });

  test("writes page, sub, share, and book counters in that key order", () => {
    const created = newNotebook(earlier);
    const text = formatNotebook({
      ...created,
      statements: {
        ...defaultStatementNumbering(),
        theorem: { relation: "page" },
        definition: { relation: "sub" },
        lemma: { relation: "share", with: "theorem" },
        axiom: { relation: "book" },
      },
    });
    const stored = JSON.parse(text) as {
      statements: { theorem: object; definition: object; lemma: object; axiom: object };
    };
    expect(Object.keys(stored.statements)).toEqual([...statementKinds]);
    expect(Object.keys(stored.statements.theorem)).toEqual(["relation"]);
    expect(Object.keys(stored.statements.definition)).toEqual(["relation"]);
    expect(Object.keys(stored.statements.lemma)).toEqual(["relation", "with"]);
    expect(Object.keys(stored.statements.axiom)).toEqual(["relation"]);
  });

  test("reads an own counter of an older file by the within it stored", () => {
    const created = newNotebook(earlier);
    const old = JSON.parse(formatNotebook(created)) as Record<string, unknown>;
    const meta = parseNotebook(
      JSON.stringify({
        ...old,
        statements: {
          within: null,
          theorem: { relation: "own" },
          definition: { relation: "own" },
          lemma: { relation: "share", with: "theorem" },
        },
        notation: {
          environments: [{ id: "aside", label: "Aside", description: "", counter: { relation: "own" } }],
          macros: [],
        },
      }),
    );
    expect(meta.statements.theorem).toEqual({ relation: "book" });
    expect(meta.statements.definition).toEqual({ relation: "book" });
    expect(meta.statements.axiom).toEqual({ relation: "book" });
    expect(meta.notation.environments[0]?.counter).toEqual({ relation: "book" });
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
