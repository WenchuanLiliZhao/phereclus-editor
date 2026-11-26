/**
 * The faces a host publishes for the statements and environments in one editor.
 * The map is not part of the document, and it is not an undo step.
 * A decoration writes the face onto the block, and the stylesheet reads it.
 */

import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  defaultNotation,
  defaultProofFace,
  readingFaceOf,
  type BodyVoice,
  type FormFace,
  type ReadingFace,
} from "../notation/notation.ts";

export const readingFaceKey = new PluginKey<ReadingFace>("readingFace");

function sameFace(left: ReadingFace, right: ReadingFace): boolean {
  if (left.statements.size !== right.statements.size || left.forms.size !== right.forms.size) return false;
  for (const [kind, body] of left.statements) {
    if (right.statements.get(kind) !== body) return false;
  }
  for (const [kind, face] of left.forms) {
    const other = right.forms.get(kind);
    if (
      other === undefined ||
      other.titleItalic !== face.titleItalic ||
      other.titleBold !== face.titleBold ||
      other.body !== face.body
    ) {
      return false;
    }
  }
  return true;
}

function statementBody(face: ReadingFace, kind: string): BodyVoice {
  return face.statements.get(kind) ?? "normal";
}

function formFace(face: ReadingFace, kind: string): FormFace {
  return face.forms.get(kind) ?? defaultProofFace();
}

function faceDecorations(face: ReadingFace, state: EditorState): DecorationSet {
  const decorations: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    const kind = typeof node.attrs.kind === "string" ? node.attrs.kind : "";
    if (node.type.name === "statement") {
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, { "data-statement-body": statementBody(face, kind) }),
      );
    }
    if (node.type.name === "environment") {
      const form = formFace(face, kind);
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, {
          "data-title-italic": form.titleItalic ? "true" : "false",
          "data-title-bold": form.titleBold ? "true" : "false",
          "data-environment-body": form.body,
        }),
      );
    }
  });
  return DecorationSet.create(state.doc, decorations);
}

/** The plugin that holds the host's faces and writes them onto the blocks. */
export function readingFacePlugin(): Plugin<ReadingFace> {
  return new Plugin({
    key: readingFaceKey,
    state: {
      init: () => readingFaceOf(defaultNotation()),
      apply(tr, value) {
        const meta = tr.getMeta(readingFaceKey);
        if (meta && typeof meta === "object" && "statements" in meta && "forms" in meta) return meta as ReadingFace;
        return value;
      },
    },
    props: {
      decorations(state) {
        const face = readingFaceKey.getState(state);
        if (!face) return null;
        return faceDecorations(face, state);
      },
    },
  });
}

/**
 * Store `face` for the blocks and dispatch one transaction.
 * An unchanged face is left as it is.
 */
export function publishReadingFace(editor: Editor, face: ReadingFace): void {
  if (editor.isDestroyed) return;
  const current = readingFaceKey.getState(editor.state);
  if (current && sameFace(current, face)) return;
  editor.view.dispatch(editor.state.tr.setMeta(readingFaceKey, face).setMeta("addToHistory", false));
}
