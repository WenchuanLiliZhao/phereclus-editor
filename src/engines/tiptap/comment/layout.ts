/**
 * Where a note and its mark sit.
 * The column is measured from the sheet. A comment keeps the first line of
 * its block. A footnote keeps the line of its mark.
 */

import type { Editor } from "@tiptap/core";
import { blockBarChain, blockDom } from "../block/chain.ts";
import { placeComments, type CommentGaps, type CommentPlaceItem } from "./place.ts";
import { footnoteNumbers, footnoteText } from "./footnote.ts";
import { commentsOf } from "./index.ts";
import type { CommentMode, NoteKind } from "./index.ts";

export type OpenState = { kind: NoteKind; pos: number; index: number; mode: CommentMode } | null;

export type NoteModel = {
  kind: NoteKind;
  key: string;
  pos: number;
  index: number;
  text: string;
  label: string;
};

export type Column = {
  folded: boolean;
  left: number;
  width: number;
  sameGap: number;
  differentGap: number;
};

export type PlacedMark = { pos: number; top: number; left: number };

export function hasCommentAttr(node: { attrs: object } | null | undefined): boolean {
  return !!node && Object.prototype.hasOwnProperty.call(node.attrs, "comments");
}

export function collectNotes(editor: Editor, open: OpenState): NoteModel[] {
  const draftAt =
    open?.kind === "footnote" && open.mode === "source" && editor.state.doc.nodeAt(open.pos)?.type.name !== "footnote"
      ? open.pos
      : null;
  const numbers = footnoteNumbers(editor.state.doc, draftAt);
  const notes: NoteModel[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "footnote") {
      notes.push({
        kind: "footnote",
        key: `footnote:${pos}`,
        pos,
        index: 0,
        text: footnoteText(node),
        label: String(numbers.get(pos) ?? ""),
      });
      return false;
    }
    if (!hasCommentAttr(node)) return;
    const comments = commentsOf(node);
    const draft = open?.kind === "comment" && open.mode === "source" && open.pos === pos && open.index === comments.length;
    if (comments.length === 0 && !draft) return;
    comments.forEach((text, index) => {
      notes.push({ kind: "comment", key: `${pos}:${index}`, pos, index, text, label: "" });
    });
    if (draft && open) {
      notes.push({ kind: "comment", key: `${pos}:${open.index}`, pos, index: open.index, text: "", label: "" });
    }
  });
  if (draftAt !== null && open) {
    notes.push({
      kind: "footnote",
      key: `footnote:${draftAt}`,
      pos: draftAt,
      index: 0,
      text: "",
      label: String(numbers.get(draftAt) ?? ""),
    });
  }
  return notes;
}

function used(host: HTMLElement, name: string): number {
  const probe = document.createElement("div");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.height = "0";
  probe.style.pointerEvents = "none";
  probe.style.width = `var(${name})`;
  host.append(probe);
  const value = probe.getBoundingClientRect().width;
  probe.remove();
  return value;
}

export function measureColumn(frame: HTMLElement): Column {
  const sameGap = used(frame, "--sp-2");
  const differentGap = used(frame, "--article-gap");
  const left = used(frame, "--article-width") + differentGap;
  const width = 3 * used(frame, "--article-col") + 2 * differentGap;
  const sheet = frame.closest("[data-sheet]");
  if (!(sheet instanceof HTMLElement)) return { folded: true, left, width, sameGap, differentGap };
  const style = getComputedStyle(sheet);
  const available = sheet.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0);
  const full = used(frame, "--article-grid");
  return { folded: available < full - 0.5, left, width, sameGap, differentGap };
}

function near(left: number, right: number): boolean {
  return Math.abs(left - right) < 0.5;
}

export function sameColumn(left: Column, right: Column): boolean {
  return (
    left.folded === right.folded &&
    near(left.left, right.left) &&
    near(left.width, right.width) &&
    near(left.sameGap, right.sameGap) &&
    near(left.differentGap, right.differentGap)
  );
}

/* The marks.

   A narrow sheet draws one mark for a block. The marks take the places of the
   notes: ordered by the line, then by depth, outer block first. A later mark
   moves down until it is clear. The room is the room between notes. */

export function placeMarks(editor: Editor, frame: HTMLElement, gaps: CommentGaps): PlacedMark[] {
  const frameBox = frame.getBoundingClientRect();
  const inset = used(frame, "--sp-2");
  const size = used(frame, "--icon-size");
  const items: CommentPlaceItem[] = [];
  const leftOf = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    if (commentsOf(node).length === 0) return;
    const dom = blockDom(editor.view, pos);
    if (!dom) return;
    const box = dom.getBoundingClientRect();
    const key = String(pos);
    items.push({
      key,
      ideal: box.top - frameBox.top,
      height: size,
      group: key,
      depth: editor.state.doc.resolve(pos).depth,
      index: 0,
    });
    leftOf.set(key, box.right - frameBox.left + inset);
  });
  return placeComments(items, gaps, null).map((item) => ({
    pos: Number(item.key),
    top: item.top,
    left: leftOf.get(item.key) ?? inset,
  }));
}

export function sameMarks(left: readonly PlacedMark[], right: readonly PlacedMark[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return !!other && item.pos === other.pos && near(item.top, other.top) && near(item.left, other.left);
  });
}

export function anchorElement(editor: Editor, pos: number): HTMLElement | null {
  let node = editor.state.doc.nodeAt(pos);
  let at = pos;
  while (node && !node.isTextblock && node.firstChild) {
    node = node.firstChild;
    at += 1;
  }
  if (!node) return null;
  return blockDom(editor.view, at);
}

function lineBox(style: CSSStyleDeclaration): { fontSize: number; lineHeight: number } {
  const fontSize = Number.parseFloat(style.fontSize) || 0;
  const raw = Number.parseFloat(style.lineHeight);
  return { fontSize, lineHeight: Number.isFinite(raw) ? raw : fontSize * 1.2 };
}

export function textTop(element: HTMLElement): number {
  const style = getComputedStyle(element);
  const { fontSize, lineHeight } = lineBox(style);
  const box = element.getBoundingClientRect();
  const pad = Number.parseFloat(style.paddingTop) || 0;
  const border = Number.parseFloat(style.borderTopWidth) || 0;
  return box.top + border + pad + (lineHeight - fontSize) / 2;
}

export function textOffset(note: HTMLElement): number {
  const style = getComputedStyle(note);
  const { fontSize, lineHeight } = lineBox(style);
  return (Number.parseFloat(style.paddingTop) || 0) + (lineHeight - fontSize) / 2;
}

export function depthOf(editor: Editor, pos: number): number {
  return blockBarChain(editor.state.doc, pos + 1).find((bar) => bar.pos === pos)?.depth ?? 0;
}

/** A footnote sorts after the comments of the block that holds it. */
export function footnoteDepth(editor: Editor, pos: number): number {
  const chain = blockBarChain(editor.state.doc, pos + 1);
  return (chain[chain.length - 1]?.depth ?? 0) + 1;
}

/**
 * The text top of the line at `pos`.
 * The caret's box is the line box. The text top is that box, lowered by the
 * half-leading, so a note meets the line the way a comment meets its block.
 */
export function caretTextTop(editor: Editor, pos: number): number | null {
  let coords: { top: number };
  try {
    coords = editor.view.coordsAtPos(pos);
  } catch {
    return null;
  }
  const found = editor.view.domAtPos(pos);
  const host = found.node instanceof HTMLElement ? found.node : found.node.parentElement;
  if (!host) return coords.top;
  const style = getComputedStyle(host);
  const { fontSize, lineHeight } = lineBox(style);
  return coords.top + (lineHeight - fontSize) / 2;
}
