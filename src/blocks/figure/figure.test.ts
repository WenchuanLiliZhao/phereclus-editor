import { describe, expect, test } from "vitest";
import sample from "../../../fixtures/md/figure-canvas.md?raw";
import { tiptapAdapter } from "../../engines/tiptap/adapter.ts";
import { figureNames } from "./sources.ts";

describe("figure block", () => {
  test("finds the figure code beside the fixtures", () => {
    expect(figureNames()).toContain("temperature-field");
  });

  test("the directive is one block and its bytes survive a round trip", async () => {
    const loaded = await tiptapAdapter.load(sample);
    const names = loaded.editor.state.doc.content.content.map((node) => node.type.name);
    expect(names).toContain("figure");
    const figure = loaded.editor.state.doc.content.content.find((node) => node.type.name === "figure");
    expect(figure?.attrs.attrs).toEqual({ src: "temperature-field" });
    expect(tiptapAdapter.serialize(loaded)).toBe(sample);
    tiptapAdapter.release?.(loaded);
  });
});
