/**
 * Numbered statements.
 * The block draws the head. This module reads the occurrences and inserts the node.
 * The number is not stored on the node.
 */

import type { Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as ProseNode, type NodeType } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { drawStatementId } from "../../blocks/statement/id.ts";
import { statementBody } from "../../blocks/statement/index.ts";
import { aliasesOf, type NameRun } from "../../blocks/statement/targets.ts";
import type { DocNode } from "../../document/node.ts";

export type { NameRun, StatementTarget, StatementTargets } from "../../blocks/statement/targets.ts";
export { publishStatementTargets, readStatementTargets } from "../../blocks/statement/targets.ts";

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
  return value === "theorem" || value === "definition" || value === "lemma" || value === "axiom";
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

function holds(tr: Transaction): boolean {
  try {
    tr.doc.check();
    return true;
  } catch {
    return false;
  }
}

function statementNode(type: NodeType, name: NodeType, paragraph: NodeType, kind: string): ProseNode {
  return type.create({ kind, id: drawStatementId() }, [name.create(), paragraph.create()]);
}

/**
 * The selection a document should open on, when the opening caret stands in an empty name.
 * That caret draws the name prompt. The name was not being edited, so the caret moves into the body.
 * A name that holds text is left as it is, and so is a caret that is already in the body.
 */
export function openedSelection(state: EditorState): TextSelection | null {
  const selection = state.selection;
  if (!selection.empty) return null;
  const at = selection.$from;
  if (at.parent.type.name !== "statementName" || at.parent.content.size !== 0) return null;
  const next = TextSelection.near(state.doc.resolve(at.after()), 1);
  if (!(next instanceof TextSelection)) return null;
  if (next.$from.parent.type.name === "statementName" || next.eq(selection)) return null;
  return next;
}

/** Places the caret at the start of the name of the statement at `pos`. */
function caretInName(tr: Transaction, pos: number): Transaction | null {
  const node = tr.doc.nodeAt(pos);
  if (!node || node.type.name !== "statement" || node.firstChild?.type.name !== "statementName") return null;
  return tr.setSelection(TextSelection.create(tr.doc, pos + 2));
}

function statementTransaction(
  state: EditorState,
  type: NodeType,
  name: NodeType,
  paragraph: NodeType,
  kind: string,
  range?: { from: number; to: number },
): Transaction | null {
  const selection = state.selection;
  if (!range && !(selection instanceof TextSelection)) {
    const pos = selection.to;
    const tr = caretInName(state.tr.insert(pos, statementNode(type, name, paragraph, kind)), pos);
    return tr && holds(tr) ? tr : null;
  }

  let tr = state.tr;
  if (range) tr = tr.delete(range.from, range.to);
  else if (!selection.empty) {
    if (!selection.$from.sameParent(selection.$to)) return null;
    tr = tr.delete(selection.from, selection.to);
  }

  const at = tr.selection.$from;
  const parent = at.parent;
  if (!parent.isTextblock) return null;
  const node = statementNode(type, name, paragraph, kind);
  const start = at.before();
  const end = at.after();
  const left = parent.cut(0, at.parentOffset);
  const right = parent.cut(at.parentOffset);
  const parts: ProseNode[] = [];
  if (left.content.size > 0) parts.push(parent.type.create(parent.attrs, left.content));
  parts.push(node);
  if (right.content.size > 0) parts.push(parent.type.create(parent.attrs, right.content));

  let pos = start;
  if (left.content.size > 0) pos += parent.type.create(parent.attrs, left.content).nodeSize;
  try {
    tr.doc.replace(start, end, new Slice(Fragment.from(parts), 0, 0)).check();
  } catch {
    const fallback = caretInName(tr.insert(end, node), end);
    return fallback && holds(fallback) ? fallback : null;
  }
  const replaced = caretInName(tr.replaceWith(start, end, Fragment.from(parts)), pos);
  return replaced && holds(replaced) ? replaced : null;
}

/**
 * Inserts a statement and returns its position.
 * A slash range is deleted. An empty paragraph is replaced. Text before the
 * slash stays, and the statement stands after it. The caret is placed in the
 * empty name. The result is null when the schema refuses the node.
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
  if (at.parent.type.name !== "statementName") return null;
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
 * the string entries are kept. A document already in the current shape is unchanged.
 */
export function upgradeStatements(doc: DocNode): DocNode {
  if (doc.type !== "doc") return doc;
  const content = (doc.content ?? []).flatMap((child) => {
    if (child.type === "statement") return upgradeStatement(child);
    const part = extractStatements(child);
    const nodes: DocNode[] = [];
    if (part.node) nodes.push(part.node);
    nodes.push(...part.lifted);
    return nodes;
  });
  return { ...doc, content };
}
