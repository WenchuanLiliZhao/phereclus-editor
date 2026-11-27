/**
 * The drawing of a statement reference.
 * The number and the name come from the index, and a change of that index
 * is not an edit of the document.
 */

import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test } from "vitest";
import { bindOpenStatement, bindReferenceFormula } from "../../../blocks/statement/reference.ts";
import type { DocNode } from "../../../document/node.ts";
import { tiptapExtensions } from "../schema/index.ts";
import { ReferenceHost } from "./host.tsx";
import { publishStatementTargets, type NameRun, type StatementTarget } from "../statement/index.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function marked(id: string, numeral: string, name: NameRun[] = []): StatementTarget {
  return {
    id,
    kind: "theorem",
    numeral,
    name,
    nameText: name.map((run) => ("text" in run ? run.text : run.latex)).join(""),
    aliases: [],
    pageId: "p",
    pageTitle: "Page",
  };
}

function refs(items: { target: string; form: string }[]): DocNode {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: items.map((item) => ({ type: "statementRef", attrs: item })),
      },
    ],
  };
}

function editorWith(content: DocNode, nodeViews = true) {
  const element = document.createElement("div");
  document.body.append(element);
  return new Editor({
    element,
    extensions: tiptapExtensions({ nodeViews }),
    content: content as JSONContent,
  });
}

function publish(editor: Editor, targets: StatementTarget[]) {
  publishStatementTargets(editor, new Map(targets.map((item) => [item.id, item])));
}

function refSpan(editor: Editor, target: string, form: string): HTMLElement {
  const span = editor.view.dom.querySelector(`[data-statement-ref="${target}"][data-form="${form}"]`);
  if (!(span instanceof HTMLElement)) throw new Error(`No ${form} reference to ${target}.`);
  return span;
}

function positionOf(editor: Editor, type: string, id: string, attr: "id" | "target"): number {
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== type || node.attrs[attr] !== id) return;
    found = pos;
    return false;
  });
  if (found === null) throw new Error(`No ${type} ${id}.`);
  return found;
}

function enter(editor: Editor, ime = false) {
  const event = new KeyboardEvent("keydown", {
    key: "Enter",
    bubbles: true,
    cancelable: true,
    isComposing: ime,
  });
  if (ime) Object.defineProperty(event, "keyCode", { configurable: true, get: () => 229 });
  editor.view.dom.dispatchEvent(event);
  return event;
}

function menuRow(label: string): HTMLElement {
  const rows = Array.from(document.querySelectorAll("[role='menuitemradio']"));
  const found = rows.find((row) => row.querySelector("span")?.textContent?.trim() === label);
  if (!(found instanceof HTMLElement)) {
    throw new Error(`No row ${label}. Saw ${rows.map((row) => row.textContent?.trim()).join(" | ")}`);
  }
  return found;
}

function mounted(editor: Editor, reveal: string | null, onRevealed?: () => void) {
  const holder = document.createElement("div");
  document.body.append(holder);
  const root: Root = createRoot(holder);
  return {
    async render(next = reveal) {
      await act(async () => {
        root.render(createElement(ReferenceHost, { editor, reveal: next, onRevealed }));
      });
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      holder.remove();
    },
  };
}

afterEach(() => {
  bindReferenceFormula(null);
  bindOpenStatement(null);
});

describe("statement reference drawing", () => {
  test("draws the three forms, the fallbacks, and a missing target", () => {
    const editor = editorWith(
      refs([
        { target: "t", form: "full" },
        { target: "t", form: "number" },
        { target: "t", form: "name" },
        { target: "empty", form: "name" },
        { target: "blank", form: "number" },
        { target: "latex", form: "name" },
        { target: "gone", form: "full" },
      ]),
    );
    bindReferenceFormula(null);
    publish(editor, [
      marked("t", "1.2", [{ text: "Cauchy" }]),
      marked("empty", "1.2"),
      marked("blank", ""),
      marked("latex", "1.2", [{ latex: "a+b" }]),
    ]);
    expect(refSpan(editor, "t", "full").textContent).toBe("Theorem 1.2");
    expect(refSpan(editor, "t", "number").textContent).toBe("1.2");
    expect(refSpan(editor, "t", "name").textContent).toBe("Cauchy");
    const empty = refSpan(editor, "empty", "name");
    expect(empty.textContent).toBe("Theorem 1.2");
    expect(empty.getAttribute("data-form")).toBe("name");
    expect(refSpan(editor, "blank", "number").textContent).toBe("Theorem");
    const latex = refSpan(editor, "latex", "name");
    expect(latex.textContent).toBe("a+b");
    expect(latex.querySelector("mjx-container")).toBeNull();
    const missing = refSpan(editor, "gone", "full");
    expect(missing.textContent).toBe("??");
    expect(missing.getAttribute("data-missing")).toBe("");
    editor.destroy();
  });

  test("draws the reference when node views are not requested", () => {
    const editor = editorWith(refs([{ target: "t", form: "full" }]), false);
    publish(editor, [marked("t", "1.2")]);
    expect(refSpan(editor, "t", "full").textContent).toBe("Theorem 1.2");
    editor.destroy();
  });

  test("a new numeral changes the drawing and is not an undo step", () => {
    const editor = editorWith(refs([{ target: "t", form: "full" }]));
    const span = refSpan(editor, "t", "full");
    expect(span.textContent).toBe("??");
    expect(editor.can().undo()).toBe(false);
    const before = editor.getJSON();
    publish(editor, [marked("t", "1.2")]);
    expect(span.isConnected).toBe(true);
    expect(span.textContent).toBe("Theorem 1.2");
    expect(editor.getJSON()).toEqual(before);
    expect(editor.can().undo()).toBe(false);
    publish(editor, [marked("t", "9")]);
    expect(refSpan(editor, "t", "full")).toBe(span);
    expect(span.textContent).toBe("Theorem 9");
    expect(editor.getJSON()).toEqual(before);
    expect(editor.can().undo()).toBe(false);
    editor.destroy();
  });
});

describe("statement reference menu", () => {
  test("Enter opens the three forms, and one undo restores only the form", async () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "statementRef", attrs: { target: "t", form: "full" } }],
        },
        { type: "paragraph" },
      ],
    });
    publish(editor, [marked("t", "1.2", [{ text: "Cauchy" }])]);
    const host = mounted(editor, null);
    const pos = positionOf(editor, "statementRef", "t", "target");
    try {
      await host.render();
      editor.commands.setNodeSelection(pos);
      await act(async () => {
        enter(editor);
      });
      expect(document.querySelectorAll("[role='menuitemradio']")).toHaveLength(3);
      expect(menuRow("Theorem 1.2").getAttribute("aria-checked")).toBe("true");
      expect(menuRow("1.2").getAttribute("aria-checked")).toBe("false");
      expect(menuRow("Cauchy").getAttribute("aria-checked")).toBe("false");
      await act(async () => {
        menuRow("Theorem 1.2").click();
      });
      expect(editor.can().undo()).toBe(false);
      expect(editor.state.doc.child(0).child(0).attrs.form).toBe("full");
      expect(editor.state.selection.empty).toBe(true);
      expect(editor.state.selection.from).toBe(pos + 1);

      editor.commands.setNodeSelection(pos);
      await act(async () => {
        enter(editor);
      });
      const at = editor.state.doc.child(0).nodeSize + 1;
      editor.view.dispatch(editor.state.tr.insertText("x", at));
      await act(async () => {
        menuRow("1.2").click();
      });
      expect(editor.state.doc.child(0).child(0).attrs.form).toBe("number");
      expect(editor.state.selection.empty).toBe(true);
      expect(editor.state.selection.from).toBe(pos + 1);
      expect(refSpan(editor, "t", "number").textContent).toBe("1.2");
      expect(editor.state.doc.child(1).textContent).toBe("x");
      expect(editor.can().undo()).toBe(true);
      editor.commands.undo();
      expect(editor.state.doc.child(0).child(0).attrs.form).toBe("full");
      expect(refSpan(editor, "t", "full").textContent).toBe("Theorem 1.2");
      expect(editor.state.doc.child(1).textContent).toBe("x");
      editor.commands.undo();
      expect(editor.state.doc.child(1).textContent).toBe("");
      expect(editor.can().undo()).toBe(false);
    } finally {
      await host.unmount();
      editor.destroy();
    }
  });

  test("a composing Enter does not open the menu", async () => {
    const editor = editorWith(refs([{ target: "t", form: "full" }]));
    const host = mounted(editor, null);
    try {
      await host.render();
      editor.commands.setNodeSelection(positionOf(editor, "statementRef", "t", "target"));
      await act(async () => {
        enter(editor, true);
      });
      expect(document.querySelector("[role='menuitemradio']")).toBeNull();
    } finally {
      await host.unmount();
      editor.destroy();
    }
  });

  test("Enter in the text does not open the menu", async () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "See " },
            { type: "statementRef", attrs: { target: "t", form: "full" } },
          ],
        },
      ],
    });
    const host = mounted(editor, null);
    try {
      await host.render();
      editor.commands.setTextSelection(1);
      await act(async () => {
        enter(editor);
      });
      expect(document.querySelector("[role='menuitemradio']")).toBeNull();
    } finally {
      await host.unmount();
      editor.destroy();
    }
  });
});

describe("statement reference actions", () => {
  test("a click opens the current tab and a command-click opens a new tab", () => {
    const editor = editorWith(refs([{ target: "t", form: "full" }]));
    const opens: { id: string; where: "current" | "new-tab" }[] = [];
    bindOpenStatement((id, where) => {
      opens.push({ id, where });
    });
    const span = refSpan(editor, "t", "full");
    span.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    span.dispatchEvent(new MouseEvent("click", { bubbles: true, metaKey: true }));
    span.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    expect(opens).toEqual([
      { id: "t", where: "current" },
      { id: "t", where: "new-tab" },
      { id: "t", where: "current" },
    ]);
    editor.destroy();
  });

  test("Backspace on the selected reference deletes it", () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "See " },
            { type: "statementRef", attrs: { target: "t", form: "full" } },
          ],
        },
      ],
    });
    editor.commands.setNodeSelection(positionOf(editor, "statementRef", "t", "target"));
    editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }));
    expect(editor.state.doc.child(0).textContent).toBe("See ");
    expect(editor.state.doc.child(0).childCount).toBe(1);
    editor.destroy();
  });

  test("reveal selects the statement, and an absent id does not", async () => {
    const editor = editorWith({
      type: "doc",
      content: [
        {
          type: "statement",
          attrs: { kind: "theorem", id: "s" },
          content: [{ type: "statementName", content: [{ type: "text", text: "Cauchy" }] }, { type: "paragraph" }],
        },
        {
          type: "paragraph",
          content: [{ type: "statementRef", attrs: { target: "ghost", form: "full" } }],
        },
      ],
    });
    let revealed = 0;
    const host = mounted(editor, null, () => {
      revealed += 1;
    });
    try {
      await host.render("ghost");
      expect(revealed).toBe(0);
      await host.render("s");
      const selection = editor.state.selection;
      expect(selection).toBeInstanceOf(NodeSelection);
      expect(selection instanceof NodeSelection && selection.node.type.name).toBe("statement");
      expect(selection instanceof NodeSelection && selection.node.attrs.id).toBe("s");
      expect(revealed).toBe(1);
      expect(editor.can().undo()).toBe(false);

      revealed = 0;
      editor.commands.setNodeSelection(positionOf(editor, "statement", "s", "id"));
      await host.render(null);
      await host.render("s");
      expect(revealed).toBe(1);
      const again = editor.state.selection;
      expect(again instanceof NodeSelection && again.node.type.name).toBe("statement");
      expect(again instanceof NodeSelection && again.node.attrs.id).toBe("s");
    } finally {
      await host.unmount();
      editor.destroy();
    }
  });
});
