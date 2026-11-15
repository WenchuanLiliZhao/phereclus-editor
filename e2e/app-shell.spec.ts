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

test("a page click stays in the current tab, and command-click opens a tab", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expectLibrary(window);
    const back = window.getByRole("button", { name: "Back", exact: true });
    const forward = window.getByRole("button", { name: "Forward", exact: true });
    await expect(back).toBeDisabled();
    await expect(forward).toBeDisabled();

    await pages(window).getByText("Home", { exact: true }).click();
    await expect(openPages(window).getByRole("tab")).toHaveCount(1);
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Home");
    await expect(back).toBeDisabled();

    await pages(window).getByText("Draft", { exact: true }).click();
    await expect(openPages(window).getByRole("tab")).toHaveCount(1);
    await expect(openPages(window).getByRole("tab", { name: "Draft" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Draft");

    await back.click();
    await expect(openPages(window).getByRole("tab", { name: "Home" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Home");
    await expect(forward).toBeEnabled();

    await forward.click();
    await expect(openPages(window).getByRole("tab", { name: "Draft" })).toHaveAttribute("aria-selected", "true");
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Draft");

    await pages(window).getByText("Notes", { exact: true }).click({ modifiers: ["Meta"] });
    await expect(openPages(window).getByRole("tab")).toHaveCount(2);
    await expect(openPages(window).getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
    await expect(openPages(window).getByRole("tab", { name: "Draft" })).toHaveAttribute("aria-selected", "false");
    await expect(back).toBeDisabled();

    await openPages(window).getByRole("tab", { name: "Draft" }).click();
    await expect(back).toBeEnabled();
    await back.click();
    await expect(window.getByRole("textbox", { name: "Title" })).toHaveValue("Home");
    await expect(openPages(window).getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "false");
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
    await home.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Add page" }).click();
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(join(folder, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.find((item) => item.id === homeId)?.children.length ?? 0;
      })
      .toBe(2);
    const homeOrder = JSON.parse(await readFile(join(folder, "sidebar.json"), "utf8")) as {
      items: { id: string; children: { id: string }[] }[];
    };
    const homeItem = homeOrder.items.find((item) => item.id === homeId);
    expect(homeItem?.children).toHaveLength(2);
    expect(homeItem?.children[0]?.id).toBe("draftPage0yyyyyyyyyyy");

    const notes = window.locator(`[data-row="${notesId}"]`);
    const homeBox = await home.boundingBox();
    if (homeBox === null) {
      throw new Error("The home row has no box.");
    }
    await window.mouse.click(homeBox.x + 48, homeBox.y + 2);
    await expect(openPages(window).getByRole("tab", { name: "Home" })).toBeVisible();
    await notes.dragTo(home, {
      sourcePosition: { x: 48, y: 16 },
      targetPosition: { x: 48, y: 16 },
    });
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(join(folder, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.find((item) => item.id === homeId)?.children.some((child) => child.id === notesId);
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
    await expectLibrary(window);
    const home = window.locator(`[data-row="${homeId}"]`);
    const notes = window.locator(`[data-row="${notesId}"]`);
    await notes.dragTo(home, {
      sourcePosition: { x: 48, y: 16 },
      targetPosition: { x: 48, y: 4 },
    });
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(join(folder, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.map((item) => item.id);
      })
      .toEqual([notesId, homeId]);
    const order = JSON.parse(await readFile(join(folder, "sidebar.json"), "utf8")) as {
      items: { id: string; children: { id: string }[] }[];
    };
    expect(order.items.find((item) => item.id === homeId)?.children.map((child) => child.id)).toEqual([
      "draftPage0yyyyyyyyyyy",
    ]);
  } finally {
    await app?.close();
  }
});

test("editing the title writes the metadata and survives a restart", async () => {
  const folder = requireWorkspace();
  const before = JSON.parse(await readFile(join(folder, homeId, "meta.json"), "utf8")) as {
    title: string;
    created: string;
    updated: string;
  };
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expectLibrary(window);
    await pages(window).getByText("Home", { exact: true }).click();
    const title = window.getByRole("textbox", { name: "Title" });
    await expect(title).toHaveValue("Home");
    await title.fill("Renamed");
    await expect
      .poll(async () => {
        const meta = JSON.parse(await readFile(join(folder, homeId, "meta.json"), "utf8")) as {
          title: string;
        };
        return meta.title;
      })
      .toBe("Renamed");
    const meta = JSON.parse(await readFile(join(folder, homeId, "meta.json"), "utf8")) as {
      created: string;
      updated: string;
    };
    expect(meta.created).toBe(before.created);
    expect(meta.updated).not.toBe(before.updated);
    await expect(openPages(window).getByRole("tab", { name: "Renamed" })).toBeVisible();
    await expect(pages(window).getByText("Renamed", { exact: true })).toBeVisible();

    await app.close();
    app = undefined;
    app = await launch(folder);
    const second = await app.firstWindow();
    await expect(pages(second).getByText("Renamed", { exact: true })).toBeVisible();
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
    await expectLibrary(window);
    await pages(window).getByText("Home", { exact: true }).click();
    await window.locator(".ProseMirror").click();
    await window.keyboard.type("Hello");
    await expect.poll(async () => readFile(join(folder, homeId, "body.json"), "utf8")).toContain("Hello");
  } finally {
    await app?.close();
  }
});

test("the page menu copies the id and moves the page to the trash", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expectLibrary(window);
    const notes = window.locator(`[data-row="${notesId}"]`);
    await notes.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Copy page id" }).click();
    await expect.poll(() => app?.evaluate(({ clipboard }) => clipboard.readText())).toBe(notesId);
    await notes.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Move to trash" }).click();
    await expect(notes).toHaveCount(0);
    await expect.poll(() => readFile(join(folder, notesId, "meta.json"), "utf8")).toContain("Notes");
    await expect.poll(() => readFile(join(folder, "trash.json"), "utf8")).toContain(notesId);
    await expect(pages(window).getByText("Home", { exact: true })).toBeVisible();
    await expect(pages(window).getByText("Draft", { exact: true })).toBeVisible();

    const list = window.locator("[data-shell] main");
    await pages(window).getByRole("button", { name: "Trash", exact: true }).click();
    await list.getByRole("button", { name: "Notes", exact: true }).click();
    await expect(window.getByText("This page is in the trash.")).toBeVisible();
    await window.getByRole("button", { name: "Put back", exact: true }).click();
    await expect(window.getByText("This page is in the trash.")).toHaveCount(0);
    await expect(notes).toBeVisible();
  } finally {
    await app?.close();
  }
});

test("permanent delete removes a page only from the confirm control", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expectLibrary(window);
    const home = window.locator(`[data-row="${homeId}"]`);
    await home.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Add page" }).click();
    await expect
      .poll(async () => {
        const order = JSON.parse(await readFile(join(folder, "sidebar.json"), "utf8")) as {
          items: { id: string; children: { id: string }[] }[];
        };
        return order.items.find((item) => item.id === homeId)?.children.length ?? 0;
      })
      .toBe(2);
    const homeOrder = JSON.parse(await readFile(join(folder, "sidebar.json"), "utf8")) as {
      items: { id: string; children: { id: string }[] }[];
    };
    const createdId = homeOrder.items
      .find((item) => item.id === homeId)
      ?.children.find((child) => child.id !== "draftPage0yyyyyyyyyyy")?.id;
    if (createdId === undefined) {
      throw new Error("The new page was not listed.");
    }

    const created = window.locator(`[data-row="${createdId}"]`);
    await created.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Move to trash" }).click();
    await expect(created).toHaveCount(0);

    const list = window.locator("[data-shell] main");
    const dialog = window.getByRole("dialog", { name: "Delete page" });
    await pages(window).getByRole("button", { name: "Trash", exact: true }).click();
    await list.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete permanently" }).click();
    await expect(dialog).toBeVisible();
    await window.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(await readFile(join(folder, createdId, "meta.json"), "utf8")).toContain("{");

    await list.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete permanently" }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(await readFile(join(folder, createdId, "meta.json"), "utf8")).toContain("{");

    await list.getByRole("button", { name: "Page actions" }).click();
    await window.getByRole("menuitem", { name: "Delete permanently" }).click();
    await dialog.getByRole("button", { name: "Delete permanently", exact: true }).click();
    await expect
      .poll(async () => {
        try {
          await readFile(join(folder, createdId, "meta.json"), "utf8");
          return true;
        } catch {
          return false;
        }
      })
      .toBe(false);
    await expect(pages(window).getByText("Home", { exact: true })).toBeVisible();
    await expect(pages(window).getByText("Draft", { exact: true })).toBeVisible();
    await expect(pages(window).getByText("Notes", { exact: true })).toBeVisible();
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
    await expectLibrary(window);
    await window.evaluate(() => document.fonts.ready.then(() => undefined));
    const columns = await pages(window).evaluate((aside, ids) => {
      const icon = (node: Element | null) => node?.querySelector("svg")?.getBoundingClientRect().left ?? Number.NaN;
      const wordBox = (node: Element | null) => {
        if (!(node instanceof HTMLElement)) return Number.NaN;
        return node.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(node).paddingLeft);
      };
      const byText = (selector: string, text: string, root: Element = aside) =>
        [...root.querySelectorAll(selector)].find((node) => node.textContent?.trim() === text) ?? null;
      const openFolder = byText("button", "Open folder");
      const openWord = openFolder ? byText("span", "Open folder", openFolder) : null;
      const label = byText("p", "Pages");
      const library = byText("span", "Library");
      const home = aside.querySelector(`[data-row="${ids.home}"]`);
      const draft = aside.querySelector(`[data-row="${ids.draft}"]`);
      const homeWord = home ? byText("button", "Home", home) : null;
      return {
        label: wordBox(label) - icon(openFolder),
        row: icon(home) - icon(openFolder),
        word: wordBox(openWord) - wordBox(homeWord),
        nested: icon(draft) - wordBox(homeWord),
        foot: wordBox(library) - wordBox(label),
      };
    }, { home: homeId, draft: "draftPage0yyyyyyyyyyy" });
    for (const [name, value] of Object.entries(columns)) {
      expect(Math.abs(value), name).toBeLessThanOrEqual(0.5);
    }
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
    await expectLibrary(window);
    const home = window.locator(`[data-row="${homeId}"]`);
    const mark = home.getByRole("button", { name: "Page actions" });
    const opacity = () => mark.evaluate((element) => getComputedStyle(element).opacity);
    const main = await window.locator("[data-shell] main").boundingBox();
    if (main === null) {
      throw new Error("The page has no box.");
    }
    await window.mouse.move(main.x + main.width / 2, main.y + main.height / 2);
    await expect.poll(opacity).toBe("0");
    await home.hover();
    await expect.poll(opacity).toBe("1");

    const menu = window.getByRole("menu");
    await mark.click();
    await expect(menu).toBeVisible();
    const fromMark = await menu.getByRole("menuitem").allTextContents();
    expect(fromMark).toEqual(["Add page", "Move to trash", "Copy page id"]);
    await window.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    const word = home.getByRole("button", { name: "Home", exact: true });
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
    await expect(openPages(window).getByRole("tab", { name: "Home" })).toHaveCount(0);
  } finally {
    await app?.close();
  }
});

test("a trashed page stays in its place when it is dragged", async () => {
  const folder = requireWorkspace();
  let app: ElectronApplication | undefined;
  try {
    app = await launch(folder);
    const window = await app.firstWindow();
    await expectLibrary(window);
    for (const id of [notesId, homeId]) {
      const row = window.locator(`[data-row="${id}"]`);
      await row.getByRole("button", { name: "Page actions" }).click();
      await window.getByRole("menuitem", { name: "Move to trash" }).click();
      await expect(row).toHaveCount(0);
    }
    await pages(window).getByRole("button", { name: "Trash", exact: true }).click();
    const list = window.locator("[data-shell] main").getByRole("list", { name: "Trash" });
    const rows = list.getByRole("listitem");
    await expect(rows).toHaveCount(3);
    expect(await list.getByRole("tree").count()).toBe(0);
    expect(await rows.first().evaluate((element) => getComputedStyle(element).cursor)).not.toBe("grab");

    const order = async () => (await rows.allTextContents()).map((text) => text.trim());
    const before = await order();
    const trashBefore = await readFile(join(folder, "trash.json"), "utf8");
    const first = await rows.first().boundingBox();
    const last = await rows.last().boundingBox();
    if (first === null || last === null) {
      throw new Error("A trash row has no box.");
    }
    await window.mouse.move(first.x + first.width / 3, first.y + first.height / 2);
    await window.mouse.down();
    await window.mouse.move(last.x + last.width / 3, last.y + last.height, { steps: 10 });
    await window.mouse.up();
    expect(await order()).toEqual(before);
    expect(await readFile(join(folder, "trash.json"), "utf8")).toBe(trashBefore);

    await rows.first().click({ button: "right" });
    expect(await window.getByRole("menu").getByRole("menuitem").allTextContents()).toEqual([
      "Put back",
      "Delete permanently",
    ]);
    await window.keyboard.press("Escape");
  } finally {
    await app?.close();
  }
});
