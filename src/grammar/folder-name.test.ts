/**
 * The directory name of a new workspace.
 */

import { describe, expect, test } from "vitest";
import { workspaceFolderName } from "./folder-name.ts";

describe("workspaceFolderName", () => {
  test("lowercases and joins words with hyphens", () => {
    expect(workspaceFolderName("My Workspace")).toBe("my-workspace");
    expect(workspaceFolderName("  Hello World  ")).toBe("hello-world");
  });

  test("replaces characters a path cannot hold", () => {
    expect(workspaceFolderName("Foo/Bar\\Baz")).toBe("foo-bar-baz");
    expect(workspaceFolderName("a@b#c")).toBe("a-b-c");
    expect(workspaceFolderName("Notes: 2026?")).toBe("notes-2026");
  });

  test("drops accents and leading dots", () => {
    expect(workspaceFolderName("Café")).toBe("cafe");
    expect(workspaceFolderName(".hidden")).toBe("hidden");
  });

  test("falls back when nothing usable is left", () => {
    expect(workspaceFolderName("项目")).toBe("workspace");
    expect(workspaceFolderName("")).toBe("workspace");
    expect(workspaceFolderName("   ")).toBe("workspace");
    expect(workspaceFolderName("...")).toBe("workspace");
    expect(workspaceFolderName("CON")).toBe("workspace");
  });

  test("keeps at most one hundred characters", () => {
    const name = workspaceFolderName(`${"a".repeat(99)}-bbbb`);
    expect(name).toBe("a".repeat(99));
  });
});
