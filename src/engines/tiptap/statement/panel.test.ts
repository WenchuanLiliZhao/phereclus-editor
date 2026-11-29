/**
 * The statement panel: the head opens it, aliases are written as one undo
 * step, and a copied reference is the full form.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { DOMParser, type Node as ProseNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindStatementPanel, publishStatementNumbers } from "../../../blocks/statement/numbers.ts";
import { publishStatementTargets, type StatementTarget } from "../../../blocks/statement/targets.ts";
import { tiptapExtensions } from "../schema/index.ts";
import {
  aliasesFromField,
  leavesOnPanelKey,
  referenceHtml,
  referencePlain,
  StatementPanelHost,
  writeStatementAliases,
} from "./panel.tsx";

afterEach(() => {
  bindStatementPanel(null);
});

function mounted(content: JSONContent) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({ element, extensions: tiptapExtensions(), content });
  return { editor, element };
}

function posOf(editor: Editor, type: string, which = 0): number {
  let seen = 0;
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) return false;
    if (node.type.name !== type) return true;
    if (seen === which) {
      found = pos;
      return false;
    }
    seen += 1;
    return true;
  });
  if (found < 0) throw new Error(`No ${type}.`);
  return found;
}

function release(editor: Editor, element: HTMLElement) {
  editor.destroy();
  element.remove();
}

function targetOf(id: string, numeral: string, kind: StatementTarget["kind"] = "theorem"): StatementTarget {
  return { id, kind, numeral, name: [], nameText: "", aliases: [], pageId: "p", pageTitle: "Page" };
}

function statementDoc(aliases?: string[]): JSONContent {
  return {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Above" }] },
      {
        type: "statement",
        attrs: aliases ? { kind: "theorem", id: "t", aliases } : { kind: "theorem", id: "t" },
        content: [
          { type: "statementName", content: [{ type: "text", text: "Name" }] },
          { type: "paragraph", content: [{ type: "text", text: "Body" }] },
        ],
      },
    ],
  };
}

describe("aliasesFromField", () => {
  test("trims, drops empty pieces, and keeps a repeat once", () => {
    expect(aliasesFromField(" Cauchy , , Schwarz, Cauchy ")).toEqual(["Cauchy", "Schwarz"]);
    expect(aliasesFromField("")).toEqual([]);
    expect(aliasesFromField(",")).toEqual([]);
    expect(aliasesFromField("A, B, A")).toEqual(["A", "B"]);
  });
});

describe("leavesOnPanelKey", () => {
  test("a composing Enter does not leave", () => {
    const composing = new KeyboardEvent("keydown", { key: "Enter", isComposing: true });
    expect(leavesOnPanelKey(composing)).toBe(false);
    const follow = new KeyboardEvent("keydown", { key: "Enter" });
    Object.defineProperty(follow, "keyCode", { configurable: true, value: 229 });
    expect(follow.keyCode).toBe(229);
    expect(leavesOnPanelKey(follow)).toBe(false);
    expect(leavesOnPanelKey(new KeyboardEvent("keydown", { key: "Enter" }))).toBe(true);
    expect(leavesOnPanelKey(new KeyboardEvent("keydown", { key: "Escape" }))).toBe(true);
    expect(leavesOnPanelKey(new KeyboardEvent("keydown", { key: "a" }))).toBe(false);
  });
});

describe("reference clipboard", () => {
  test("escapes the id and parses a full reference", () => {
    expect(referenceHtml("a&b")).toBe('<span data-statement-ref="a&amp;b"></span>');
    expect(referenceHtml(`a<"&>`)).toBe('<span data-statement-ref="a&lt;&quot;&amp;&gt;"></span>');
    const { editor, element } = mounted({ type: "doc", content: [{ type: "paragraph" }] });
    const holder = document.createElement("div");
    holder.innerHTML = `<p>${referenceHtml("thm")}</p>`;
    const parsed = DOMParser.fromSchema(editor.schema).parse(holder);
    const ref = parsed.child(0).child(0);
    expect(ref.type.name).toBe("statementRef");
    expect(ref.attrs).toEqual({ target: "thm", form: "full" });
    release(editor, element);
  });

  test("the plain text is the head, and a target numeral wins over the host numerals", () => {
    const { editor, element } = mounted({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
        {
          type: "statement",
          attrs: { kind: "lemma", id: "u" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
        {
          type: "statement",
          attrs: { kind: "definition", id: "" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    });
    const theorem = editor.state.doc.child(0);
    const lemma = editor.state.doc.child(1);
    const unnamed = editor.state.doc.child(2);
    expect(referencePlain(editor.state, theorem)).toBe("Theorem");
    expect(referencePlain(editor.state, lemma)).toBe("Lemma");
    expect(referencePlain(editor.state, unnamed)).toBe("Definition");
    publishStatementNumbers(editor, new Map([["t", "4"]]));
    expect(referencePlain(editor.state, theorem)).toBe("Theorem 4");
    publishStatementTargets(editor, new Map([["t", targetOf("t", "2")]]));
    expect(referencePlain(editor.state, theorem)).toBe("Theorem 2");
    publishStatementTargets(editor, new Map([["t", targetOf("t", "")]]));
    expect(referencePlain(editor.state, theorem)).toBe("Theorem");
    const paragraph = editor.schema.nodes.paragraph?.create();
    expect(paragraph).toBeTruthy();
    expect(referencePlain(editor.state, paragraph as ProseNode)).toBeNull();
    const note = editor.schema.node("statement", { kind: "aside", id: "z" }, [
      editor.schema.node("statementName"),
      editor.schema.node("paragraph"),
    ]);
    expect(referencePlain(editor.state, note)).toBeNull();
    release(editor, element);
  });
});

describe("statement aliases", () => {
  test("writing the field stores each alias once, and one undo restores the previous list", () => {
    const { editor, element } = mounted({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t", aliases: ["Old"] },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
        {
          type: "statement",
          attrs: { kind: "lemma", id: "u" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    });
    const fallback = editor.schema.nodes.statement?.spec.attrs?.aliases?.default;
    const untouched = editor.state.doc.child(1).attrs.aliases;
    expect(writeStatementAliases(editor, 0, [], " Cauchy , , Schwarz, Cauchy ")).toBe(true);
    const written = editor.state.doc.child(0).attrs.aliases;
    expect(written).toEqual(["Cauchy", "Schwarz"]);
    expect(written).not.toBe(fallback);
    expect(fallback).toEqual([]);
    expect(untouched).toEqual([]);
    expect(editor.state.doc.child(1).attrs.aliases).toEqual([]);
    expect(editor.state.doc.child(1).attrs.aliases).toBe(untouched);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.child(0).attrs.aliases).toEqual(["Old"]);
    expect(editor.state.doc.child(1).attrs.aliases).toEqual([]);
    release(editor, element);
  });

  test("an unchanged field dispatches nothing, so undo still reaches the edit before it", () => {
    const { editor, element } = mounted(statementDoc(["Cauchy"]));
    const statement = posOf(editor, "statement");
    const body = posOf(editor, "paragraph", 1) + 1;
    editor.view.dispatch(closeHistory(editor.state.tr).insertText("X", body));
    expect(editor.state.doc.textContent).toContain("X");
    const before = editor.getJSON();
    let dispatched = 0;
    const count = () => {
      dispatched += 1;
    };
    editor.on("transaction", count);
    expect(writeStatementAliases(editor, statement, ["Cauchy"])).toBe(false);
    editor.off("transaction", count);
    expect(dispatched).toBe(0);
    expect(editor.getJSON()).toEqual(before);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.textContent).not.toContain("X");
    expect(editor.state.doc.nodeAt(statement)?.attrs.aliases).toEqual(["Cauchy"]);
    release(editor, element);
  });
});

describe("statement head", () => {
  test("a click calls the slot with the statement and does not select the name", () => {
    const { editor, element } = mounted(statementDoc(["Old"]));
    const statement = posOf(editor, "statement");
    const above = posOf(editor, "paragraph");
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, above + 1)));
    const before = editor.state.selection.from;
    const calls: number[] = [];
    bindStatementPanel((view, statementPos) => {
      expect(view).toBe(editor.view);
      calls.push(statementPos);
    });
    const head = editor.view.dom.querySelector("[data-testid='statement-head']");
    expect(head, editor.view.dom.innerHTML).toBeInstanceOf(HTMLElement);
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    head?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(calls).toEqual([statement]);
    expect(editor.state.doc.nodeAt(statement)?.type.name).toBe("statement");
    expect(editor.state.selection.from).toBe(before);
    expect(editor.state.selection.$from.parent.type.name).not.toBe("statementName");
    release(editor, element);
  });
});

async function hostFor(editor: Editor): Promise<{ root: Root; holder: HTMLElement }> {
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  await act(async () => {
    root.render(createElement(StatementPanelHost, { editor }));
  });
  return { root, holder };
}

async function pressEnter(editor: Editor, init: KeyboardEventInit = {}) {
  let event: KeyboardEvent | null = null;
  await act(async () => {
    event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init });
    editor.view.dom.dispatchEvent(event);
  });
  return event ?? new KeyboardEvent("keydown");
}

function aliasesField(): HTMLInputElement | null {
  const field = document.querySelector("[aria-label='Aliases']");
  return field instanceof HTMLInputElement ? field : null;
}

describe("statement panel host", () => {
  test("Enter on a statement opens the panel, and a composing Enter does not write or close", async () => {
    const { editor, element } = mounted(statementDoc());
    const { root, holder } = await hostFor(editor);
    try {
      const statement = posOf(editor, "statement");
      const selectStatement = () => {
        editor.view.dispatch(
          editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, statement)),
        );
      };
      selectStatement();
      await pressEnter(editor, { isComposing: true });
      expect(aliasesField()).toBeNull();
      selectStatement();
      await pressEnter(editor);
      const field = aliasesField();
      expect(field).not.toBeNull();
      const panel = document.querySelector("[data-testid='statement-panel']");
      expect(panel?.textContent).toContain("Name");
      expect(panel?.textContent).toContain("Aliases");
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        setter?.call(field, " Cauchy , , Schwarz, Cauchy ");
        field?.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        field?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true }),
        );
      });
      expect(aliasesField()).not.toBeNull();
      expect(editor.state.doc.nodeAt(statement)?.attrs.aliases).toEqual([]);
      const follow = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
      Object.defineProperty(follow, "keyCode", { configurable: true, value: 229 });
      await act(async () => {
        field?.dispatchEvent(follow);
      });
      expect(aliasesField()).not.toBeNull();
      expect(editor.state.doc.nodeAt(statement)?.attrs.aliases).toEqual([]);
      await act(async () => {
        field?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      });
      expect(aliasesField()).toBeNull();
      expect(editor.state.doc.nodeAt(statement)?.attrs.aliases).toEqual(["Cauchy", "Schwarz"]);
    } finally {
      await act(async () => {
        root.unmount();
      });
      holder.remove();
      release(editor, element);
    }
  });

  test("Enter on a reference, a formula, or a text selection does not open the panel", async () => {
    const { editor, element } = mounted({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "See " },
            { type: "statementRef", attrs: { target: "t" } },
            { type: "text", text: " " },
            { type: "inlineMath", attrs: { latex: "x" } },
          ],
        },
        {
          type: "statement",
          attrs: { kind: "theorem", id: "t" },
          content: [{ type: "statementName" }, { type: "paragraph" }],
        },
      ],
    });
    const { root, holder } = await hostFor(editor);
    try {
      editor.commands.setTextSelection(posOf(editor, "paragraph") + 1);
      await pressEnter(editor);
      expect(aliasesField()).toBeNull();
      editor.commands.setNodeSelection(posOf(editor, "statementRef"));
      await pressEnter(editor);
      expect(aliasesField()).toBeNull();
      editor.commands.setNodeSelection(posOf(editor, "inlineMath"));
      await pressEnter(editor);
      expect(aliasesField()).toBeNull();
    } finally {
      await act(async () => {
        root.unmount();
      });
      holder.remove();
      release(editor, element);
    }
  });
});
