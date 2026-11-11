import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { fakeIssues, issueMention } from "../../data/fake-pm.ts";

export function isImeKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

function selectedBlockMarkdown(editor: Editor): string | null {
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection)) return null;
  return editor.storage.markdown.manager.serialize({
    type: "doc",
    content: [selection.node.toJSON()],
  });
}

function moveSelected(editor: Editor, direction: -1 | 1): boolean {
  const selection = editor.state.selection;
  if (!(selection instanceof NodeSelection)) return false;
  const index = selection.$from.index(0);
  const next = index + direction;
  if (next < 0 || next >= editor.state.doc.childCount) return false;
  const node = selection.node;
  let insertAt = 0;
  const last = direction < 0 ? next : next + 1;
  for (let i = 0; i < last; i += 1) insertAt += editor.state.doc.child(i).nodeSize;
  const tr = editor.state.tr.delete(selection.from, selection.to);
  tr.insert(tr.mapping.map(insertAt), node);
  editor.view.dispatch(tr);
  return true;
}

/** Returns true when the event was used by the editor chrome. */
export function handleEditorKey(
  editor: Editor,
  event: KeyboardEvent,
  flags: { slash: boolean; mention: boolean },
): boolean {
  if (isImeKey(event)) return false;
  if (event.key === "Enter" && flags.slash) {
    event.preventDefault();
    event.stopPropagation();
    const { $from } = editor.state.selection;
    editor
      .chain()
      .focus()
      .deleteRange({ from: $from.start(), to: $from.end() })
      .insertContent(":::callout{tone=note}\nThe drawer sticks.\n:::")
      .run();
    return true;
  }
  if (event.key === "Enter" && flags.mention) {
    event.preventDefault();
    event.stopPropagation();
    const issue = fakeIssues[0];
    if (!issue) return false;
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
      .insertContent({ type: "mention", attrs: { id: issueMention(issue) } })
      .run();
    return true;
  }
  if (event.key === "Escape") {
    const { $from } = editor.state.selection;
    if ($from.depth < 1) return false;
    editor.commands.setNodeSelection($from.before(1));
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
  if (event.key === "c" && (event.metaKey || event.ctrlKey)) {
    const markdown = selectedBlockMarkdown(editor);
    if (markdown) void navigator.clipboard.writeText(markdown);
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
