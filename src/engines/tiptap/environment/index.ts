/**
 * Inserts an environment.
 * A slash range is deleted. An empty paragraph is replaced by the environment.
 * The caret is placed in the body, so the head keeps its word until it is edited.
 * A stored qed mark is removed on read. A proof draws its own square.
 */

import type { Editor } from "@tiptap/core";
import { type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import type { DocNode } from "../../../document/node.ts";
import { formKindSet } from "../../../notation/notation.ts";
import { placeBlock } from "../shared/place.ts";

function environmentNode(type: NodeType, head: NodeType, paragraph: NodeType, kind: string): ProseNode {
  return type.create({ kind }, [head.create(), paragraph.create()]);
}

/** Places the caret at the start of the first body block of the environment at `pos`. */
function caretInBody(tr: Transaction, pos: number): Transaction | null {
  const node = tr.doc.nodeAt(pos);
  const head = node?.firstChild;
  const body = node && node.childCount > 1 ? node.child(1) : null;
  if (!node || node.type.name !== "environment" || head?.type.name !== "environmentHead" || !body?.isTextblock) {
    return null;
  }
  return tr.setSelection(TextSelection.create(tr.doc, pos + 1 + head.nodeSize + 1));
}

function environmentTransaction(
  state: EditorState,
  type: NodeType,
  head: NodeType,
  paragraph: NodeType,
  kind: string,
  range?: { from: number; to: number },
): Transaction | null {
  return placeBlock(state, environmentNode(type, head, paragraph, kind), {
    range,
    insertAfter: (selection) => !(selection instanceof TextSelection),
    opens: false,
    continues: true,
    land: caretInBody,
  });
}

/**
 * Inserts an environment and returns its position.
 * The result is null when the kind is not allowed, or the schema refuses the node.
 */
export function insertEnvironment(
  editor: Editor,
  kind: string,
  range?: { from: number; to: number },
  allowed?: ReadonlySet<string>,
): number | null {
  const type = editor.state.schema.nodes.environment;
  const head = editor.state.schema.nodes.environmentHead;
  const paragraph = editor.state.schema.nodes.paragraph;
  if (!type || !head || !paragraph) return null;
  if (allowed ? !allowed.has(kind) : !formKindSet([]).has(kind)) return null;
  const tr = environmentTransaction(editor.state, type, head, paragraph, kind, range);
  if (!tr) return null;
  editor.view.dispatch(tr);
  const at = editor.state.selection.$from;
  if (at.depth < 2 || at.node(-1).type.name !== "environment") return null;
  return at.before(-1);
}

/**
 * Removes every stored qed mark.
 * A mark that follows a word takes the space that was kept before it.
 * A page that holds no mark is returned as it was.
 */
export function dropQedMarks(doc: DocNode): DocNode {
  return stripQed(doc) ?? doc;
}

function stripQed(node: DocNode): DocNode | null {
  const content = node.content;
  if (!content || content.length === 0) return null;
  let changed = false;
  const next: DocNode[] = [];
  for (const child of content) {
    if (child.type === "qed") {
      changed = true;
      const previous = next[next.length - 1];
      if (previous?.type === "text" && typeof previous.text === "string") {
        const text = previous.text.replace(/\s+$/u, "");
        if (text.length === 0) next.pop();
        else if (text !== previous.text) next[next.length - 1] = { ...previous, text };
      }
      continue;
    }
    const stripped = stripQed(child);
    if (stripped) {
      changed = true;
      next.push(stripped);
    } else next.push(child);
  }
  if (!changed) return null;
  if (next.length === 0) {
    const { content: _content, ...rest } = node;
    return rest;
  }
  return { ...node, content: next };
}
