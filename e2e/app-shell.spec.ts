import { _electron as electron, expect, test, type ElectronApplication, type Locator, type Page } from "@playwright/test";
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { detectOpenApps, openPlatform } from "../app/electron/open-apps.ts";

const require = createRequire(import.meta.url);
const electronPath: string = require("electron");
const editorRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mainFile = join(editorRoot, "app/electron/dist/main.js");
const fixture = join(editorRoot, "fixtures/workspace");
const fieldNotesId = "fieldN0tebook0aaaaaaa";
const sketchbookId = "sketchB00k0bbbbbbbbbb";
const curvesId = "curveN0tebook0ccccccc";
const overviewId = "Wk3mN8pQ_1aBcDeFgHiJx";
const draftId = "draftPage0yyyyyyyyyyy";
const notesId = "n0tesPage0xxxxxxxxxxx";
const axiomId = "bJK2mNGbWrHPAYGgzjo6y";
const statementId = "_lehy7A8RvBb9-VkIRXVr";
const marginsId = "margin0Page0zzzzzzzzz";
const notesAddress = `${fieldNotesId}/${notesId}`;

let workspace: string | undefined;
const electronProfiles: string[] = [];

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
  await Promise.all(electronProfiles.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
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

function fieldFile(folder: string, ...parts: string[]): string {
  return join(folder, fieldNotesId, ...parts);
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

// The icon is painted in a window that closes at once. The product window is the one that loads the renderer.
async function productWindow(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const window = app.windows().find((page) => !page.isClosed() && page.url().includes("index.html"));
    if (window !== undefined) return window;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return app.firstWindow();
}

async function launch(folder: string): Promise<ElectronApplication> {
  const dir = await mkdtemp(join(tmpdir(), "phereclus-electron-"));
  electronProfiles.push(dir);
  return electron.launch({
    executablePath: electronPath,
    cwd: editorRoot,
    args: [`--user-data-dir=${dir}`, mainFile],
    env: shellEnv(folder),
  });
}

function sidebar(window: Page) {
  return window.getByRole("complementary", { name: "Sidebar" });
}

function openPages(window: Page) {
  return window.getByRole("tablist", { name: "Open pages" });
}

function shelfCovers(window: Page) {
  return window.getByRole("list", { name: "Notebooks" }).locator("> li > button");
}

function contents(window: Page) {
  return sidebar(window).getByRole("region", { name: "Table of contents" });
}

async function tocLabels(window: Page): Promise<string[]> {
  const texts = await contents(window).getByRole("button").allTextContents();
  return texts.map((text) => text.trim()).filter((text) => text.length > 0);
}

async function nodeText(locator: Locator): Promise<string> {
  const text = await locator.evaluate((element) => element.textContent ?? "");
  return text.replace(/\s+/g, " ").trim();
}

type SidebarNode = { id: string; children: SidebarNode[] };

function sidebarParent(nodes: readonly SidebarNode[], id: string, parent: string | null = null): string | null | undefined {
  for (const node of nodes) {
    if (node.id === id) return parent;
    const found = sidebarParent(node.children, id, node.id);
    if (found !== undefined) return found;
  }
  return undefined;
}

async function openFieldNotes(window: Page): Promise<void> {
  await window.getByRole("button", { name: "Field notes", exact: true }).click();
  await expect.poll(() => tocLabels(window)).toEqual(["Field notes", "Overview", "Draft", "Notes"]);
  await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
  await expect(openPages(window).getByRole("tab", { name: "Field notes", selected: true })).toHaveCount(1);
  await expect(openPages(window).getByRole("tab")).toHaveCount(1);
  await expect(window.getByRole("button", { name: "Back", exact: true })).toBeDisabled();
  await expect(window.getByRole("button", { name: "New page", exact: true })).toBeVisible();
}

function curvesFile(folder: string, ...parts: string[]): string {
  return join(folder, curvesId, ...parts);
}

const curvesNumbered = [
  "Curves and surfaces",
  "Preface",
  "I Curves",
  "1 Plane curves",
  "1.1 Arc length",
  "1.2 Curvature",
  "Historical note",
  "2 Space curves",
  "2.1 Torsion",
  "II Surfaces",
  "3 The first fundamental form",
  "3.1 Lengths and angles",
  "3.2 Area",
  "4 Gaussian curvature",
  "A Linear algebra",
  "A.1 Bilinear forms",
  "Bibliography",
];

const curvesPlain = [
  "Curves and surfaces",
  "Preface",
  "Curves",
  "Plane curves",
  "Arc length",
  "Curvature",
  "Historical note",
  "Space curves",
  "Torsion",
  "Surfaces",
  "The first fundamental form",
  "Lengths and angles",
  "Area",
  "Gaussian curvature",
  "Linear algebra",
  "Bilinear forms",
  "Bibliography",
];

const curvesAppendix = [
  "Curves and surfaces",
  "Preface",
  "I Curves",
  "1 Plane curves",
  "1.1 Arc length",
  "1.2 Curvature",
  "Historical note",
  "2 Space curves",
  "2.1 Torsion",
  "II Surfaces",
  "3 The first fundamental form",
  "3.1 Lengths and angles",
  "3.2 Area",
  "4 Gaussian curvature",
  "5 Linear algebra",
  "5.1 Bilinear forms",
  "Bibliography",
];

const curvesFormLeft = [
  "Curves and surfaces",
  "Preface",
  "I Curves",
  "1 Plane curves",
  "1.1 Arc length",
  "1.2 Curvature",
  "Historical note",
  "2 Space curves",
  "2.1 Torsion",
  "II Surfaces",
  "The first fundamental form",
  "Lengths and angles",
  "Area",
  "3 Gaussian curvature",
  "4 Linear algebra",
  "4.1 Bilinear forms",
  "Bibliography",
];

async function expectToc(window: Page, names: readonly string[]): Promise<void> {
  await expect.poll(() => tocLabels(window)).toEqual([...names]);
  for (const name of names) {
    await expect(contents(window).getByRole("button", { name, exact: true })).toHaveCount(1);
  }
}

function tocRow(window: Page, name: string): Locator {
  return contents(window).locator("[data-row]").filter({
    has: window.getByRole("button", { name, exact: true }),
  });
}

async function revealActions(row: Locator, actions: Locator): Promise<void> {
  if ((await actions.evaluate((element) => getComputedStyle(element).opacity)) === "1") return;
  await row.hover();
}

async function accentColor(window: Page): Promise<string> {
  return window.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.color = "var(--color-accent)";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
}

async function confirmDeletePage(window: Page): Promise<void> {
  const dialog = window.getByRole("dialog", { name: "Delete page" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("system trash");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function confirmDeleteNotebook(window: Page): Promise<void> {
  const dialog = window.getByRole("dialog", { name: "Delete notebook" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("system trash");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function chooseMenu(window: Page, name: string): Promise<void> {
  const menu = window.getByRole("menu");
  const item = menu.getByRole("menuitem", { name, exact: true });
  const radio = menu.getByRole("menuitemradio", { name, exact: true });
  await expect(item.or(radio)).toBeVisible();
  if ((await item.count()) > 0) {
    await item.click();
    return;
  }
  await radio.click();
}

async function openCurvesCover(window: Page): Promise<void> {
  await window.getByRole("button", { name: "Curves and surfaces", exact: true }).click();
  await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Curves and surfaces");
  await expect(window.locator(".ProseMirror")).toBeVisible();
}

async function openCurves(window: Page): Promise<void> {
  await openCurvesCover(window);
  await expectToc(window, curvesNumbered);
}

async function openNotebookActions(window: Page): Promise<void> {
  const actions = sidebar(window).getByRole("button", { name: "Notebook actions", exact: true });
  await actions.locator("xpath=ancestor::div[.//p][1]").hover();
  await actions.click();
}

async function openCurvesSettings(window: Page): Promise<void> {
  await openNotebookActions(window);
  await chooseMenu(window, "Notebook settings");
  await expect(openPages(window).getByRole("tab", { name: "Settings", selected: true })).toHaveCount(1);
}

async function extraNotebookId(folder: string): Promise<string> {
  const entries = await readdir(folder, { withFileTypes: true });
  const ids = entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        entry.name !== fieldNotesId &&
        entry.name !== sketchbookId &&
        entry.name !== curvesId,
    )
    .map((entry) => entry.name);
  if (ids.length !== 1) {
    throw new Error(`Expected one new notebook, found ${ids.join(", ") || "none"}.`);
  }
  return ids[0];
}

type RowPaint = { color: string; weight: string; radius: string; ground: string };

function rowPaint(row: Locator): Promise<RowPaint> {
  return row.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      color: style.color,
      weight: style.fontWeight,
      radius: style.borderRadius,
      ground: style.backgroundColor,
    };
  });
}

test("a new page stays listed after a restart, and closing a tab leaves the page", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const first = await app.firstWindow();
    await openFieldNotes(first);
    const rule = first.getByRole("separator", { name: "Sidebar width" });
    const before = await sidebar(first).evaluate((element) => element.getBoundingClientRect().width);
    const ruleBox = await rule.boundingBox();
    if (ruleBox === null) {
      throw new Error("The sidebar rule has no box.");
    }
    await rule.hover({ position: { x: Math.max(1, ruleBox.width / 2), y: 40 } });
    await first.mouse.down();
    await first.mouse.move(ruleBox.x + ruleBox.width / 2 + 80, ruleBox.y + 40, { steps: 8 });
    await first.mouse.up();
    await expect
      .poll(async () => sidebar(first).evaluate((element) => element.getBoundingClientRect().width))
      .toBeGreaterThan(before + 40);
    await rule.dblclick();
    await expect
      .poll(async () => sidebar(first).evaluate((element) => element.getBoundingClientRect().width))
      .toBeLessThan(before + 8);
    const overview = first.locator(`[data-row="${overviewId}"]`);
    await overview.getByRole("button", { name: "Page actions" }).click();
    await first.getByRole("menuitem", { name: "Add page", exact: true }).click();
    await expect(openPages(first).getByRole("tab", { name: "Untitled" })).toBeVisible();
    await expect(sidebar(first).getByText("Untitled", { exact: true })).toBeVisible();

    await app.close();
    app = undefined;
    app = await launch(folder);
    const second = await app.firstWindow();
    await second.getByRole("button", { name: "Field notes", exact: true }).click();
    await expect(second.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
    await expect(openPages(second).getByRole("tab", { name: "Field notes", selected: true })).toHaveCount(1);
    await expect(second.getByRole("button", { name: "Back", exact: true })).toBeDisabled();
    const aside = sidebar(second);
    await expect.poll(() => tocLabels(second)).toEqual(["Field notes", "Overview", "Draft", "Untitled", "Notes"]);

    await aside.getByText("Overview", { exact: true }).click({ modifiers: ["Meta"] });
    const overviewTabs = openPages(second).getByRole("tab", { name: "Overview" });
    await expect(overviewTabs).toHaveCount(1);
    await openPages(second)
      .getByRole("tab", { name: "Overview", selected: true })
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await expect(overviewTabs).toHaveCount(0);
    await expect(aside.getByText("Overview", { exact: true })).toBeVisible();
    await expect(aside.getByText("Untitled", { exact: true })).toBeVisible();
  } finally {
    await app?.close();
  }
});

test("a page click stays in the current tab, and command-click opens a tab", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    const back = window.getByRole("button", { name: "Back", exact: true });
    const forward = window.getByRole("button", { name: "Forward", exact: true });
    await expect(back).toBeDisabled();
    await expect(forward).toBeDisabled();

    await openFieldNotes(window);
    await expect(openPages(window).getByRole("tab")).toHaveCount(1);
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
    await expect(back).toBeDisabled();
    await expect(forward).toBeDisabled();

    await sidebar(window).getByText("Overview", { exact: true }).click();
    await expect(openPages(window).getByRole("tab")).toHaveCount(1);
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");
    await expect(back).toBeEnabled();

    await back.click();
    await expect(openPages(window).getByRole("tab", { name: "Field notes" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
    await expect(forward).toBeEnabled();

    await forward.click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");

    await sidebar(window).getByText("Draft", { exact: true }).click();
    await expect(openPages(window).getByRole("tab")).toHaveCount(1);
    await expect(openPages(window).getByRole("tab", { name: "Draft" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Draft");

    await back.click();
    await expect(openPages(window).getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Overview");
    await expect(forward).toBeEnabled();

    await forward.click();
    await expect(openPages(window).getByRole("tab", { name: "Draft" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Draft");

    await sidebar(window).getByText("Notes", { exact: true }).click({ modifiers: ["Meta"] });
    await expect(openPages(window).getByRole("tab")).toHaveCount(2);
    await expect(openPages(window).getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
    await expect(openPages(window).getByRole("tab", { name: "Draft" })).toHaveAttribute("aria-selected", "false");
    await expect(back).toBeDisabled();

    await openPages(window).getByRole("tab", { name: "Draft" }).click();
    await expect(back).toBeEnabled();
    await back.click();
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Overview");
    await expect(openPages(window).getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "false");
  } finally {
    await app?.close();
  }
});

async function tabTitles(window: Page): Promise<string[]> {
  const tabs = openPages(window).getByRole("tab");
  const count = await tabs.count();
  const titles: string[] = [];
  for (let index = 0; index < count; index++) {
    const text = await tabs.nth(index).innerText();
    titles.push(text.replace(/\s*Close\s*$/u, "").trim());
  }
  return titles;
}

test("a drag moves a tab along the row", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await productWindow(app);
    await window.getByRole("button", { name: "Field notes", exact: true }).click();
    const toc = sidebar(window).getByRole("tree", { name: "Table of contents" });
    await toc.getByRole("button", { name: "Draft", exact: true }).click();
    await toc.getByRole("button", { name: "Notes", exact: true }).click({ modifiers: ["Meta"] });
    await expect.poll(() => tabTitles(window)).toEqual(["Draft", "Notes"]);

    const notes = openPages(window).getByRole("tab", { name: "Notes" });
    const draft = openPages(window).getByRole("tab", { name: "Draft" });
    await notes.getByText("Notes", { exact: true }).dragTo(draft.getByText("Draft", { exact: true }), {
      targetPosition: { x: 1, y: 4 },
    });
    await expect.poll(() => tabTitles(window)).toEqual(["Notes", "Draft"]);
    await expect(notes).toHaveAttribute("aria-selected", "true");

    await window.reload();
    await expect.poll(() => tabTitles(window)).toEqual(["Notes", "Draft"]);
    await expect(openPages(window).getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Notes");
  } finally {
    await app?.close();
  }
});

test("a refresh keeps the open page and the other tabs", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    await sidebar(window).getByText("Notes", { exact: true }).click({ modifiers: ["Meta"] });
    await openPages(window).getByRole("tab", { name: "Overview" }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");
    await expect(window.getByRole("button", { name: "Back", exact: true })).toBeEnabled();

    await window.reload();
    await expect(openPages(window).getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
    await expect(openPages(window).getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "false");
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");
    await expect(window.getByRole("button", { name: "Back", exact: true })).toBeEnabled();
    await window.getByRole("button", { name: "Back", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
    await openPages(window).getByRole("tab", { name: "Notes Close", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Notes");
    await expect(window.getByRole("button", { name: "Back", exact: true })).toBeDisabled();
  } finally {
    await app?.close();
  }
});

test("a refresh drops a page that is no longer on disk", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    await sidebar(window).getByText("Draft", { exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Draft");
    const draftBody = await readFile(fieldFile(folder, draftId, "body.json"), "utf8");
    const sidebarFile = await readFile(fieldFile(folder, "sidebar.json"), "utf8");
    await rm(fieldFile(folder, overviewId), { recursive: true });

    await window.reload();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Draft");
    await window.getByRole("button", { name: "Back", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
    await expect(sidebar(window).getByText("Overview", { exact: true })).toHaveCount(0);
    await window.getByRole("button", { name: "Forward", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Draft");
    expect(await readFile(fieldFile(folder, draftId, "body.json"), "utf8")).toBe(draftBody);
    expect(await readFile(fieldFile(folder, "sidebar.json"), "utf8")).toBe(sidebarFile);
    await expect(readdir(fieldFile(folder))).resolves.not.toContain(overviewId);
  } finally {
    await app?.close();
  }
});

test("deleting a page asks first, and a reload does not bring it back", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await expect.poll(() => tocLabels(window)).toEqual(["Sketchbook", "Margins"]);
    const margins = window.locator(`[data-row="${marginsId}"]`);
    await margins.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const dialog = window.getByRole("dialog", { name: "Delete page" });
    await expect(dialog).toContainText("system trash");
    await window.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(margins).toBeVisible();
    expect(await readFile(join(folder, sketchbookId, marginsId, "meta.json"), "utf8")).toContain("Margins");

    await margins.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await confirmDeletePage(window);
    await expect(margins).toHaveCount(0);

    await window.reload();
    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await expect(window.locator(`[data-row="${marginsId}"]`)).toHaveCount(0);
    await expect(readdir(join(folder, sketchbookId))).resolves.not.toContain(marginsId);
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
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    await expect(window.locator(".ProseMirror")).toBeVisible();
    const shellBox = await window.locator("[data-shell]").boundingBox();
    const columnBox = await window.locator("[data-shell] > div").boundingBox();
    const mainBox = await window.locator("[data-shell] main").boundingBox();
    if (shellBox === null || columnBox === null || mainBox === null) {
      throw new Error("The window has no box.");
    }
    expect(Math.abs(shellBox.x + shellBox.width - (columnBox.x + columnBox.width))).toBeLessThan(2);
    expect(Math.abs(columnBox.x + columnBox.width - (mainBox.x + mainBox.width))).toBeLessThan(2);
    expect(Math.abs(columnBox.height - mainBox.height)).toBeLessThan(2);
    expect(mainBox.width).toBeGreaterThan(shellBox.width / 2);
    const folioBox = await window.locator("[data-shell] main > div").last().boundingBox();
    const pageBox = await window.locator("[data-shell] main > div").last().locator("> div").boundingBox();
    if (folioBox === null || pageBox === null) {
      throw new Error("The page has no box.");
    }
    expect(Math.abs(folioBox.width - pageBox.width)).toBeLessThan(2);
    expect(Math.abs(folioBox.height - pageBox.height)).toBeLessThan(2);
    await window.evaluate(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement) active.blur();
    });
    await expect(window.getByTestId("block-bar")).toHaveCount(0);
  } finally {
    await app?.close();
  }
});

test("the block bar stands clear of its line", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.setViewportSize({ width: 1440, height: 900 });
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    const line = window.locator(".ProseMirror p").first();
    await expect(line).toContainText("Nunc gravida magna");
    await line.click();
    const bar = window.locator("[data-testid='block-bar'][data-bar-depth='1']").first();
    await expect(bar).toBeVisible();
    const place = await window.evaluate(() => {
      const button = document.querySelector<HTMLElement>("[data-testid='block-bar'][data-tone='strong']");
      const ink = button?.querySelector<HTMLElement>("[data-ink]") ?? null;
      const paragraph = document.querySelector<HTMLElement>(".ProseMirror p");
      const sheet = document.querySelector<HTMLElement>("[data-sheet]");
      if (button === null || ink === null || paragraph === null || sheet === null) return null;
      const probe = document.createElement("div");
      const colorOf = (name: string) => {
        probe.style.background = `var(${name})`;
        document.body.append(probe);
        const color = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return color;
      };
      const inkBox = ink.getBoundingClientRect();
      const lineBox = paragraph.getBoundingClientRect();
      const sheetBox = sheet.getBoundingClientRect();
      const root = getComputedStyle(document.documentElement);
      const inkStyle = getComputedStyle(ink);
      const away = Number.parseFloat(root.getPropertyValue("--sp-2"));
      const column = Number.parseFloat(root.getPropertyValue("--sp-1"));
      return {
        gap: lineBox.left - inkBox.right,
        step: away + (column - 2),
        ink: inkBox.width,
        reach: button.getBoundingClientRect().width,
        column: column + away,
        height: Math.abs(inkBox.height - lineBox.height),
        radius: inkStyle.borderRadius,
        round: root.getPropertyValue("--radius-round").trim(),
        inside: inkBox.left >= sheetBox.left - 1,
        tone: inkStyle.backgroundColor,
        strong: colorOf("--color-border-darken"),
      };
    });
    if (place === null) throw new Error("The bar has no box.");
    expect(Math.abs(place.gap - place.step)).toBeLessThan(1.5);
    expect(Math.abs(place.ink - 2)).toBeLessThan(0.5);
    expect(Math.abs(place.reach - place.column)).toBeLessThan(1.5);
    expect(place.height).toBeLessThan(1.5);
    expect(place.radius === place.round || place.radius.startsWith(`${place.round} `)).toBe(true);
    expect(place.inside).toBe(true);
    expect(place.tone).toBe(place.strong);
    const other = window.locator(".ProseMirror p").nth(1);
    await other.hover();
    const quiet = window.locator("[data-testid='block-bar'][data-tone='quiet'] [data-ink]");
    await expect(quiet).toBeVisible();
    const quietColor = await quiet.evaluate((element) => getComputedStyle(element).backgroundColor);
    const primary = await window.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.background = "var(--color-border-primary)";
      document.body.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    expect(quietColor).toBe(primary);
    expect(quietColor).not.toBe(place.tone);
  } finally {
    await app?.close();
  }
});

test("a statement's block bar stands one column further left", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.setViewportSize({ width: 1440, height: 900 });
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    await expect(window.locator(".ProseMirror")).toBeVisible();
    await expect(window.locator("[data-live-reading]")).toHaveCount(1);
    await expect(window.locator("[data-sheet]")).toBeVisible();
    const line = window.locator(".ProseMirror p").first();
    await expect(line).toContainText("Nunc gravida magna");
    await line.click({ clickCount: 3 });
    await window.keyboard.press("ArrowRight");
    await window.keyboard.type("\\");
    await expect(window.getByRole("menu")).toBeVisible();
    await window.getByPlaceholder("Search").fill("Theorem");
    await expect(window.getByRole("menuitem", { name: "Theorem", exact: true })).toBeVisible();
    await window.keyboard.press("ArrowDown");
    await window.keyboard.press("Enter");
    await expect(window.locator("[data-statement-name]")).toBeVisible();
    await expect
      .poll(() =>
        window.evaluate(() => {
          const node = document.getSelection()?.anchorNode ?? null;
          const element = node instanceof Element ? node : (node?.parentElement ?? null);
          return Boolean(element?.closest("[data-statement-name]"));
        }),
      )
      .toBe(true);
    await window.keyboard.type("Named");
    await window.keyboard.press("Enter");
    await window.keyboard.type("First");
    await window.keyboard.press("Enter");
    await window.keyboard.type("Second");

    const paragraphs = window.locator("[data-statement] > p");
    await expect(paragraphs).toHaveCount(2);
    await test.step("the second paragraph is indented", async () => {
      const firstIndent = await paragraphs.nth(0).evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent));
      const secondIndent = await paragraphs.nth(1).evaluate((element) => Number.parseFloat(getComputedStyle(element).textIndent));
      expect(secondIndent).toBeGreaterThan(firstIndent);
    });

    await paragraphs.nth(1).hover();
    const depth1 = window.locator("[data-testid='block-bar'][data-bar-depth='1']");
    const depth2 = window.locator("[data-testid='block-bar'][data-bar-depth='2']");
    await expect(depth1).toHaveAttribute("aria-label", "Move statement");
    await expect(depth2).toHaveAttribute("aria-label", "Move block");
    const place = await window.evaluate(() => {
      const ink1 = document.querySelector<HTMLElement>("[data-testid='block-bar'][data-bar-depth='1'] [data-ink]");
      const ink2 = document.querySelector<HTMLElement>("[data-testid='block-bar'][data-bar-depth='2'] [data-ink]");
      const block =
        [...document.querySelectorAll<HTMLElement>("[data-statement] > p")].find((paragraph) =>
          paragraph.textContent?.includes("Second"),
        ) ?? null;
      const sheet = document.querySelector<HTMLElement>("[data-sheet]");
      if (ink1 === null || ink2 === null || block === null || sheet === null) return null;
      const box1 = ink1.getBoundingClientRect();
      const box2 = ink2.getBoundingClientRect();
      const blockBox = block.getBoundingClientRect();
      const sheetBox = sheet.getBoundingClientRect();
      const root = getComputedStyle(document.documentElement);
      const inside = (ink: DOMRect) =>
        ink.left >= sheetBox.left - 1 &&
        ink.right <= sheetBox.right + 1 &&
        ink.top >= sheetBox.top - 1 &&
        ink.bottom <= sheetBox.bottom + 1;
      const column = Number.parseFloat(root.getPropertyValue("--sp-1"));
      return {
        gap: box1.left - box2.right,
        step: column + (column - 2),
        ink1: box1.width,
        ink2: box2.width,
        height: Math.abs(box2.height - blockBox.height),
        depth1Inside: inside(box1),
        depth2Inside: inside(box2),
      };
    });
    if (place === null) throw new Error("The statement bars have no box.");
    expect(Math.abs(place.gap - place.step)).toBeLessThan(1.5);
    expect(Math.abs(place.ink1 - 2)).toBeLessThan(0.5);
    expect(Math.abs(place.ink2 - 2)).toBeLessThan(0.5);
    expect(place.height).toBeLessThan(1.5);
    expect(place.depth1Inside).toBe(true);
    expect(place.depth2Inside).toBe(true);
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
    await openFieldNotes(window);
    const overview = window.locator(`[data-row="${overviewId}"]`);
    await overview.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Add page" }).click();
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(fieldFile(folder, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.find((item) => item.id === overviewId)?.children.length ?? 0;
      })
      .toBe(2);
    const overviewOrder = JSON.parse(await readFile(fieldFile(folder, "sidebar.json"), "utf8")) as {
      items: { id: string; children: { id: string }[] }[];
    };
    const overviewItem = overviewOrder.items.find((item) => item.id === overviewId);
    expect(overviewItem?.children).toHaveLength(2);
    expect(overviewItem?.children[0]?.id).toBe(draftId);

    const notes = window.locator(`[data-row="${notesId}"]`);
    const overviewBox = await overview.boundingBox();
    if (overviewBox === null) {
      throw new Error("The overview row has no box.");
    }
    await window.mouse.click(overviewBox.x + 48, overviewBox.y + 2);
    await expect(openPages(window).getByRole("tab", { name: "Overview" })).toBeVisible();
    await notes.dragTo(overview, {
      sourcePosition: { x: 48, y: 16 },
      targetPosition: { x: 48, y: 16 },
    });
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(fieldFile(folder, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.find((item) => item.id === overviewId)?.children.some((child) => child.id === notesId);
      })
      .toBe(true);
  } finally {
    await app?.close();
  }
});

test("dragging a page by its title reorders the sidebar", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    const overview = window.locator(`[data-row="${overviewId}"]`);
    const notes = window.locator(`[data-row="${notesId}"]`);
    await notes.dragTo(overview, {
      sourcePosition: { x: 48, y: 16 },
      targetPosition: { x: 48, y: 4 },
    });
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(fieldFile(folder, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.map((item) => item.id);
      })
      .toEqual([notesId, overviewId]);
    const order = JSON.parse(await readFile(fieldFile(folder, "sidebar.json"), "utf8")) as {
      items: { id: string; children: { id: string }[] }[];
    };
    expect(order.items.find((item) => item.id === overviewId)?.children.map((child) => child.id)).toEqual([draftId]);
  } finally {
    await app?.close();
  }
});

test("editing the title writes the metadata and survives a restart", async () => {
  const folder = requireWorkspace();
  const before = JSON.parse(await readFile(fieldFile(folder, overviewId, "meta.json"), "utf8")) as {
    title: string;
    created: string;
    updated: string;
  };
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    const title = window.getByRole("textbox", { name: "Title" });
    await expect(title).toHaveValue("Overview");
    await title.fill("Renamed");
    await expect
      .poll(async () => {
        const meta = JSON.parse(await readFile(fieldFile(folder, overviewId, "meta.json"), "utf8")) as {
          title: string;
        };
        return meta.title;
      })
      .toBe("Renamed");
    const meta = JSON.parse(await readFile(fieldFile(folder, overviewId, "meta.json"), "utf8")) as {
      created: string;
      updated: string;
    };
    expect(meta.created).toBe(before.created);
    expect(meta.updated).not.toBe(before.updated);
    await expect(openPages(window).getByRole("tab", { name: "Renamed" })).toBeVisible();
    await expect(sidebar(window).getByText("Renamed", { exact: true })).toBeVisible();

    await app.close();
    app = undefined;
    app = await launch(folder);
    const second = await app.firstWindow();
    await second.getByRole("button", { name: "Field notes", exact: true }).click();
    await expect(sidebar(second).getByText("Renamed", { exact: true })).toBeVisible();
  } finally {
    await app?.close();
  }
});

test("editing the body writes the document", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    await window.locator(".ProseMirror").click();
    await window.keyboard.type("Hello");
    await expect.poll(async () => readFile(fieldFile(folder, overviewId, "body.json"), "utf8")).toContain("Hello");
  } finally {
    await app?.close();
  }
});

test("the page menu copies the id and deletes the page after confirmation", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await expect.poll(() => tocLabels(window)).toEqual(["Sketchbook", "Margins"]);
    const margins = window.locator(`[data-row="${marginsId}"]`);
    await margins.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Copy page id" }).click();
    await expect.poll(() => app?.evaluate(({ clipboard }) => clipboard.readText())).toBe(`${sketchbookId}/${marginsId}`);
    await margins.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await confirmDeletePage(window);
    await expect(margins).toHaveCount(0);
    await expect.poll(async () => {
      try {
        await readFile(join(folder, sketchbookId, marginsId, "meta.json"), "utf8");
        return true;
      } catch {
        return false;
      }
    }).toBe(false);
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Sketchbook");
  } finally {
    await app?.close();
  }
});

test("delete removes a page only from the confirm control", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await expect.poll(() => tocLabels(window)).toEqual(["Sketchbook", "Margins"]);
    const margins = window.locator(`[data-row="${marginsId}"]`);
    await margins.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Add page" }).click();
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(join(folder, sketchbookId, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.find((item) => item.id === marginsId)?.children.length ?? 0;
      })
      .toBe(1);
    const marginsOrder = JSON.parse(await readFile(join(folder, sketchbookId, "sidebar.json"), "utf8")) as {
      items: { id: string; children: { id: string }[] }[];
    };
    const createdId = marginsOrder.items.find((item) => item.id === marginsId)?.children[0]?.id;
    if (createdId === undefined) {
      throw new Error("The new page was not listed.");
    }

    const created = window.locator(`[data-row="${createdId}"]`);
    const dialog = window.getByRole("dialog", { name: "Delete page" });
    const accent = await accentColor(window);
    await created.getByRole("button", { name: "Page actions" }).click();
    const deleteItem = window.getByRole("menuitem", { name: "Delete", exact: true });
    await expect(deleteItem).toBeVisible();
    expect(
      await deleteItem.evaluate((element) => {
        const painted = element.querySelector("span span") ?? element;
        return getComputedStyle(painted).color;
      }),
    ).toBe(accent);
    await deleteItem.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("system trash");
    expect(await dialog.getByRole("button", { name: "Delete", exact: true }).evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
      accent,
    );
    await window.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(created).toBeVisible();
    expect(await readFile(join(folder, sketchbookId, createdId, "meta.json"), "utf8")).toContain("{");

    await created.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(await readFile(join(folder, sketchbookId, createdId, "meta.json"), "utf8")).toContain("{");

    await created.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect
      .poll(async () => {
        try {
          await readFile(join(folder, sketchbookId, createdId, "meta.json"), "utf8");
          return true;
        } catch {
          return false;
        }
      })
      .toBe(false);
    await expect(margins).toBeVisible();
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Sketchbook");
  } finally {
    await app?.close();
  }
});

test("the sidebar's icons and words stand in columns", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    await window.evaluate(() => document.fonts.ready.then(() => undefined));
    const columns = await sidebar(window).evaluate((aside, ids) => {
      const icon = (node: Element | null) => node?.querySelector("svg")?.getBoundingClientRect().left ?? Number.NaN;
      const wordBox = (node: Element | null) => {
        if (!(node instanceof HTMLElement)) return Number.NaN;
        return node.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(node).paddingLeft);
      };
      const byText = (selector: string, text: string, root: Element = aside) =>
        [...root.querySelectorAll(selector)].find((node) => node.textContent?.trim() === text) ?? null;
      const lineRows = [...aside.querySelectorAll<HTMLElement>("[data-line]")].filter((node) => !node.hasAttribute("data-row"));
      const homeLine = lineRows.find((node) => byText("button", "Home", node)) ?? null;
      const homeLineWord = homeLine ? byText("button", "Home", homeLine) : null;
      const label = byText("p", "Field notes");
      const library = byText("span", "Test workspace");
      const overview = aside.querySelector(`[data-row="${ids.overview}"]`);
      const notes = aside.querySelector(`[data-row="${ids.notes}"]`);
      const draft = aside.querySelector(`[data-row="${ids.draft}"]`);
      const overviewWord = overview ? byText("button", "Overview", overview) : null;
      const notesWord = notes ? byText("button", "Notes", notes) : null;
      const inkOf = (element: HTMLElement) => {
        const holds = (node: HTMLElement) =>
          [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && !!child.textContent?.trim());
        let line = element;
        if (!holds(element)) {
          const found = [...element.querySelectorAll<HTMLElement>("span, button, a")].find(holds);
          if (found) line = found;
        }
        const raw = (line.textContent ?? "").replace(/\s+/g, " ").trim();
        const transform = getComputedStyle(line).textTransform;
        const painted = transform === "uppercase" ? raw.toUpperCase() : transform === "lowercase" ? raw.toLowerCase() : raw;
        const box = element.getBoundingClientRect();
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx || !painted) return { top: box.top, bottom: box.bottom };
        ctx.font = getComputedStyle(line).font;
        const metrics = ctx.measureText(painted);
        const probe = document.createElement("span");
        probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline;pointer-events:none";
        line.appendChild(probe);
        const base = probe.getBoundingClientRect().bottom;
        probe.remove();
        return { top: base - metrics.actualBoundingBoxAscent, bottom: base + metrics.actualBoundingBoxDescent };
      };
      const group = label?.closest("section") ?? null;
      const notebookLine = group?.querySelector<HTMLElement>("[data-line]") ?? null;
      let list: HTMLElement | null = null;
      let cursor: HTMLElement | null = notebookLine;
      while (cursor !== null && cursor !== group) {
        const gap = getComputedStyle(cursor).rowGap;
        if (gap !== "normal" && Number.isFinite(Number.parseFloat(gap))) list = cursor;
        cursor = cursor.parentElement;
      }
      const boxGap = list ? Number.parseFloat(getComputedStyle(list).rowGap) : Number.NaN;
      const lineInk = notebookLine ? inkOf(notebookLine) : null;
      const lineBox = notebookLine?.getBoundingClientRect() ?? null;
      const labelInk = label instanceof HTMLElement ? inkOf(label) : null;
      const lineGap =
        lineInk && lineBox && Number.isFinite(boxGap)
          ? lineBox.bottom - lineInk.bottom + boxGap + (lineInk.top - lineBox.top)
          : Number.NaN;
      const labelDistance = lineInk && labelInk ? lineInk.top - labelInk.bottom : Number.NaN;
      return {
        label: wordBox(label) - icon(homeLine),
        row: icon(overview) - icon(homeLine),
        word: wordBox(homeLineWord) - wordBox(overviewWord),
        sibling: wordBox(notesWord) - wordBox(overviewWord),
        nested: icon(draft) - wordBox(overviewWord),
        foot: wordBox(library) - wordBox(label),
        labelGap: labelDistance - lineGap,
      };
    }, { overview: overviewId, notes: notesId, draft: draftId });
    for (const [name, value] of Object.entries(columns)) {
      expect(Math.abs(value), name).toBeLessThanOrEqual(0.5);
    }

    const homeLine = sidebar(window).locator("[data-line]:not([data-row])", { hasText: "Home" });
    const notesRow = window.locator(`[data-row="${notesId}"]`);
    const pageBox = await window.locator("[data-shell] main").boundingBox();
    if (pageBox === null) {
      throw new Error("The page has no box.");
    }
    await window.mouse.move(pageBox.x + pageBox.width / 2, pageBox.y + 80);
    const tokens = await window.evaluate(() => {
      const probe = document.createElement("div");
      document.body.appendChild(probe);
      const read = (name: string) => {
        probe.style.color = `var(${name})`;
        probe.style.background = `var(${name})`;
        const style = getComputedStyle(probe);
        return { color: style.color, background: style.backgroundColor };
      };
      const radius = getComputedStyle(document.documentElement).getPropertyValue("--radius").trim();
      const secondary = read("--color-text-secondary").color;
      const primary = read("--color-text-primary").color;
      probe.style.background = "color-mix(in srgb, var(--color-text-emph) 5%, transparent)";
      const hover = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { radius, secondary, primary, hover };
    });
    const lineRest = await rowPaint(homeLine);
    const treeRest = await rowPaint(notesRow);
    expect(lineRest).toEqual(treeRest);
    expect(lineRest.color).toBe(tokens.secondary);
    expect(lineRest.weight).toBe("400");
    expect(lineRest.radius).toBe(tokens.radius);

    await homeLine.hover();
    const lineHover = await rowPaint(homeLine);
    await notesRow.hover();
    const treeHover = await rowPaint(notesRow);
    expect(lineHover).toEqual(treeHover);
    expect(lineHover.color).toBe(tokens.primary);
    expect(lineHover.weight).toBe(lineRest.weight);
    expect(lineHover.radius).toBe(lineRest.radius);
    expect(lineHover.ground).toBe(tokens.hover);

    await window.mouse.move(pageBox.x + pageBox.width / 2, pageBox.y + 80);
    const overviewRow = window.locator(`[data-row="${overviewId}"]`);
    await overviewRow.getByRole("button", { name: "Overview", exact: true }).click();
    await window.mouse.move(pageBox.x + pageBox.width / 2, pageBox.y + 80);
    const marks = await overviewRow.evaluate((row) => {
      const token = (color: string, background: string) => {
        const probe = document.createElement("div");
        probe.style.color = color;
        probe.style.background = background;
        document.body.appendChild(probe);
        const style = getComputedStyle(probe);
        const value = { color: style.color, background: style.backgroundColor };
        probe.remove();
        return value;
      };
      const radius = getComputedStyle(document.documentElement).getPropertyValue("--radius").trim();
      const style = getComputedStyle(row);
      const chevron = row.querySelector("button[aria-expanded] span span:last-child");
      const actions = row.querySelector("button[aria-label='Page actions']");
      const current = token("var(--color-text-primary)", "color-mix(in srgb, var(--color-text-emph) 9%, transparent)");
      return {
        current: row.getAttribute("aria-current"),
        color: style.color === current.color,
        ground: style.backgroundColor === current.background,
        radius: style.borderRadius === radius,
        chevron: chevron instanceof HTMLElement ? getComputedStyle(chevron).opacity : "",
        actions: actions instanceof HTMLElement ? getComputedStyle(actions).opacity : "",
      };
    });
    expect(marks).toEqual({
      current: "page",
      color: true,
      ground: true,
      radius: true,
      chevron: "0",
      actions: "0",
    });
  } finally {
    await app?.close();
  }
});

test("the page menu mark shows on hover, and a right click opens the same menu", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    const overview = window.locator(`[data-row="${overviewId}"]`);
    const mark = overview.getByRole("button", { name: "Page actions" });
    const opacity = () => mark.evaluate((element) => getComputedStyle(element).opacity);
    const main = await window.locator("[data-shell] main").boundingBox();
    if (main === null) {
      throw new Error("The page has no box.");
    }
    await window.mouse.move(main.x + main.width / 2, main.y + main.height / 2);
    await expect.poll(opacity).toBe("0");
    await overview.hover();
    await expect.poll(opacity).toBe("1");

    const menu = window.getByRole("menu");
    await mark.click();
    await expect(menu).toBeVisible();
    const fromMark = await menu.getByRole("menuitem").allTextContents();
    expect(fromMark).toEqual(["Add page", "Delete", "Copy page id", "Leave unnumbered"]);
    await window.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    const word = overview.getByRole("button", { name: "Overview", exact: true });
    const box = await word.boundingBox();
    if (box === null) {
      throw new Error("The row has no box.");
    }
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await window.mouse.click(point.x, point.y, { button: "right" });
    await expect(menu).toBeVisible();
    expect(await menu.getByRole("menuitem").allTextContents()).toEqual(fromMark);
    const corner = await menu.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.left, y: rect.top };
    });
    expect(Math.abs(corner.x - point.x)).toBeLessThanOrEqual(20);
    expect(Math.abs(corner.y - point.y)).toBeLessThanOrEqual(20);
    await window.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(openPages(window).getByRole("tab", { name: "Field notes" })).toHaveCount(1);
    await expect(openPages(window).getByRole("tab", { name: "Field notes" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
  } finally {
    await app?.close();
  }
});

test("a page with no number draws no eyebrow, and the date is updated", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.getByRole("button", { name: "Field notes", exact: true }).click();
    await sidebar(window).getByText("Notes", { exact: true }).click();
    const title = window.getByRole("textbox", { name: "Title" });
    const header = window.locator("header");
    await expect(title).toHaveValue("Notes");
    await expect(header.getByText("Field notes", { exact: true })).toHaveCount(0);
    await expect(window.getByRole("button", { name: "Brief", exact: true })).toHaveCount(0);
    await expect(window.getByRole("button", { name: "Deck", exact: true })).toHaveCount(0);
    await expect(window.getByText("2026-11-13T06:05:03.427Z")).toHaveCount(0);
    await expect(window.locator("time")).toHaveText("13 November 2026");

    await title.click();
    await expect(window.getByRole("button", { name: "Brief", exact: true })).toHaveCount(0);
    await expect(window.getByRole("button", { name: "Deck", exact: true })).toHaveCount(0);
    await expect(header.getByText("Field notes", { exact: true })).toHaveCount(0);
    const deck = window.getByRole("textbox", { name: "Deck" });
    await expect(deck).toBeVisible();
    await deck.click();
    await deck.fill("What the page holds");
    await deck.press("Enter");
    await expect(header.getByText("What the page holds", { exact: true })).toBeVisible();

    await sidebar(window).getByText("Draft", { exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Draft");
    await expect(header.getByText("Field notes · Overview", { exact: true })).toHaveCount(0);
    await window.getByRole("textbox", { name: "Title" }).click();
    await expect(window.getByRole("button", { name: "Brief", exact: true })).toHaveCount(0);
    await expect(header.getByText("Field notes · Overview", { exact: true })).toHaveCount(0);
  } finally {
    await app?.close();
  }
});

test("New Workspace is a menu item, and New page stands in the sidebar", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expect(sidebar(window).getByRole("button", { name: "Open folder", exact: true })).toHaveCount(0);
    await expect(window.getByRole("button", { name: "New page", exact: true })).toHaveCount(0);
    await openFieldNotes(window);
    await expect(sidebar(window).getByRole("button", { name: "Open folder", exact: true })).toHaveCount(0);
    await expect(window.getByRole("button", { name: "New page", exact: true })).toBeVisible();
    const labels = await app.evaluate(({ Menu }) => {
      const menu = Menu.getApplicationMenu();
      const file = menu?.items.find((item) => item.label === "File");
      return file?.submenu?.items.map((item) => item.label) ?? [];
    });
    expect(labels).toContain("New Workspace…");
    expect(labels).toContain("Open Workspace…");
  } finally {
    await app?.close();
  }
});

test("a missing skill warns, and Update restores it", async () => {
  const folder = requireWorkspace();
  const skill = join(folder, ".agents/skills/phereclus/figures/SKILL.md");
  await rm(skill);
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expect(window.getByText(".agents/skills/phereclus/figures/SKILL.md is missing.")).toBeVisible();
    const labels = await app.evaluate(({ Menu }) => {
      const menu = Menu.getApplicationMenu();
      const file = menu?.items.find((item) => item.label === "File");
      return file?.submenu?.items.map((item) => item.label) ?? [];
    });
    expect(labels).toContain("Open Workspace…");
    expect(labels).toContain("Open Recent");
    await window.getByRole("button", { name: "Update", exact: true }).click();
    await expect(window.getByRole("button", { name: "Update", exact: true })).toHaveCount(0);
    expect((await readFile(skill, "utf8")).startsWith("---\n")).toBe(true);
  } finally {
    await app?.close();
  }
});

test("the home lists the notebooks, and a cover opens its notebook page", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expect(shelfCovers(window)).toHaveText(["Field notes", "Sketchbook", "Curves and surfaces", "Styles", "New notebook"]);
    await expect(sidebar(window).getByText("Table of contents", { exact: true })).toHaveCount(0);
    await expect(sidebar(window).getByRole("tree", { name: "Table of contents" })).toHaveCount(0);
    await expect(sidebar(window).getByRole("button", { name: "Trash", exact: true })).toHaveCount(0);

    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Sketchbook");
    await expect(openPages(window).getByRole("tab", { name: "Sketchbook", selected: true })).toHaveCount(1);
    await expect.poll(() => tocLabels(window)).toEqual(["Sketchbook", "Margins"]);
    await expect(sidebar(window).getByText("Overview", { exact: true })).toHaveCount(0);

    await sidebar(window).getByRole("button", { name: "Home", exact: true }).click();
    await expect(shelfCovers(window)).toHaveText(["Field notes", "Sketchbook", "Curves and surfaces", "Styles", "New notebook"]);
    await expect(sidebar(window).getByText("Table of contents", { exact: true })).toHaveCount(0);
    await expect(sidebar(window).getByRole("tree", { name: "Table of contents" })).toHaveCount(0);

    await window.getByRole("button", { name: "Back", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Sketchbook");

    await sidebar(window).getByRole("button", { name: "Home", exact: true }).click();
    await window.getByRole("button", { name: "Field notes", exact: true }).click({ modifiers: ["Meta"] });
    await expect(openPages(window).getByRole("tab")).toHaveCount(2);
    await expect(openPages(window).getByRole("tab", { name: "Field notes", selected: true })).toHaveCount(1);
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");
  } finally {
    await app?.close();
  }
});

test("the address is printed", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    const addresses: string[] = [];
    window.on("console", (message) => {
      const text = message.text();
      if (text.startsWith("[address] ")) addresses.push(text);
    });

    await openFieldNotes(window);
    await sidebar(window).getByText("Notes", { exact: true }).click();
    await sidebar(window).getByRole("button", { name: "Settings", exact: true }).click();
    await sidebar(window).getByRole("button", { name: "Home", exact: true }).click();

    const followed = [
      `[address] ${fieldNotesId}`,
      `[address] ${notesAddress}`,
      "[address] settings",
      "[address] home",
    ];
    await expect.poll(() => addresses.slice(-followed.length)).toEqual(followed);
    const leading = addresses.slice(0, addresses.length - followed.length);
    expect(leading.every((line) => line === "[address] home")).toBe(true);
    expect(leading.length).toBeLessThanOrEqual(1);
    expect(addresses.filter((line) => line === `[address] ${fieldNotesId}`)).toEqual([`[address] ${fieldNotesId}`]);
  } finally {
    await app?.close();
  }
});

test("a new notebook opens on its own page, and its title is written there", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expect(window.getByRole("dialog", { name: "New notebook" })).toHaveCount(0);
    await expect(window.getByRole("dialog", { name: "Rename notebook" })).toHaveCount(0);
    await expect(shelfCovers(window)).toHaveText(["Field notes", "Sketchbook", "Curves and surfaces", "Styles", "New notebook"]);

    await window.getByRole("button", { name: "New notebook", exact: true }).click();
    await expect(window.getByRole("dialog", { name: "New notebook" })).toHaveCount(0);
    await expect(window.getByRole("dialog", { name: "Rename notebook" })).toHaveCount(0);
    const notebookTitle = window.getByRole("textbox", { name: "Notebook title", exact: true });
    await expect(notebookTitle).toHaveValue("");
    await expect(notebookTitle).toHaveAttribute("placeholder", "Untitled");
    await expect(openPages(window).getByRole("tab", { name: "Untitled", selected: true })).toHaveCount(1);
    await expect(openPages(window).getByRole("tab")).toHaveCount(1);
    await expect.poll(() => tocLabels(window)).toEqual(["Untitled"]);
    await expect(sidebar(window).locator("[data-row]")).toHaveCount(0);

    await notebookTitle.fill("Atlas");
    await expect(openPages(window).getByRole("tab", { name: "Atlas", selected: true })).toHaveCount(1);
    await expect.poll(() => tocLabels(window)).toEqual(["Atlas"]);
    await expect(sidebar(window).locator("[data-row]")).toHaveCount(0);

    await window.getByRole("button", { name: "New page", exact: true }).click();
    await expect(openPages(window).getByRole("tab", { name: "Untitled", selected: true })).toHaveCount(1);
    await expect.poll(() => tocLabels(window)).toEqual(["Atlas", "Untitled"]);

    await sidebar(window).getByRole("button", { name: "Home", exact: true }).click();
    await expect(shelfCovers(window)).toHaveText(["Field notes", "Sketchbook", "Curves and surfaces", "Styles", "Atlas", "New notebook"]);

    let createdId = "";
    await expect
      .poll(async () => {
        createdId = await extraNotebookId(folder);
        const meta = JSON.parse(await readFile(join(folder, createdId, "notebook.json"), "utf8")) as { title: string };
        return meta.title;
      })
      .toBe("Atlas");
    const pageDirs = (await readdir(join(folder, createdId), { withFileTypes: true })).filter((entry) => entry.isDirectory());
    expect(pageDirs).toHaveLength(1);

    await app.close();
    app = undefined;
    app = await launch(folder);
    const second = await app.firstWindow();
    await expect(shelfCovers(second)).toHaveText(["Field notes", "Sketchbook", "Curves and surfaces", "Styles", "Atlas", "New notebook"]);
    const meta = JSON.parse(await readFile(join(folder, createdId, "notebook.json"), "utf8")) as { title: string };
    expect(meta.title).toBe("Atlas");
    const kept = (await readdir(join(folder, createdId), { withFileTypes: true })).filter((entry) => entry.isDirectory());
    expect(kept).toHaveLength(1);
  } finally {
    await app?.close();
  }
});

test("a list mark follows its template and keeps the ink of the item", async () => {
  const folder = requireWorkspace();
  const bodyPath = join(folder, "styleN0tebook0ddddddd", "elementsPage0000eeeee", "body.json");
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.getByRole("button", { name: "Styles", exact: true }).click();
    await contents(window).getByRole("button", { name: "Elements", exact: true }).click();
    const clause = window.locator("li", { hasText: "The first clause." });
    await expect(clause).toBeVisible();
    const reading = await clause.evaluate((element) => {
      const mark = getComputedStyle(element, "::before");
      const text = getComputedStyle(element);
      const list = element.parentElement ? getComputedStyle(element.parentElement) : null;
      const margin = list ? Number.parseFloat(list.marginTop) : 0;
      const size = list ? Number.parseFloat(list.fontSize) : 0;
      return { content: mark.content, markColor: mark.color, textColor: text.color, margin, size };
    });
    expect(reading.content.replace(/^"|"$/g, "")).toBe("(i)");
    expect(reading.markColor).toBe(reading.textColor);
    expect(Math.abs(reading.margin - 0.8 * reading.size)).toBeLessThan(1);
    const addition = window.locator("li", { hasText: "Addition." });
    const continued = await addition.evaluate((element) => getComputedStyle(element, "::before").content);
    expect(continued.replace(/^"|"$/g, "")).toBe("P4.");
    await clause.scrollIntoViewIfNeeded();
    const list = clause.locator("xpath=..");
    const box = await clause.boundingBox();
    const listBox = await list.boundingBox();
    if (!box || !listBox) throw new Error("The list mark has no box.");
    await list.click({ position: { x: (box.x - listBox.x) / 2, y: box.y - listBox.y + Math.min(12, box.height / 2) } });
    const panel = window.getByTestId("list-panel");
    await expect(panel).toBeVisible();
    await panel.getByRole("textbox", { name: "List label", exact: true }).fill("Q1.");
    await panel.getByRole("textbox", { name: "List label", exact: true }).press("Escape");
    await expect.poll(async () => readFile(bodyPath, "utf8")).toContain('"Q1."');
    await app.close();
    app = await launch(folder);
    const again = await app.firstWindow();
    await again.getByRole("button", { name: "Styles", exact: true }).click();
    await contents(again).getByRole("button", { name: "Elements", exact: true }).click();
    const rewritten = again.locator("li", { hasText: "The first clause." });
    await expect(rewritten).toBeVisible();
    const next = await rewritten.evaluate((element) => getComputedStyle(element, "::before").content);
    expect(next.replace(/^"|"$/g, "")).toBe("Q1.");
  } finally {
    await app?.close();
  }
});

test("Settings holds the statements, environments, and macros of the folder", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await sidebar(window).getByRole("button", { name: "Settings", exact: true }).click();
    const tab = openPages(window).getByRole("tab", { name: "Settings" });
    await expect(tab).toBeVisible();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Statements", exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Lists", exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Environments", exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Macros", exact: true })).toBeVisible();
    await window.getByRole("button", { name: "Lists", exact: true }).click();
    await expect(window.getByText("(a) (b) (c)", { exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Reference color", exact: true })).toBeVisible();
    await window.getByRole("button", { name: "Environments", exact: true }).click();
    await expect(window.getByText("Proof", { exact: true })).toBeVisible();
    await window.getByRole("button", { name: "Macros", exact: true }).click();
    await expect(window.getByRole("button", { name: "New macro", exact: true })).toBeVisible();
    await window.getByRole("button", { name: "Statements", exact: true }).click();
    await expect(window.getByRole("button", { name: "Within", exact: true })).toHaveCount(0);
    await expect(window.getByRole("button", { name: "Theorem counter", exact: true })).toHaveText("Within the page");
    await expect(window.getByRole("button", { name: "Axiom counter", exact: true })).toHaveText("Through the book");
    await expect(
      window.getByText(
        "Theorem 1.2.1, Definition 1.2.2, Axiom 1, Notation 1.2.3, Proposition 1.2.4, Corollary 1.2.5, Lemma 1.2.6, Problem 1.2.7, Example 1.2.7.1, Note 1.2.7.2, Remark 1.2.7.3, Postulation 1.2.8, Solution 1",
        { exact: true },
      ),
    ).toBeVisible();
    await window.getByRole("button", { name: "Lemma counter", exact: true }).click();
    await window.getByRole("menuitemradio", { name: "Under the previous statement", exact: true }).click();
    await expect(
      window.getByText(
        "Theorem 1.2.1, Definition 1.2.2, Axiom 1, Notation 1.2.3, Proposition 1.2.4, Corollary 1.2.5, Lemma 1.2.5.1, Problem 1.2.6, Example 1.2.6.1, Note 1.2.6.2, Remark 1.2.6.3, Postulation 1.2.7, Solution 1",
        { exact: true },
      ),
    ).toBeVisible();
    await window.getByRole("textbox", { name: "Axiom word", exact: true }).fill("Postulate");
    await expect.poll(async () => readFile(join(folder, "settings.json"), "utf8")).toContain('"axiom": "Postulate"');
    await window.getByRole("button", { name: "New statement", exact: true }).click();
    await expect.poll(async () => readFile(join(folder, "settings.json"), "utf8")).toContain('"id": "statement"');
  } finally {
    await app?.close();
  }
});

test("deleting a notebook asks the same question from settings and from Home", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await productWindow(app);
    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await openNotebookActions(window);
    await window.getByRole("menuitem", { name: "Notebook settings", exact: true }).click();
    const deleteNotebook = window.getByRole("button", { name: "Delete notebook", exact: true });
    await expect(deleteNotebook).toBeVisible();
    const accent = await accentColor(window);
    expect(await deleteNotebook.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(accent);
    await deleteNotebook.click();
    const dialog = window.getByRole("dialog", { name: "Delete notebook" });
    await expect(dialog).toContainText("system trash");
    await expect(dialog.getByRole("textbox")).toHaveCount(0);
    const confirm = dialog.getByRole("button", { name: "Delete", exact: true });
    expect(await confirm.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(accent);
    await window.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await sidebar(window).getByRole("button", { name: "Home", exact: true }).click();
    await expect(window.getByRole("button", { name: "Sketchbook", exact: true })).toBeVisible();

    const cover = window.getByRole("listitem").filter({ has: window.getByRole("button", { name: "Sketchbook", exact: true }) });
    await cover.getByRole("button", { name: "Notebook actions", exact: true }).click();
    await window.getByRole("menuitem", { name: "Delete notebook", exact: true }).click();
    await expect(dialog).toContainText("leave this workspace");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(readdir(folder)).resolves.toContain(sketchbookId);

    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await openNotebookActions(window);
    await window.getByRole("menuitem", { name: "Notebook settings", exact: true }).click();
    await window.getByRole("button", { name: "Delete notebook", exact: true }).click();
    await confirmDeleteNotebook(window);
    await expect(window.getByRole("button", { name: "Sketchbook", exact: true })).toHaveCount(0);
    await expect(window.getByRole("button", { name: "Field notes", exact: true })).toBeVisible();
    await expect(readdir(folder)).resolves.not.toContain(sketchbookId);
  } finally {
    await app?.close();
  }
});

test("an empty notebook opens on its page", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await expect.poll(() => tocLabels(window)).toEqual(["Sketchbook", "Margins"]);
    const margins = window.locator(`[data-row="${marginsId}"]`);
    await margins.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete", exact: true }).click();
    await confirmDeletePage(window);
    await expect(margins).toHaveCount(0);

    await sidebar(window).getByRole("button", { name: "Home", exact: true }).click();
    await window.getByRole("button", { name: "Sketchbook", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Sketchbook");
    await expect(openPages(window).getByRole("tab", { name: "Sketchbook", selected: true })).toHaveCount(1);
    await expect(openPages(window).getByRole("tab", { name: "Untitled" })).toHaveCount(0);
    await expect.poll(() => tocLabels(window)).toEqual(["Sketchbook"]);
    await expect(sidebar(window).locator("[data-row]")).toHaveCount(0);
    await expect(window.getByRole("button", { name: "New page", exact: true })).toBeVisible();
    await expect(readdir(join(folder, sketchbookId))).resolves.not.toContain(marginsId);
  } finally {
    await app?.close();
  }
});

test("a formula in the page is previewed before it is written", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await openFieldNotes(window);
    await sidebar(window).getByText("Overview", { exact: true }).click();
    await window.locator(".ProseMirror").click();
    await window.keyboard.press("Meta+e");
    await expect(window.getByTestId("math-source")).toBeFocused();
    const body = fieldFile(folder, overviewId, "body.json");
    await expect.poll(async () => readFile(body, "utf8")).toContain('"inlineMath"');
    const latex = "z^{7}";
    await window.keyboard.type(latex);
    await expect(window.locator(".tiptap-mathematics-render mjx-container:not([display='true'])")).toBeVisible();
    await window.waitForTimeout(700);
    expect(await readFile(body, "utf8")).not.toContain(latex);
    await window.keyboard.press("Escape");
    await expect.poll(async () => readFile(body, "utf8")).toContain(`"latex": "${latex}"`);
  } finally {
    await app?.close();
  }
});

test("a page changed on disk is shown, and the editor does not write the old text back", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    // The icon is painted in a window that closes at once. The product window is the one that loads the renderer.
    const deadline = Date.now() + 10000;
    let window: Page | undefined;
    while (Date.now() < deadline) {
      window = app.windows().find((page) => !page.isClosed() && page.url().includes("index.html"));
      if (window !== undefined) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (window === undefined) window = await app.firstWindow();
    await window.getByRole("button", { name: "Field notes", exact: true }).click();
    const toc = sidebar(window).getByRole("tree", { name: "Table of contents" });
    await expect(toc.getByRole("button", { name: "Overview", exact: true })).toBeVisible();
    await toc.getByRole("button", { name: "Overview", exact: true }).click();
    await expect(window.locator(".ProseMirror")).toContainText("A short note.");
    const body = fieldFile(folder, overviewId, "body.json");
    const meta = fieldFile(folder, overviewId, "meta.json");
    const stored = JSON.parse(await readFile(body, "utf8")) as {
      doc: { content: { content?: { text?: string }[] }[] };
    };
    const paragraph = stored.doc.content[0];
    const text = paragraph?.content?.[0];
    if (text === undefined) throw new Error("Overview has no paragraph.");
    text.text = "From the workspace.";
    await writeFile(body, `${JSON.stringify(stored, null, 2)}\n`);
    const record = JSON.parse(await readFile(meta, "utf8")) as { title: string };
    record.title = "Overview from disk";
    await writeFile(meta, `${JSON.stringify(record, null, 2)}\n`);
    await expect(window.locator(".ProseMirror")).toContainText("From the workspace.");
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Overview from disk");
    await expect(sidebar(window).getByText("Overview from disk", { exact: true })).toBeVisible();
    await window.waitForTimeout(700);
    expect(await readFile(body, "utf8")).toContain("From the workspace.");
    expect(await readFile(meta, "utf8")).toContain("Overview from disk");
  } finally {
    await app?.close();
  }
});

test("Curves and surfaces numbers its pages", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.setViewportSize({ width: 1440, height: 1200 });
    await openCurvesCover(window);
    const toc = sidebar(window).getByRole("tree", { name: "Table of contents" });
    for (const title of ["Preface", "Historical note", "Bibliography"]) {
      await expect(toc.getByRole("button", { name: title, exact: true })).toHaveCount(1);
    }
    await expect(toc.getByRole("button", { name: "1.2 Curvature", exact: true })).toHaveCount(1);

    const header = window.locator("header");
    await sidebar(window).getByText("I Curves", { exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Curves");
    const eyebrow = header.getByText("Part I", { exact: true });
    await expect(eyebrow).toBeVisible();
    const ink = await eyebrow.evaluate((element) => {
      const style = getComputedStyle(element);
      const probe = document.createElement("span");
      probe.style.fontSize = "var(--scale-body)";
      probe.style.color = "var(--color-text-primary)";
      document.body.append(probe);
      const expected = getComputedStyle(probe);
      const read = {
        size: style.fontSize,
        color: style.color,
        expectedSize: expected.fontSize,
        expectedColor: expected.color,
      };
      probe.remove();
      return read;
    });
    expect(ink.size).toBe(ink.expectedSize);
    expect(ink.color).toBe(ink.expectedColor);

    await sidebar(window).getByText("1 Plane curves", { exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Plane curves");
    await expect(header.getByText("Chapter 1", { exact: true })).toBeVisible();

    await sidebar(window).getByText("1.1 Arc length", { exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Arc length");
    await expect(header.getByText("Section 1.1", { exact: true })).toBeVisible();

    await sidebar(window).getByText("Preface", { exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Preface");
    await expect(header.getByText(/^(Part|Chapter|Section|Appendix) /)).toHaveCount(0);
  } finally {
    await app?.close();
  }
});

test("an introduction is kept after a restart", async () => {
  const folder = requireWorkspace();
  const mark = "quoinmark";
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const first = await app.firstWindow();
    await first.setViewportSize({ width: 1440, height: 1200 });
    await openCurvesCover(first);
    const reading = first.locator(".ProseMirror");
    await reading.click();
    await first.keyboard.type(mark);
    await expect.poll(async () => readFile(curvesFile(folder, "intro.json"), "utf8")).toContain(mark);

    await app.close();
    app = undefined;
    app = await launch(folder);
    const second = await app.firstWindow();
    await second.setViewportSize({ width: 1440, height: 1200 });
    await openCurvesCover(second);
    await expect(second.locator(".ProseMirror")).toContainText(mark);
  } finally {
    await app?.close();
  }
});

test("notebook settings change which pages are numbered", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.setViewportSize({ width: 1440, height: 1200 });
    await openCurves(window);
    await openCurvesSettings(window);

    const numberPages = window.getByRole("checkbox", { name: "Number pages", exact: true });
    await expect(numberPages).toBeChecked();
    await expect(window.getByRole("button", { name: "Structure", exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Main matter begins at", exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Appendix begins at", exact: true })).toBeVisible();
    await expect(window.getByRole("button", { name: "Back matter begins at", exact: true })).toBeVisible();

    await numberPages.uncheck();
    await expectToc(window, curvesPlain);
    for (const title of ["Curves", "Plane curves", "Linear algebra"]) {
      await expect(contents(window).getByRole("button", { name: title, exact: true })).toHaveCount(1);
    }

    await numberPages.check();
    await expectToc(window, curvesNumbered);

    await window.getByRole("button", { name: "Appendix begins at", exact: true }).click();
    await chooseMenu(window, "None");
    await expectToc(window, curvesAppendix);
    await expect(contents(window).getByRole("button", { name: "5 Linear algebra", exact: true })).toHaveCount(1);
    await expect(contents(window).getByRole("button", { name: "5.1 Bilinear forms", exact: true })).toHaveCount(1);
    await expect
      .poll(async () => {
        const meta = JSON.parse(await readFile(curvesFile(folder, "notebook.json"), "utf8")) as {
          numbering: { appendixFrom: string | null };
        };
        return meta.numbering.appendixFrom;
      })
      .toBeNull();

    await app.close();
    app = undefined;
    app = await launch(folder);
    const second = await app.firstWindow();
    await second.setViewportSize({ width: 1440, height: 1200 });
    await second.getByRole("button", { name: "Curves and surfaces", exact: true }).click();
    await expect(second.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Curves and surfaces");
    await expectToc(second, curvesAppendix);

    const form = tocRow(second, "3 The first fundamental form");
    const actions = form.getByRole("button", { name: "Page actions", exact: true });
    await revealActions(actions, form);
    await actions.click();
    await chooseMenu(second, "Leave unnumbered");
    await expectToc(second, curvesFormLeft);
    await expect(contents(second).getByRole("button", { name: "3 Gaussian curvature", exact: true })).toHaveCount(1);
    await expect(contents(second).getByRole("button", { name: "4 Gaussian curvature", exact: true })).toHaveCount(0);
    await expect(contents(second).getByRole("button", { name: "Lengths and angles", exact: true })).toHaveCount(1);
    await expect(contents(second).getByRole("button", { name: "3.1 Lengths and angles", exact: true })).toHaveCount(0);
  } finally {
    await app?.close();
  }
});

test("a reference follows its statement through a move, a click, a paste, and a delete", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await window.setViewportSize({ width: 1440, height: 1200 });
    await window.getByRole("button", { name: "Field notes", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Notebook title", exact: true })).toHaveValue("Field notes");

    const ref = () => window.locator(`[data-statement-ref="${statementId}"]`);
    const head = () => window.getByTestId("statement-head");
    const axiom = () => window.locator(`[data-row="${axiomId}"]`);
    await window.locator(`[data-row="${overviewId}"]`).getByRole("button", { name: "Overview", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");
    await expect.poll(() => nodeText(ref())).toMatch(/^Theorem \S/);
    const drawn = await nodeText(ref());

    await axiom().getByRole("button", { name: /Axiom of Choice/ }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Axiom of Choice");
    await expect.poll(() => nodeText(head())).toBe(drawn);

    const notes = window.locator(`[data-row="${notesId}"]`);
    await axiom().dragTo(notes, {
      sourcePosition: { x: 48, y: 16 },
      targetPosition: { x: 48, y: 16 },
    });
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(fieldFile(folder, "sidebar.json"), "utf8")) as { items: SidebarNode[] };
        return sidebarParent(order.items, axiomId);
      })
      .toBe(notesId);
    const moved = await nodeText(head());
    const overviewButton = window.locator(`[data-row="${overviewId}"]`).getByRole("button", { name: "Overview", exact: true });
    await overviewButton.click();
    await overviewButton.click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");
    await expect.poll(() => nodeText(ref())).toBe(moved);

    await ref().click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Axiom of Choice");
    await expect(window.locator(`.ProseMirror-selectednode[data-statement-id="${statementId}"]`)).toBeVisible();
    await window.getByRole("button", { name: "Back", exact: true }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");

    await ref().click({ modifiers: ["Meta"] });
    await expect(openPages(window).getByRole("tab", { name: "Axiom of Choice", selected: true })).toHaveCount(1);
    await expect(openPages(window).getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "false");
    await expect(window.locator(`.ProseMirror-selectednode[data-statement-id="${statementId}"]`)).toBeVisible();

    await axiom().getByRole("button", { name: /Axiom of Choice/ }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Axiom of Choice");
    await window.locator("[data-statement] p").first().click();
    await window.getByRole("button", { name: "Move statement", exact: true }).click();
    await expect(window.locator(`.ProseMirror-selectednode[data-statement-id="${statementId}"]`)).toBeVisible();
    await window.keyboard.press("Meta+x");
    await expect(window.locator(`[data-statement-id="${statementId}"]`)).toHaveCount(0);
    const axiomBody = fieldFile(folder, axiomId, "body.json");
    await expect.poll(async () => readFile(axiomBody, "utf8")).not.toContain(statementId);

    await window.locator(`[data-row="${draftId}"]`).getByRole("button", { name: /Draft/ }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Draft");
    await window.locator(".ProseMirror p").first().click();
    await window.keyboard.press("Escape");
    await window.keyboard.press("Meta+v");
    const draftBody = fieldFile(folder, draftId, "body.json");
    await expect.poll(async () => readFile(draftBody, "utf8")).toContain(`"id": "${statementId}"`);
    await expect.poll(() => nodeText(head())).toMatch(/^Theorem \S/);
    const pasted = await nodeText(head());

    await openPages(window).getByRole("tab", { name: "Overview" }).click();
    await expect.poll(() => nodeText(ref())).toBe(pasted);

    const draft = window.locator(`[data-row="${draftId}"]`);
    const actions = draft.getByRole("button", { name: "Page actions" });
    await revealActions(actions, draft);
    await actions.click();
    await chooseMenu(window, "Delete");
    await confirmDeletePage(window);
    await expect(draft).toHaveCount(0);
    await openPages(window).getByRole("tab", { name: "Overview" }).click();
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Overview");
    await expect.poll(() => nodeText(ref())).toBe("??");
  } finally {
    await app?.close();
  }
});

test("an asset row opens from the applications that are installed", async () => {
  const folder = requireWorkspace();
  await mkdir(join(folder, "assets", "plates"), { recursive: true });
  const installed = await detectOpenApps(openPlatform(process.platform));
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    const assets = window.getByRole("list", { name: "Assets" });
    const plates = assets.getByRole("listitem").filter({ hasText: "plates" });
    await expect(plates.getByRole("button", { name: "plates", exact: true })).toBeVisible();
    await expect(window.getByRole("heading", { name: "Plates", exact: true })).toHaveCount(0);
    const current = installed[0];
    if (current !== undefined) {
      await expect(plates.getByRole("button", { name: `Open in ${current.label}`, exact: true })).toBeVisible();
    }
    await plates.getByRole("button", { name: "Open in", exact: true }).click();
    const pictures: string[] = [];
    for (const item of installed) {
      const row = window.getByRole("menuitemradio", { name: item.label, exact: true });
      await expect(row).toBeVisible();
      if (item.iconPath?.endsWith(".app")) {
        const src = await row.locator("img").getAttribute("src");
        expect(src).toMatch(/^data:image\/png/);
        if (src !== null) pictures.push(src);
      } else if (item.iconPath !== null) {
        await expect(row.locator("img")).toHaveAttribute("src", /^data:image\/png/);
      }
      if (item.id === installed[0]?.id) await expect(row).toHaveAttribute("aria-checked", "true");
    }
    expect(new Set(pictures).size).toBe(pictures.length);
    await expect(window.getByRole("menuitemradio", { name: "Copy path", exact: true })).toBeVisible();
    const absent = ["VS Code", "Terminal", "iTerm2", "Zed", "Xcode"].filter(
      (label) => !installed.some((item) => item.label === label),
    );
    for (const label of absent) {
      await expect(window.getByRole("menuitemradio", { name: label, exact: true })).toHaveCount(0);
    }

    await window.getByRole("menuitemradio", { name: "Copy path", exact: true }).click();
    const path = join(await realpath(folder), "assets", "plates");
    await expect.poll(() => app?.evaluate(({ clipboard }) => clipboard.readText())).toBe(path);

    const foot = sidebar(window);
    await expect(foot.getByText("Test workspace", { exact: true })).toBeVisible();
    if (current !== undefined) {
      await expect(foot.getByRole("button", { name: `Open in ${current.label}`, exact: true })).toBeVisible();
    }
    await foot.getByRole("button", { name: "Open in", exact: true }).click();
    if (current !== undefined) {
      await expect(window.getByRole("menuitemradio", { name: current.label, exact: true })).toHaveAttribute(
        "aria-checked",
        "true",
      );
    }
    await window.getByRole("menuitemradio", { name: "Copy path", exact: true }).click();
    await expect.poll(() => app?.evaluate(({ clipboard }) => clipboard.readText())).toBe(await realpath(folder));

    const assetChoice = installed[1];
    const workspaceChoice = installed[0];
    if (assetChoice !== undefined && workspaceChoice !== undefined && assetChoice.id !== workspaceChoice.id) {
      const dataDir = await app.evaluate(({ app }) => app.getPath("userData"));
      await writeFile(
        join(dataDir, "shell.json"),
        `${JSON.stringify({ openApp: assetChoice.id, openWorkspace: workspaceChoice.id }, null, 2)}\n`,
      );
      await window.reload();
      await expect(plates.getByRole("button", { name: `Open in ${assetChoice.label}`, exact: true })).toBeVisible();
      await expect(foot.getByRole("button", { name: `Open in ${workspaceChoice.label}`, exact: true })).toBeVisible();
    }
  } finally {
    await app?.close();
  }
});

test("a later launch opens the tabs in the order they were left", async () => {
  const folder = requireWorkspace();
  const dataDir = await mkdtemp(join(tmpdir(), "phereclus-electron-"));
  electronProfiles.push(dataDir);
  await writeFile(
    join(dataDir, "shell.json"),
    `${JSON.stringify({ workspace: folder, recent: [folder] }, null, 2)}\n`,
    "utf8",
  );
  await writeFile(
    join(dataDir, "reading.json"),
    `${JSON.stringify(
      {
        [folder]: {
          notebookId: fieldNotesId,
          pageId: draftId,
          collapsed: { [fieldNotesId]: [overviewId] },
          tabs: [
            { kind: "page", notebookId: fieldNotesId, pageId: notesId },
            { kind: "home" },
            { kind: "page", notebookId: fieldNotesId, pageId: draftId },
          ],
          active: 2,
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  const env = shellEnv(folder);
  delete env.PHERECLUS_WORKSPACE;
  let app: ElectronApplication | undefined;
  try {
    app = await electron.launch({
      executablePath: electronPath,
      cwd: editorRoot,
      args: [`--user-data-dir=${dataDir}`, mainFile],
      env,
    });
    const window = await productWindow(app);
    await expect.poll(() => tabTitles(window)).toEqual(["Notes", "Home", "Draft"]);
    await expect(openPages(window).getByRole("tab", { name: "Draft" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Draft");
    const overview = window.locator(`[data-row="${overviewId}"]`);
    await expect(overview.getByRole("button", { name: "Expand", exact: true })).toHaveCount(1);
    await expect(window.locator(`[data-row="${draftId}"]`)).toHaveCount(0);
  } finally {
    await app?.close();
  }
});

test("a later launch opens the page last read and the rows that were closed", async () => {
  const folder = requireWorkspace();
  const dataDir = await mkdtemp(join(tmpdir(), "phereclus-electron-"));
  electronProfiles.push(dataDir);
  await writeFile(
    join(dataDir, "shell.json"),
    `${JSON.stringify({ workspace: folder, recent: [folder] }, null, 2)}\n`,
    "utf8",
  );
  await writeFile(
    join(dataDir, "reading.json"),
    `${JSON.stringify(
      {
        [folder]: {
          notebookId: fieldNotesId,
          pageId: draftId,
          collapsed: { [fieldNotesId]: [overviewId] },
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  const env = shellEnv(folder);
  delete env.PHERECLUS_WORKSPACE;
  let app: ElectronApplication | undefined;
  try {
    app = await electron.launch({
      executablePath: electronPath,
      cwd: editorRoot,
      args: [`--user-data-dir=${dataDir}`, mainFile],
      env,
    });
    const window = await productWindow(app);
    await expect(openPages(window).getByRole("tab", { name: "Draft", selected: true })).toHaveCount(1);
    const overview = window.locator(`[data-row="${overviewId}"]`);
    await expect(overview.getByRole("button", { name: "Expand", exact: true })).toHaveCount(1);
    await expect(window.locator(`[data-row="${draftId}"]`)).toHaveCount(0);
    await expect(window.locator(`[data-row="${notesId}"]`)).toHaveCount(1);
  } finally {
    await app?.close();
  }
});
