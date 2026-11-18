/**
 * The committed Curves and surfaces notebook, read back through numbering.
 * The formatted number of each page is the sample the window is expected to show.
 */

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { numberTree, styleOf } from "../../src/numbering/index.ts";
import type { NumberNode } from "../../src/numbering/index.ts";
import { NOTEBOOK_FILE, SIDEBAR_FILE, type SidebarItem } from "../contract.ts";
import { parseNotebook } from "./notebook.ts";
import { parseSidebar } from "./sidebar.ts";

const notebookId = "curveN0tebook0ccccccc";
const notebookDir = join(dirname(fileURLToPath(import.meta.url)), "../../test-workspace", notebookId);

function nodesOf(items: readonly SidebarItem[]): NumberNode[] {
  return items.map((item) => ({ id: item.id, children: nodesOf(item.children) }));
}

describe("Curves and surfaces", () => {
  test("numbers each page as a book with parts", async () => {
    const meta = parseNotebook(await readFile(join(notebookDir, NOTEBOOK_FILE), "utf8"));
    const sidebar = parseSidebar(await readFile(join(notebookDir, SIDEBAR_FILE), "utf8"));
    if (sidebar === null) throw new Error("Invalid sidebar.");
    expect(meta.style).toBe("mathematics");
    expect(meta.numbering.enabled).toBe(true);

    const style = styleOf(meta.style);
    const numbers = numberTree(nodesOf(sidebar.items), meta.numbering);
    const label = (id: string): string | null => {
      const number = numbers.get(id);
      expect(number).not.toBeUndefined();
      if (number === null || number === undefined) return null;
      return style.formatNumber(number, meta.numbering.join);
    };

    expect(label("preface0Page0aaaaaaaa")).toBeNull();
    expect(label("curves0Page00bbbbbbbb")).toBe("I");
    expect(label("planeCurve0Page0ccccc")).toBe("I.1");
    expect(label("arcLength0Page0dddddd")).toBe("I.1.1");
    expect(label("curvature0Page0eeeeee")).toBe("I.1.2");
    expect(label("histNote00Page0ffffff")).toBeNull();
    expect(label("spaceCurve0Page0ggggg")).toBe("I.2");
    expect(label("torsion0Page000hhhhhh")).toBe("I.2.1");
    expect(label("surfaces0Page00iiiiii")).toBe("II");
    expect(label("firstForm0Page0jjjjjj")).toBe("II.1");
    expect(label("lengths0Page000kkkkkk")).toBe("II.1.1");
    expect(label("area0Page0000000lllll")).toBe("II.1.2");
    expect(label("gaussian0Page00mmmmmm")).toBe("II.2");
    expect(label("linearAlg0Page0nnnnnn")).toBe("A");
    expect(label("bilinear0Page0ooooooo")).toBe("A.1");
    expect(label("bibliog0Page0000ppppp")).toBeNull();
  });
});
