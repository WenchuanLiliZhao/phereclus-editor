/**
 * Numbered statements.
 * The block draws the head. This module reads the occurrences and inserts the node.
 * The number is not stored on the node.
 */

import { isStatementKind } from "../../../numbering/index.ts";
import type { Editor } from "@tiptap/core";
import { type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Selection, type Transaction } from "@tiptap/pm/state";
import { drawStatementId } from "../../../blocks/statement/id.ts";
import { selectionInBody } from "../../../blocks/title.ts";
import { statementBody } from "../../../blocks/statement/index.ts";
import { aliasesOf, type NameRun } from "../../../blocks/statement/targets.ts";
import type { DocNode } from "../../../document/node.ts";
import { dropQedMarks } from "../environment/index.ts";
import { placeBlock } from "../shared/place.ts";

export type { NameRun, StatementTarget, StatementTargets } from "../../../blocks/statement/targets.ts";
export { publishStatementTargets, readStatementTargets } from "../../../blocks/statement/targets.ts";

/**
 * The caret stands in the body of a statement or an environment.
 * The name and the head are not that body. The body holds a fixed list of
 * blocks, so the slash menu omits a statement and an environment there.
 */
export function caretInBody(state: EditorState): boolean {
  const at = state.selection.$from;
  for (let depth = at.depth; depth > 0; depth -= 1) {
    const name = at.node(depth).type.name;
    if (name === "statementName" || name === "environmentHead") return false;
    if (name === "statement" || name === "environment") return true;
  }
  return false;
}

function isKind(value: unknown, allowed?: ReadonlySet<string>): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  if (allowed) return allowed.has(value);
  return isStatementKind(value);
}

function runsOf(node: DocNode): { name: NameRun[]; nameText: string } {
  const name: NameRun[] = [];
  for (const child of node.content ?? []) {
    if (child.type === "text" && typeof child.text === "string" && child.text.length > 0) {
      name.push({ text: child.text });
      continue;
    }
    if (child.type === "inlineMath") {
      const latex = child.attrs?.latex;
      name.push({ latex: typeof latex === "string" ? latex : "" });
    }
  }
  return { name, nameText: name.map((run) => ("text" in run ? run.text : run.latex)).join("") };
}

/**
 * The name is the name node. A document that still stores the name as an
 * attribute is read from that attribute. A formula is its LaTeX source.
 */
function nameOf(node: DocNode): { name: NameRun[]; nameText: string } {
  const first = node.content?.[0];
  if (first?.type === "statementName") return runsOf(first);
  const attr = node.attrs?.name;
  if (typeof attr === "string" && attr.length > 0) return { name: [{ text: attr }], nameText: attr };
  return { name: [], nameText: "" };
}

/**
 * The statements of a document, in document order.
 * A nested statement follows its parent. A statement whose kind or id is not
 * usable is skipped, and its children are still walked.
 */
export function statementOccurrences(
  doc: DocNode,
  allowed?: ReadonlySet<string>,
): {
  id: string;
  kind: string;
  name: NameRun[];
  nameText: string;
  aliases: string[];
}[] {
  const found: {
    id: string;
    kind: string;
    name: NameRun[];
    nameText: string;
    aliases: string[];
  }[] = [];
  const walk = (node: DocNode) => {
    if (node.type === "statement") {
      const kind = node.attrs?.kind;
      const id = node.attrs?.id;
      if (isKind(kind, allowed) && typeof id === "string" && id.length > 0) {
        found.push({ id, kind, ...nameOf(node), aliases: aliasesOf(node.attrs?.aliases) });
      }
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return found;
}

/** A document that holds only the statement with this id, as the stored page holds it, or null when the page has none. */
export function statementDoc(doc: DocNode, id: string): DocNode | null {
  let found: DocNode | null = null;
  const walk = (node: DocNode) => {
    if (found !== null) return;
    if (node.type === "statement" && node.attrs?.id === id) {
      found = node;
      return;
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(upgradeStatements(doc));
  return found === null ? null : { type: "doc", content: [found] };
}

function statementNode(type: NodeType, name: NodeType, paragraph: NodeType, kind: string): ProseNode {
  return type.create({ kind, id: drawStatementId() }, [name.create(), paragraph.create()]);
}

/**
 * The selection a document should open on, when the opening caret stands in a title.
 * The title is set from the menu, so the caret moves into the body.
 * A body that holds text takes a caret at its start. An atom is selected as a node.
 * A caret that is already in the body is left as it is.
 */
export function openedSelection(state: EditorState): Selection | null {
  const selection = state.selection;
  if (!selection.empty) return null;
  const at = selection.$from;
  const parent = at.parent.type.name;
  if ((parent !== "statementName" && parent !== "environmentHead") || at.depth < 2) return null;
  const container = at.node(-1);
  const body = container.childCount > 1 ? container.child(1) : null;
  if (!body) return null;
  const bodyPos = at.before(-1) + 1 + container.child(0).nodeSize;
  const next = selectionInBody(state.doc, bodyPos, body);
  if (next.eq(selection)) return null;
  return next;
}

/** Places the caret at the start of the first body block of the statement at `pos`. */
function landInBody(tr: Transaction, pos: number): Transaction | null {
  const node = tr.doc.nodeAt(pos);
  const name = node?.firstChild;
  const body = node && node.childCount > 1 ? node.child(1) : null;
  if (!node || node.type.name !== "statement" || name?.type.name !== "statementName" || !body?.isTextblock) return null;
  return tr.setSelection(TextSelection.create(tr.doc, pos + 1 + name.nodeSize + 1));
}

function statementTransaction(
  state: EditorState,
  type: NodeType,
  name: NodeType,
  paragraph: NodeType,
  kind: string,
  range?: { from: number; to: number },
): Transaction | null {
  return placeBlock(state, statementNode(type, name, paragraph, kind), {
    range,
    insertAfter: (selection) => !(selection instanceof TextSelection),
    opens: false,
    continues: true,
    land: landInBody,
  });
}

/**
 * Inserts a statement and returns its position.
 * A slash range is deleted. An empty paragraph is replaced. Text before the
 * slash stays, and the statement stands after it. The caret is placed in the
 * body. The result is null when the schema refuses the node.
 */
export function insertStatement(
  editor: Editor,
  kind: string,
  range?: { from: number; to: number },
  allowed?: ReadonlySet<string>,
): number | null {
  const type = editor.state.schema.nodes.statement;
  const name = editor.state.schema.nodes.statementName;
  const paragraph = editor.state.schema.nodes.paragraph;
  if (!type || !name || !paragraph || !isKind(kind, allowed)) return null;
  const tr = statementTransaction(editor.state, type, name, paragraph, kind, range);
  if (!tr) return null;
  editor.view.dispatch(tr);
  const at = editor.state.selection.$from;
  if (at.depth < 2 || at.node(-1).type.name !== "statement") return null;
  return at.before(-1);
}

const bodyTypes = new Set<string>(statementBody);

function nameNode(text: string): DocNode {
  if (text === "") return { type: "statementName" };
  return { type: "statementName", content: [{ type: "text", text }] };
}

function extractStatements(node: DocNode): { node: DocNode | null; lifted: DocNode[] } {
  if (node.type === "statement") return { node: null, lifted: upgradeStatement(node) };
  if (!node.content || node.content.length === 0) return { node, lifted: [] };
  const content: DocNode[] = [];
  const lifted: DocNode[] = [];
  for (const child of node.content) {
    const part = extractStatements(child);
    if (part.node) content.push(part.node);
    lifted.push(...part.lifted);
  }
  if (content.length === 0) return { node: null, lifted };
  return { node: { ...node, content }, lifted };
}

function commentStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const list: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string") list.push(entry);
  }
  return list;
}

function statementAttrs(attrs: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { kind: attrs.kind, id: attrs.id };
  const aliases = aliasesOf(attrs.aliases);
  if (aliases.length > 0) next.aliases = aliases;
  const comments = commentStrings(attrs.comments);
  if (comments.length > 0) next.comments = comments;
  return next;
}

function upgradeStatement(node: DocNode): DocNode[] {
  const attrs = node.attrs ?? {};
  const nameAttr = typeof attrs.name === "string" ? attrs.name : "";
  const children = [...(node.content ?? [])];
  let name: DocNode;
  let rest: DocNode[];
  if (children[0]?.type === "statementName") {
    name = children[0];
    rest = children.slice(1);
  } else {
    name = nameNode(nameAttr);
    rest = children;
  }
  const body: DocNode[] = [];
  const after: DocNode[] = [];
  for (const child of rest) {
    const part = extractStatements(child);
    if (part.node && bodyTypes.has(part.node.type)) body.push(part.node);
    else if (part.node) after.push(part.node);
    after.push(...part.lifted);
  }
  if (body.length === 0) body.push({ type: "paragraph" });
  const statement: DocNode = {
    type: "statement",
    attrs: statementAttrs(attrs),
    content: [name, ...body],
  };
  return [statement, ...after];
}

/**
 * Reads a stored document into the current statement shape.
 * A name attribute becomes the text of the name node. A block the body cannot
 * hold, and a nested statement, move to after the statement. An empty body
 * gains an empty paragraph. A non-empty aliases list is kept, and an empty
 * list is not stored. A comments list is kept when it has a string, and only
 * the string entries are kept. A stored qed mark is removed. A document already
 * in the current shape is unchanged.
 */
export function upgradeStatements(doc: DocNode): DocNode {
  const source = dropQedMarks(doc);
  if (source.type !== "doc") return source;
  const content = (source.content ?? []).flatMap((child) => {
    if (child.type === "statement") return upgradeStatement(child);
    const part = extractStatements(child);
    const nodes: DocNode[] = [];
    if (part.node) nodes.push(part.node);
    nodes.push(...part.lifted);
    return nodes;
  });
  return { ...source, content };
}
