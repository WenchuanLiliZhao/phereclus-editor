/**
 * A change on disk that this process did not write, and a write refused when the file has changed.
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { STALE_FILE, type DiskNotice } from "../contract.ts";
import { newBody } from "./body.ts";
import { commitText, forgetObserved, noticeOf, readNoted, watchWorkspace } from "./disk.ts";
import { createNotebook } from "./notebook-store.ts";
import { createPage, readBody, writeBody } from "./node-store.ts";

const made: string[] = [];

async function scratch(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "phereclus-disk-"));
  made.push(root);
  return root;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

afterEach(async () => {
  forgetObserved();
  await Promise.all(made.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("noticeOf", () => {
  const notebook = "a".repeat(21);
  const page = "b".repeat(21);
  const src = "c".repeat(21);

  test("names the files the window shows, and skips a temporary file", () => {
    expect(noticeOf("settings.json")).toEqual({ kind: "settings" });
    expect(noticeOf(".phereclus/workspace.json")).toEqual({ kind: "workspace" });
    expect(noticeOf("assets/lean")).toEqual({ kind: "assets" });
    expect(noticeOf(`${notebook}/notebook.json`)).toEqual({ kind: "notebook", notebookId: notebook });
    expect(noticeOf(`${notebook}/intro.json`)).toEqual({ kind: "intro", notebookId: notebook });
    expect(noticeOf(`${notebook}/sidebar.json`)).toEqual({ kind: "tree", notebookId: notebook });
    expect(noticeOf(`${notebook}/${page}/body.json`)).toEqual({ kind: "page", notebookId: notebook, pageId: page });
    expect(noticeOf(`${notebook}/${page}/figures/${src}/index.tsx`)).toEqual({
      kind: "figure",
      notebookId: notebook,
      pageId: page,
      src,
    });
    expect(noticeOf(`${notebook}/${page}/body.json.tmp-0123456789abcdef`)).toBeNull();
    expect(noticeOf(".agents/skills/phereclus/page/SKILL.md")).toBeNull();
    expect(noticeOf(".git/HEAD")).toBeNull();
  });
});

describe("commitText", () => {
  test("refuses a body that changed after it was read, and leaves the new text", async () => {
    const root = await scratch();
    const { id } = await createNotebook(root, new Date(), "Notes");
    const notebook = join(root, id);
    const page = await createPage(notebook, null, new Date());
    await readBody(notebook, page.id);
    const body = join(notebook, page.id, "body.json");
    const outside = `${JSON.stringify({
      version: 1,
      doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "From the workspace." }] }] },
    })}\n`;
    await writeFile(body, outside);
    await expect(writeBody(notebook, page.id, newBody())).rejects.toThrow(STALE_FILE);
    expect(await readFile(body, "utf8")).toBe(outside);
  });

  test("writes a body that still matches the text last read", async () => {
    const root = await scratch();
    const { id } = await createNotebook(root, new Date(), "Notes");
    const notebook = join(root, id);
    const page = await createPage(notebook, null, new Date());
    await readBody(notebook, page.id);
    const written = await writeBody(notebook, page.id, newBody());
    expect(written.title).toBe("");
    const text = await readNoted(join(notebook, page.id, "body.json"));
    await commitText(join(notebook, page.id, "body.json"), text);
    expect(await readFile(join(notebook, page.id, "body.json"), "utf8")).toBe(text);
  });
});

describe("watchWorkspace", () => {
  test("reports an external edit and stays quiet for a write it committed", async () => {
    const root = await scratch();
    const { id } = await createNotebook(root, new Date(), "Notes");
    const notebook = join(root, id);
    const page = await createPage(notebook, null, new Date());
    const body = join(notebook, page.id, "body.json");
    const notices: DiskNotice[] = [];
    const stop = watchWorkspace(root, (next) => {
      notices.push(...next);
    });
    try {
      const started = Date.now();
      let mark = 0;
      while (!notices.some((notice) => notice.kind === "page") && Date.now() - started < 3000) {
        mark += 1;
        await writeFile(body, `{"version":1,"doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Outside ${mark}"}]}]}}\n`);
        await delay(100);
      }
      expect(notices.some((notice) => notice.kind === "page")).toBe(true);
      notices.splice(0, notices.length);
      await readNoted(body);
      await commitText(
        body,
        `{"version":1,"doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Kept"}]}]}}\n`,
      );
      await delay(400);
      expect(notices.some((notice) => notice.kind === "page")).toBe(false);
    } finally {
      stop();
    }
  });
});
