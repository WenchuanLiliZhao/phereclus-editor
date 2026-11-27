/**
 * The notation of the open notebook, applied to the page that is open.
 */

import { useLayoutEffect } from "react";
import type { Editor } from "@tiptap/core";
import { bindCustomLabels, bindFormLabels, bindStatementWords, macroPreface, readingFaceOf, type NotebookNotation } from "../../../notation/notation.ts";
import { publishReadingFace } from "../../../blocks/reading-face.ts";
import { bindListLabels } from "../../../notation/lists.ts";
import { setFormulaMacros } from "../math/face.ts";
import { repaintFormulas } from "../math/index.ts";

export function usePageNotation(editor: Editor | null, notation: NotebookNotation) {
  useLayoutEffect(() => {
    bindCustomLabels(notation.environments);
    bindStatementWords(notation.words);
    bindFormLabels(notation.forms);
    bindListLabels(notation.lists);
    setFormulaMacros(macroPreface(notation.macros));
    if (!editor || editor.isDestroyed) return;
    editor.view.dom.dataset.referenceInk = notation.reference;
    publishReadingFace(editor, readingFaceOf(notation));
    editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false));
    repaintFormulas(editor.view.dom);
  }, [editor, notation]);
}
