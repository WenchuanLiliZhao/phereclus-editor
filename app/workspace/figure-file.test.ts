/**
 * Reading one image from the page that holds it.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { readFigureFile } from "./figure-file.ts";

const notebook = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/workspace/styleN0tebook0ddddddd");

describe("figure file", () => {
  test("the right angle on the figures page is an image", async () => {
    const url = await readFigureFile(notebook, "figuresPage00000ggggg", "rightAngle000aaaaaaaa");
    expect(url.startsWith("data:image/svg+xml;base64,")).toBe(true);
  });

  test("a name that is not a figure is refused", async () => {
    await expect(readFigureFile(notebook, "figuresPage00000ggggg", "../secrets")).rejects.toThrow("Missing figure.");
  });
});