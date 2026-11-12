import { describe, expect, test } from "vitest";
import { UNTITLED_TITLE } from "../contract.ts";
import { pageTitle } from "./title.ts";

describe("pageTitle", () => {
  test("strips one leading run of hashes and the spaces or tabs after it", () => {
    expect(pageTitle("# Home\n\nA short note.\n")).toBe("Home");
    expect(pageTitle("##\tNested\n")).toBe("Nested");
    expect(pageTitle("#   Spaced\n")).toBe("Spaced");
    expect(pageTitle("## # Kept\n")).toBe("# Kept");
  });

  test("uses the first line that is not blank", () => {
    expect(pageTitle("\n\n  # Later\n")).toBe("Later");
  });

  test("returns a trimmed line that does not start with a hash", () => {
    expect(pageTitle("  Plain # title  \n")).toBe("Plain # title");
  });

  test("returns Untitled when no title remains", () => {
    expect(pageTitle("")).toBe(UNTITLED_TITLE);
    expect(pageTitle("\n  \n")).toBe(UNTITLED_TITLE);
    expect(pageTitle("#\n")).toBe(UNTITLED_TITLE);
    expect(pageTitle("##   \nbody\n")).toBe(UNTITLED_TITLE);
  });
});
