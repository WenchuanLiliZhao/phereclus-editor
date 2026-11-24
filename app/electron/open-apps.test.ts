import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  currentOpenApp,
  knownOpenApp,
  fileManagerIcon,
  macosAppLocation,
  macosAppPaths,
  visibleOpenApps,
  windowsInstallerPaths,
} from "./open-apps.ts";

describe("open applications", () => {
  test("the macOS paths are the three bundle directories, and Terminal also looks in Utilities", () => {
    expect(macosAppPaths("Terminal", "/Users/me")).toEqual([
      "/Applications/Terminal.app",
      "/System/Applications/Terminal.app",
      "/Users/me/Applications/Terminal.app",
      "/System/Applications/Utilities/Terminal.app",
    ]);
    expect(macosAppPaths("Cursor", undefined)).toEqual([
      "/Applications/Cursor.app",
      "/System/Applications/Cursor.app",
    ]);
  });

  test("a bundle in one of those directories is installed, and otherwise the command on PATH is used", async () => {
    const exists = new Set(["/Applications/Cursor.app"]);
    const probe = {
      home: "/Users/me",
      exists: async (path: string) => exists.has(path),
      which: async (name: string) => (name === "Ghostty" ? "/opt/homebrew/bin/Ghostty" : null),
    };
    expect(await macosAppLocation("Cursor", probe)).toBe("/Applications/Cursor.app");
    expect(await macosAppLocation("Ghostty", probe)).toBe("/opt/homebrew/bin/Ghostty");
    expect(await macosAppLocation("Terminal", probe)).toBeNull();
    expect(
      await macosAppLocation("Terminal", {
        ...probe,
        exists: async (path) => path === "/System/Applications/Utilities/Terminal.app",
      }),
    ).toBe("/System/Applications/Utilities/Terminal.app");
    expect(await macosAppLocation("Visual Studio Code", { ...probe, which: async () => null })).toBeNull();
    expect(fileManagerIcon("darwin")).toBe("/System/Library/CoreServices/Finder.app");
  });

  test("the menu keeps the table order and drops a name that is not installed", () => {
    const menu = visibleOpenApps("darwin", new Set(["Cursor", "Ghostty", "Warp"]));
    expect(menu.map((app) => app.label)).toEqual(["Finder", "Cursor", "Ghostty", "Warp"]);
    expect(menu.map((app) => app.id)).toEqual(["finder", "cursor", "ghostty", "warp"]);
  });

  test("the file manager stays when nothing else is installed", () => {
    expect(visibleOpenApps("darwin", new Set()).map((app) => app.id)).toEqual(["finder"]);
    expect(visibleOpenApps("win32", new Set())[0]?.label).toBe("File Explorer");
  });

  test("Linux lists the whole table", () => {
    expect(visibleOpenApps("linux", new Set()).map((app) => app.label)).toEqual([
      "File Manager",
      "VS Code",
      "Cursor",
      "Zed",
      "Sublime Text",
    ]);
  });

  test("the mark is the stored choice when that row is visible, and the file manager otherwise", () => {
    const apps = [{ id: "finder" }, { id: "cursor" }, { id: "ghostty" }];
    expect(currentOpenApp(apps, "cursor")).toBe("cursor");
    expect(currentOpenApp(apps, "terminal")).toBe("finder");
    expect(currentOpenApp(apps, null)).toBe("finder");
    expect(knownOpenApp("cursor")).toBe(true);
    expect(knownOpenApp("finder")).toBe(true);
    expect(knownOpenApp("code")).toBe(true);
    expect(knownOpenApp("preview")).toBe(false);
  });

  test("Windows installer paths try the user directory before Program Files", () => {
    const local = join("Users", "me", "AppData", "Local");
    const program = join("Program Files");
    expect(windowsInstallerPaths("cursor", local, program)).toEqual([
      join(local, "Programs", "cursor", "Cursor.exe"),
      join(program, "Cursor", "Cursor.exe"),
    ]);
    expect(windowsInstallerPaths("wt", local, program)).toEqual([join(local, "Microsoft", "WindowsApps", "wt.exe")]);
    expect(windowsInstallerPaths("powershell", "C:\\Users\\me\\AppData\\Local", "C:\\Program Files")).toEqual([]);
  });
});
