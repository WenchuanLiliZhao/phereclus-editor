/**
 * Accepting a formula suggestion closes the list.
 * The caret then rests on the accepted name, and that rest must not open the same row again.
 */

import type { Editor } from "@tiptap/core";
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, test } from "vitest";
import { type CompletionMacro } from "./complete.ts";
import { MathSource, type MathSession } from "./field.tsx";
import { type MathLeave } from "./insert.ts";
import { editorWith } from "./testing.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Kind = MathSession["kind"];

function posOf(editor: Editor, kind: Kind): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found >= 0) return false;
    if (node.type.name !== kind) return;
    found = pos;
    return false;
  });
  if (found < 0) throw new Error(`No ${kind}.`);
  return found;
}

function doc(kind: Kind) {
  const formula = { type: kind, attrs: { latex: "" } };
  if (kind === "blockMath") return { type: "doc", content: [formula] };
  return { type: "doc", content: [{ type: "paragraph", content: [formula] }] };
}

function listbox(): HTMLElement | null {
  const node = document.querySelector("[aria-label='Formula suggestions']");
  return node instanceof HTMLElement ? node : null;
}

function activeName(): string {
  const row = listbox()?.querySelector("[aria-selected='true'] span");
  return row?.textContent ?? "";
}

function sourceField(): HTMLInputElement | HTMLTextAreaElement {
  const node = document.querySelector("[data-testid='math-source']");
  if (!(node instanceof HTMLInputElement) && !(node instanceof HTMLTextAreaElement)) {
    throw new Error("The formula field is not open.");
  }
  return node;
}

function Host(props: {
  editor: Editor;
  session: MathSession;
  initial: string;
  macros: readonly CompletionMacro[];
  record: { left: MathLeave | null };
}) {
  const [source, setSource] = useState(props.initial);
  return createElement(MathSource, {
    editor: props.editor,
    session: props.session,
    source,
    error: false,
    macros: props.macros,
    onSource: setSource,
    onLeave: (place: MathLeave) => {
      props.record.left = place;
    },
  });
}

async function mount(kind: Kind, initial: string, macros: readonly CompletionMacro[] = []) {
  const editor = editorWith(doc(kind));
  const record = { left: null as MathLeave | null };
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  await act(async () => {
    root.render(
      createElement(Host, {
        editor,
        session: { pos: posOf(editor, kind), kind },
        initial,
        macros,
        record,
      }),
    );
  });
  return {
    record,
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      holder.remove();
      const element = editor.view.dom.parentElement;
      editor.destroy();
      element?.remove();
    },
  };
}

async function press(key: string, init: KeyboardEventInit = {}) {
  let event: KeyboardEvent | null = null;
  await act(async () => {
    event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
    sourceField().dispatchEvent(event);
  });
  return event ?? new KeyboardEvent("keydown");
}

async function replaceSource(value: string, at: number) {
  const node = sourceField();
  await act(async () => {
    const prototype = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(node, value);
    node.setSelectionRange(at, at);
    node.dispatchEvent(new Event("input", { bubbles: true }));
    document.dispatchEvent(new Event("selectionchange"));
  });
}

describe("formula suggestions", () => {
  test("Enter writes the lit row at once, and a later caret move does not open the list", async () => {
    const view = await mount("inlineMath", "\\fr");
    try {
      expect(activeName()).toBe("\\frac");
      await press("Enter");
      expect(sourceField().value).toBe("\\frac");
      expect(listbox()).toBeNull();
      await act(async () => {
        const field = sourceField();
        field.setSelectionRange(0, 0);
        document.dispatchEvent(new Event("selectionchange"));
      });
      expect(sourceField().value).toBe("\\frac");
      expect(listbox()).toBeNull();
      await act(async () => {
        const field = sourceField();
        field.setSelectionRange(field.value.length, field.value.length);
        document.dispatchEvent(new Event("selectionchange"));
      });
      expect(listbox()).toBeNull();
      await press("Enter");
      expect(view.record.left).toBe("after");
      expect(listbox()).toBeNull();
    } finally {
      await view.unmount();
    }
  });

  test("Tab accepts the lit row and closes the list", async () => {
    const view = await mount("inlineMath", "\\fr");
    try {
      expect(activeName()).toBe("\\frac");
      await press("Tab");
      expect(sourceField().value).toBe("\\frac");
      expect(listbox()).toBeNull();
      expect(view.record.left).toBeNull();
    } finally {
      await view.unmount();
    }
  });

  test("Enter on an exact command closes the list, and a new stem opens it", async () => {
    const view = await mount("inlineMath", "\\frac");
    try {
      expect(activeName()).toBe("\\frac");
      await press("Enter");
      expect(sourceField().value).toBe("\\frac");
      expect(listbox()).toBeNull();
      await replaceSource("\\f", 2);
      expect(sourceField().value).toBe("\\f");
      expect(listbox()).not.toBeNull();
      expect(view.record.left).toBeNull();
    } finally {
      await view.unmount();
    }
  });

  test("Enter in a block formula accepts the row and does not leave the field", async () => {
    const view = await mount("blockMath", "\\fr");
    try {
      expect(activeName()).toBe("\\frac");
      await press("Enter");
      expect(sourceField().value).toBe("\\frac");
      expect(listbox()).toBeNull();
      await act(async () => {
        const field = sourceField();
        field.setSelectionRange(field.value.length, field.value.length);
        document.dispatchEvent(new Event("selectionchange"));
      });
      expect(listbox()).toBeNull();
      const again = await press("Enter");
      expect(again.defaultPrevented).toBe(false);
      expect(view.record.left).toBeNull();
      expect(listbox()).toBeNull();
    } finally {
      await view.unmount();
    }
  });

  test("accepting a macro closes the list, and a later stem opens it", async () => {
    const view = await mount("inlineMath", "\\zz", [{ name: "zzmacro", arguments: 1, description: "A class." }]);
    try {
      expect(activeName()).toBe("\\zzmacro");
      await press("Tab");
      expect(sourceField().value).toBe("\\zzmacro{}");
      expect(listbox()).toBeNull();
      await replaceSource("\\f", 2);
      expect(sourceField().value).toBe("\\f");
      expect(listbox()).not.toBeNull();
    } finally {
      await view.unmount();
    }
  });
});
