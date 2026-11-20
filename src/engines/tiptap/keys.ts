import type { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { focusBarChain, holdingBar } from "./block-bars.ts";
import { BlockRangeSelection, deleteBlockRange, moveBlockRange, neighborBlock, selectBlocks } from "./block-range.ts";

export function isImeKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

function moveSelected(editor: Editor, direction: -1 | 1): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection)) return false;
  const node = selection.node;
  if (node.type.name === "statementName" || node.type.name === "environmentHead") return false;
  const at = selection.$from;
  const parent = at.parent;
  const index = at.index();
  const next = index + direction;
  const minimum = parent.type.name === "statement" || parent.type.name === "environment" ? 1 : 0;
  if (next < minimum || next >= parent.childCount) return false;
  const start = at.depth === 0 ? 0 : at.start();
  let insertAt = start;
  const last = direction < 0 ? next : next + 1;
  for (let child = 0; child < last; child += 1) insertAt += parent.child(child).nodeSize;
  const tr = editor.state.tr.delete(selection.from, selection.to);
  const mapped = tr.mapping.map(insertAt);
  tr.insert(mapped, node);
  tr.setSelection(NodeSelection.create(tr.doc, mapped));
  editor.view.dispatch(tr);
  return true;
}

function selectOuter(editor: Editor): boolean {
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection) {
    const holder = holdingBar(editor.state.doc, selection);
    if (holder === null) return false;
    editor.commands.setNodeSelection(holder);
    return true;
  }
  const chain = focusBarChain(editor.state.doc, selection);
  const target = chain[chain.length - 1];
  if (!target) return false;
  editor.commands.setNodeSelection(target.pos);
  return true;
}

/** Returns true when the event was used by the editor chrome. */
export function handleEditorKey(
  editor: Editor,
  event: KeyboardEvent,
  flags: { mention: boolean; mentionId?: string },
): boolean {
  if (isImeKey(event)) return false;
  if (event.key === "Enter" && flags.mention) {
    const mentionId = flags.mentionId;
    if (!mentionId) return false;
    event.preventDefault();
    event.stopPropagation();
    const { $from } = editor.state.selection;
    const text = $from.parent.textContent;
    const at = text.lastIndexOf("@");
    if (at < 0) return false;
    const from = $from.start() + at;
    const to = $from.end();
    editor
      .chain()
      .focus()
      .deleteRange({ from, to })
      .insertContent({ type: "mention", attrs: { id: mentionId } })
      .run();
    return true;
  }
  if (event.key === "Escape") {
    if (editor.state.selection instanceof BlockRangeSelection) {
      const near = TextSelection.near(editor.state.doc.resolve(editor.state.selection.from), 1);
      editor.view.dispatch(editor.state.tr.setSelection(near));
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (selectOuter(editor)) {
      event.preventDefault();
      return true;
    }
    // A block that no block holds. Escape lets it go and returns the caret to the writing.
    const held = editor.state.selection;
    if (held instanceof NodeSelection && held.node.isBlock) {
      const near = TextSelection.near(editor.state.doc.resolve(held.from), 1);
      editor.view.dispatch(editor.state.tr.setSelection(near));
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    return false;
  }
  const selection = editor.state.selection;
  if (selection instanceof BlockRangeSelection) {
    if (event.key === "Backspace" || event.key === "Delete") {
      const tr = deleteBlockRange(editor.state);
      if (tr) editor.view.dispatch(tr);
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const near = TextSelection.near(editor.state.doc.resolve(selection.from), 1);
      editor.view.dispatch(editor.state.tr.setSelection(near).scrollIntoView());
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    if (!event.altKey && !event.metaKey && !event.ctrlKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      const next = moveBlockRange(editor.state.doc, selection, event.key === "ArrowUp" ? -1 : 1, event.shiftKey);
      if (next && next !== selection) editor.view.dispatch(editor.state.tr.setSelection(next).scrollIntoView());
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    return false;
  }
  if (!(selection instanceof NodeSelection)) return false;
  if (
    selection.node.isBlock &&
    event.shiftKey &&
    !event.altKey &&
    !event.metaKey &&
    !event.ctrlKey &&
    (event.key === "ArrowUp" || event.key === "ArrowDown")
  ) {
    const next = neighborBlock(editor.state.doc, selection.from, event.key === "ArrowUp" ? -1 : 1);
    const range = next == null ? null : selectBlocks(editor.state.doc, selection.from, next);
    if (range) editor.view.dispatch(editor.state.tr.setSelection(range).scrollIntoView());
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  if (event.key === "Backspace") {
    editor.commands.deleteSelection();
    event.preventDefault();
    return true;
  }
  if (event.altKey && event.shiftKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
    moveSelected(editor, event.key === "ArrowUp" ? -1 : 1);
    event.preventDefault();
    return true;
  }
  return false;
}
