/**
 * The reference menu's rows, and the steps that insert a choice.
 * One undo restores the at sign, or the slash, that the choice replaced.
 * A page follows the sidebar, and a page reference is inserted as a statement reference is.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import type { PageTarget, PageTargets } from "../../../blocks/page-ref/targets.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { atRange, slashRange } from "../insert/triggers.ts";
import {
  mentionInsertion,
  orderedPages,
  orderedStatements,
  pageInsertion,
  referenceInsertion,
  slashDeletion,
} from "./menu.ts";
import type { StatementTarget, StatementTargets } from "../statement/index.ts";

function editorWith(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({ element, extensions: tiptapExtensions({ nodeViews: true }), content });
}

function marked(
  id: string,
  pageId: string,
  fields: Partial<Pick<StatementTarget, "numeral" | "nameText" | "aliases" | "pageTitle" | "kind">> = {},
): StatementTarget {
  return {
    id,
    kind: fields.kind ?? "theorem",
    numeral: fields.numeral ?? "",
    name: [],
    nameText: fields.nameText ?? "",
    aliases: fields.aliases ?? [],
    pageId,
    pageTitle: fields.pageTitle ?? "",
  };
}

function ids(targets: StatementTargets, pageId: string, query: string): string[] {
  return orderedStatements(targets, pageId, query).map((target) => target.id);
}

describe("reference rows", () => {
  test("every word must occur, without regard to case, in the name, an alias, the page title, or the head", () => {
    const mean = marked("mean", "page", { nameText: "Mean value theorem", pageTitle: "Page" });
    const alias = marked("alias", "page", { nameText: "Foreign", aliases: ["Abroad"], pageTitle: "Page" });
    const titled = marked("titled", "page", { nameText: "Cauchy", pageTitle: "Other" });
    const plain = marked("plain", "page", { nameText: "Cauchy", pageTitle: "Page" });
    const split = marked("split", "other", { nameText: "Mean", pageTitle: "Curves" });
    const targets = new Map<string, StatementTarget>([
      ["mean", mean],
      ["alias", alias],
      ["titled", titled],
      ["plain", plain],
      ["split", split],
    ]);

    expect(ids(targets, "page", "mean value")).toEqual(["mean"]);
    expect(ids(targets, "page", "abroad")).toEqual(["alias"]);
    expect(ids(targets, "page", "other")).toEqual(["titled"]);
    expect(ids(targets, "page", "missing")).toEqual([]);
    expect(ids(targets, "page", "mean curves")).toEqual(["split"]);
    expect(ids(targets, "page", "mean absent")).toEqual([]);
  });

  test("the open page comes first, in book order, and the list stops at thirty", () => {
    const targets = new Map<string, StatementTarget>();
    targets.set("other-a", marked("other-a", "other"));
    targets.set("page-b", marked("page-b", "page"));
    targets.set("other-c", marked("other-c", "other"));
    targets.set("page-d", marked("page-d", "page"));
    expect(ids(targets, "page", "")).toEqual(["page-b", "page-d", "other-a", "other-c"]);
    expect(ids(targets, "", "")).toEqual(["other-a", "page-b", "other-c", "page-d"]);

    const many = new Map<string, StatementTarget>();
    for (let index = 0; index < 30; index += 1) many.set(`o${index}`, marked(`o${index}`, "other"));
    many.set("open", marked("open", "page"));
    const capped = ids(many, "page", "");
    expect(capped).toHaveLength(30);
    expect(capped[0]).toBe("open");
    expect(capped).not.toContain("o29");
  });
});

describe("reference insertion", () => {
  test("one undo restores the at sign and the text before it", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See @" }] }],
    });
    editor.commands.setTextSelection(6);
    const range = atRange(editor.state);
    const tr = referenceInsertion(editor.state, "lab-foreign", range, false);
    expect(tr).not.toBeNull();
    editor.view.dispatch(tr!);
    expect(editor.state.doc.textContent).toBe("See ");
    let refPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "statementRef") {
        refPos = pos;
        expect(node.attrs).toMatchObject({ target: "lab-foreign", form: "full" });
      }
    });
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.state.selection.from).toBe(refPos + 1);
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("See @");
    editor.destroy();
  });

  test("one undo restores a slash that the reference replaced", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    editor.commands.setTextSelection(1);
    editor.view.dispatch(editor.state.tr.insertText("\\"));
    const range = slashRange(editor.state);
    expect(range).not.toBeNull();
    editor.view.dispatch(slashDeletion(editor.state, range!));
    expect(editor.state.doc.textContent).toBe("");
    const tr = referenceInsertion(editor.state, "t", null, true);
    expect(tr).not.toBeNull();
    editor.view.dispatch(tr!);
    expect(JSON.stringify(editor.getJSON())).toContain('"type":"statementRef"');
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("\\");
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("");
    editor.destroy();
  });

  test("one undo restores the at sign a mention replaced", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    editor.commands.setTextSelection(1);
    editor.view.dispatch(editor.state.tr.insertText("@"));
    const range = atRange(editor.state);
    expect(range).not.toBeNull();
    const tr = mentionInsertion(editor.state, "@issue", range!);
    expect(tr).not.toBeNull();
    editor.view.dispatch(tr!);
    expect(JSON.stringify(editor.getJSON())).toContain('"type":"mention"');
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("@");
    editor.destroy();
  });
});

function pageOf(
  id: string,
  fields: Partial<Pick<PageTarget, "title" | "word" | "numeral">> = {},
): PageTarget {
  return {
    id,
    title: fields.title ?? "",
    word: fields.word ?? "",
    numeral: fields.numeral ?? "",
  };
}

function pageIds(targets: PageTargets, query: string): string[] {
  return orderedPages(targets, query).map((target) => target.id);
}

describe("page rows", () => {
  test("every word must occur, without regard to case, in the head or the title, and the sidebar order is kept", () => {
    const preface = pageOf("preface", { title: "Preface" });
    const curves = pageOf("curves", { title: "Curves", word: "Chapter", numeral: "2" });
    const note = pageOf("note", { title: "Historical note", word: "Chapter", numeral: "3" });
    const plain = pageOf("plain", { title: "Sets", word: "Section", numeral: "1.1" });
    const targets = new Map<string, PageTarget>([
      ["preface", preface],
      ["curves", curves],
      ["note", note],
      ["plain", plain],
    ]);

    expect(pageIds(targets, "")).toEqual(["preface", "curves", "note", "plain"]);
    expect(pageIds(targets, "chapter")).toEqual(["curves", "note"]);
    expect(pageIds(targets, "CHAPTER")).toEqual(["curves", "note"]);
    expect(pageIds(targets, "CURVES")).toEqual(["curves"]);
    expect(pageIds(targets, "historical")).toEqual(["note"]);
    expect(pageIds(targets, "preface")).toEqual(["preface"]);
    expect(pageIds(targets, "chapter curves")).toEqual(["curves"]);
    expect(pageIds(targets, "chapter 2")).toEqual(["curves"]);
    expect(pageIds(targets, "1.1")).toEqual(["plain"]);
    expect(pageIds(targets, "chapter preface")).toEqual([]);
    expect(pageIds(targets, "missing")).toEqual([]);
  });

  test("the list stops at thirty and a page that does not match does not take a place", () => {
    const many = new Map<string, PageTarget>();
    for (let index = 0; index < 31; index += 1) many.set(`p${index}`, pageOf(`p${index}`, { title: `Page ${index}` }));
    many.set("late", pageOf("late", { title: "Page late" }));
    const capped = pageIds(many, "");
    expect(capped).toHaveLength(30);
    expect(capped[0]).toBe("p0");
    expect(capped[29]).toBe("p29");
    expect(capped).not.toContain("p30");
    expect(capped).not.toContain("late");

    const gap = new Map<string, PageTarget>();
    for (let index = 0; index < 29; index += 1) gap.set(`k${index}`, pageOf(`k${index}`, { title: "Kept" }));
    gap.set("gap", pageOf("gap", { title: "Other" }));
    gap.set("last", pageOf("last", { title: "Kept" }));
    gap.set("overflow", pageOf("overflow", { title: "Kept" }));
    const filtered = pageIds(gap, "kept");
    expect(filtered).toHaveLength(30);
    expect(filtered[0]).toBe("k0");
    expect(filtered[28]).toBe("k28");
    expect(filtered[29]).toBe("last");
    expect(filtered).not.toContain("gap");
    expect(filtered).not.toContain("overflow");
  });
});

describe("page insertion", () => {
  test("one undo restores the at sign and the text before it", () => {
    const editor = editorWith({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "See @" }] }],
    });
    editor.commands.setTextSelection(6);
    const range = atRange(editor.state);
    const tr = pageInsertion(editor.state, "lab-chapter", range, false);
    expect(tr).not.toBeNull();
    editor.view.dispatch(tr!);
    expect(editor.state.doc.textContent).toBe("See ");
    let refPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "pageRef") {
        refPos = pos;
        expect(node.attrs).toMatchObject({ target: "lab-chapter", form: "full" });
      }
    });
    expect(refPos).toBeGreaterThan(0);
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.state.selection.from).toBe(refPos + 1);
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("See @");
    editor.destroy();
  });

  test("one undo restores a slash that the page reference replaced", () => {
    const editor = editorWith({ type: "doc", content: [{ type: "paragraph" }] });
    editor.commands.setTextSelection(1);
    editor.view.dispatch(editor.state.tr.insertText("\\"));
    const range = slashRange(editor.state);
    expect(range).not.toBeNull();
    editor.view.dispatch(slashDeletion(editor.state, range!));
    expect(editor.state.doc.textContent).toBe("");
    const tr = pageInsertion(editor.state, "lab-chapter", null, true);
    expect(tr).not.toBeNull();
    editor.view.dispatch(tr!);
    expect(JSON.stringify(editor.getJSON())).toContain('"type":"pageRef"');
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("\\");
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("");
    editor.destroy();
  });
});
