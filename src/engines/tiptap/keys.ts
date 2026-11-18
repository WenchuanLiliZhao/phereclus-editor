import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { focusBarChain } from "./block-bars.ts";

export function isImeKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

function moveSelected(editor: Editor, direction: -1 | 1): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection)) return false;
  const node = selection.node;
  if (node.type.name === "statementName") return false;
  const at = selection.$from;
  const parent = at.parent;
  const index = at.index();
  const next = index + direction;
  const minimum = parent.type.name === "statement" ? 1 : 0;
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
    const at = selection.$from;
    if (at.parent.type.name === "statement" && selection.node.type.name !== "statementName") {
      editor.commands.setNodeSelection(at.before());
      return true;
    }
    return false;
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
    if (!selectOuter(editor)) return false;
    event.preventDefault();
    return true;
  }
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection)) return false;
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
