import { _electron as electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const require = createRequire(import.meta.url);
const electronPath: string = require("electron");
const editorRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mainFile = join(editorRoot, "app/electron/dist/main.js");
const fixture = join(editorRoot, "test-workspace");
const homeId = "Wk3mN8pQ_1aBcDeFgHiJx";
const notesId = "n0tesPage0xxxxxxxxxxx";

let workspace: string | undefined;

test.beforeAll(async () => {
  await build({ configFile: join(editorRoot, "app/vite.main.config.ts") });
  await build({ configFile: join(editorRoot, "app/vite.preload.config.ts") });
  await build({ configFile: join(editorRoot, "app/vite.config.ts") });
});

test.beforeEach(async () => {
  workspace = await mkdtemp(join(tmpdir(), "phereclus-app-"));
  await cp(fixture, workspace, { recursive: true });
});

test.afterEach(async () => {
  if (workspace === undefined) {
    return;
  }
  await rm(workspace, { recursive: true, force: true });
  workspace = undefined;
});

function requireWorkspace(): string {
  if (workspace === undefined) {
    throw new Error("The workspace copy was not created.");
  }
  return workspace;
}

function shellEnv(folder: string): { [key: string]: string } {
  const env: { [key: string]: string } = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value;
    }
  }
  env.PHERECLUS_WORKSPACE = folder;
  env.ELECTRON_RENDERER_URL = "";
  return env;
}

function launch(folder: string): Promise<ElectronApplication> {
  return electron.launch({
    executablePath: electronPath,
    cwd: editorRoot,
    args: [mainFile],
    env: shellEnv(folder),
  });
}

function pages(window: Page) {
  return window.getByRole("complementary", { name: "Pages" });
}

function openPages(window: Page) {
  return window.getByRole("tablist", { name: "Open pages" });
}

async function expectLibrary(window: Page): Promise<void> {
  const aside = pages(window);
  await expect(aside.getByText("Home", { exact: true })).toBeVisible();
  await expect(aside.getByText("Draft", { exact: true })).toBeVisible();
  await expect(aside.getByText("Notes", { exact: true })).toBeVisible();
}

test("a new page stays listed after a restart, and closing a tab leaves the page", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const first = await app.firstWindow();
    await expectLibrary(first);
    const rule = first.getByRole("separator", { name: "Sidebar width" });
    const before = await pages(first).evaluate((element) => element.getBoundingClientRect().width);
    const ruleBox = await rule.boundingBox();
    if (ruleBox === null) {
      throw new Error("The sidebar rule has no box.");
    }
    await rule.hover({ position: { x: Math.max(1, ruleBox.width / 2), y: 40 } });
    await first.mouse.down();
    await first.mouse.move(ruleBox.x + ruleBox.width / 2 + 80, ruleBox.y + 40, { steps: 8 });
    await first.mouse.up();
    await expect
      .poll(async () => pages(first).evaluate((element) => element.getBoundingClientRect().width))
      .toBeGreaterThan(before + 40);
    await rule.dblclick();
    await expect
      .poll(async () => pages(first).evaluate((element) => element.getBoundingClientRect().width))
      .toBeLessThan(before + 8);
    await first.getByRole("button", { name: "New page", exact: true }).click();
    await expect(openPages(first).getByRole("tab", { name: "Untitled" })).toBeVisible();
    await expect(pages(first).getByText("Untitled", { exact: true })).toBeVisible();

    await app.close();
    app = undefined;
    app = await launch(folder);
    const second = await app.firstWindow();
    const aside = pages(second);
    await expect(aside.getByText("Untitled", { exact: true })).toBeVisible();

    await aside.getByText("Home", { exact: true }).click();
    const homeTab = openPages(second).getByRole("tab", { name: "Home" });
    await expect(homeTab).toBeVisible();
    await homeTab.getByRole("button", { name: "Close", exact: true }).click();
    await expect(homeTab).toHaveCount(0);
    await expect(aside.getByText("Home", { exact: true })).toBeVisible();
  } finally {
    await app?.close();
  }
});

test("opening a page leaves the block handle hidden", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expectLibrary(window);
    await pages(window).getByText("Home", { exact: true }).click();
    await expect(window.locator(".ProseMirror")).toBeVisible();
    const handle = window.getByTestId("drag-handle");
    await expect(handle).toBeAttached();
    await expect
      .poll(async () => handle.evaluate((element) => getComputedStyle(element).visibility))
      .toBe("hidden");
  } finally {
    await app?.close();
  }
});

test("a subpage is created under its parent, and a drag moves a page into another", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expectLibrary(window);
    const home = window.locator(`[data-row="${homeId}"]`);
    await home.getByRole("button", { name: "New subpage", exact: true }).click();
    await expect(pages(window).getByText("Untitled", { exact: true })).toBeVisible();
    const homeOrder = JSON.parse(
      await readFile(join(folder, homeId, "order.json"), "utf8"),
    ) as { children: string[] };
    expect(homeOrder.children).toHaveLength(2);
    expect(homeOrder.children[0]).toBe("draftPage0yyyyyyyyyyy");

    const notes = window.locator(`[data-row="${notesId}"]`);
    const homeBox = await home.boundingBox();
    if (homeBox === null) {
      throw new Error("The home row has no box.");
    }
    await window.mouse.click(homeBox.x + 48, homeBox.y + 2);
    await expect(openPages(window).getByRole("tab", { name: "Home" })).toBeVisible();
    await notes.dragTo(home, { sourcePosition: { x: 6, y: 16 } });
    await expect
      .poll(async () => {
        const order = JSON.parse(
          await readFile(join(folder, homeId, "order.json"), "utf8"),
        ) as { children: string[] };
        return order.children.includes(notesId);
      })
      .toBe(true);
  } finally {
    await app?.close();
  }
});
