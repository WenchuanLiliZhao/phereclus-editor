/**
 * The reference menu's rows, and the steps that insert a choice.
 * One undo restores the at sign, or the slash, that the choice replaced.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { tiptapExtensions } from "../schema/index.ts";
import { atRange, slashRange } from "../insert/triggers.ts";
import { mentionInsertion, orderedStatements, referenceInsertion, slashDeletion } from "./menu.ts";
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
    editor.view.dispatch(editor.state.tr.insertText("/"));
    const range = slashRange(editor.state);
    expect(range).not.toBeNull();
    editor.view.dispatch(slashDeletion(editor.state, range!));
    expect(editor.state.doc.textContent).toBe("");
    const tr = referenceInsertion(editor.state, "t", null, true);
    expect(tr).not.toBeNull();
    editor.view.dispatch(tr!);
    expect(JSON.stringify(editor.getJSON())).toContain('"type":"statementRef"');
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe("/");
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
