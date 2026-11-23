/**
 * The preview changes the drawing and leaves the stored document alone.
 */

import { describe, expect, test } from "vitest";
import { insertMath } from "./insert.ts";
import { showPreview } from "./preview.ts";

import { editorWith, latexOf } from "./testing.ts";

describe("formula preview", () => {
  test("a preview redraws and does not change the document or the undo stack", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    const pos = insertMath(editor, "inlineMath");
    expect(pos).not.toBeNull();
    const before = JSON.stringify(editor.getJSON());
    showPreview(editor.view, pos ?? 0, "x^2");
    expect(JSON.stringify(editor.getJSON())).toBe(before);
    expect(editor.view.dom.querySelector("mjx-container")).not.toBeNull();
    expect(document.getElementById("MJX-CHTML-styles")?.textContent ?? "").toContain("MJX-GB-I");
    expect(editor.view.dom.querySelector("[data-empty]")).toBeNull();
    editor.commands.undo();
    expect(latexOf(editor)).toEqual([]);
    editor.destroy();
  });
});
