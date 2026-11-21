/**
 * The circle parameters, and the figures page of the styles notebook.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { checkDoc } from "../../document/check.ts";
import type { DocNode } from "../../document/node.ts";
import { tiptapExtensions } from "../../engines/tiptap/extensions.ts";
import { storedJSON } from "../../engines/tiptap/stored.ts";
import { circleTurns } from "./draw.ts";
import { publishFigureSources } from "./sources.ts";

const page = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../test-workspace/styleN0tebook0ddddddd/figuresPage00000ggggg/body.json",
);

describe("figure", () => {
  test("a circle of another version is refused, and a missing record is the eighth of a turn", () => {
    expect(circleTurns(undefined)).toBe(0.125);
    expect(circleTurns({ version: 1, turns: 0.25 })).toBe(0.25);
    expect(circleTurns({ version: 2, turns: 0.25 })).toBeNull();
    expect(circleTurns({ turns: Number.NaN })).toBeNull();
  });

  test("the figures page matches the editor schema and is stored as written", () => {
    const doc = JSON.parse(readFileSync(page, "utf8")).doc as DocNode;
    expect(checkDoc(doc)).toBeNull();
    const element = document.createElement("div");
    document.body.append(element);
    const editor = new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content: doc as JSONContent });
    expect(storedJSON(editor)).toEqual(doc);
    const url = "data:image/svg+xml;base64,PHN2Zy8+";
    publishFigureSources(editor, {
      settled: true,
      urls: new Map([["rightAngle000aaaaaaaa", url]]),
      programs: new Map([["particlePath00bbbbbbb", { script: "void 0;", css: ".figure{color:red}" }]]),
      sheet: ":root{--color-bg-primary:white}",
    });
    const image = editor.view.dom.querySelector("[data-figure-image]");
    expect(image).toBeInstanceOf(HTMLImageElement);
    expect(image instanceof HTMLImageElement && image.getAttribute("src")).toBe(url);
    expect(image instanceof HTMLImageElement && image.hidden).toBe(false);
    const frame = editor.view.dom.querySelector("[data-figure][data-span='bleed'] [data-figure-frame]");
    expect(frame).toBeInstanceOf(HTMLIFrameElement);
    expect(frame instanceof HTMLIFrameElement && frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame instanceof HTMLIFrameElement && frame.getAttribute("srcdoc")).toContain("void 0;");
    expect(frame instanceof HTMLIFrameElement && (frame.getAttribute("srcdoc") ?? "")).not.toContain("allow-same-origin");
    editor.destroy();
    element.remove();
  });
});
