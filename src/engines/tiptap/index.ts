/**
 * The document editor.
 * The window and the lab import this entry. The schema check imports the schema.
 */

export { TiptapEditor } from "./editor/index.tsx";
export { commitPendingEdit, abandonPendingEdit } from "./editor/pending.ts";
export { DeckEditor } from "./deck/editor.tsx";
export { deckHasText } from "./deck/index.ts";
export { upgradeFigures } from "./figure/index.ts";
export type { FigureSources } from "./figure/index.ts";
export { setFormulaMacros } from "./math/face.ts";
export { statementDoc, statementOccurrences, upgradeStatements } from "./statement/index.ts";
export { PREVIEW_DELAY } from "./reference/preview.tsx";
export { caretReport } from "./shared/caret.ts";
export type { CaretReport } from "./shared/caret.ts";
export type { PreviewOf, ReferenceAim, ReferencePreview } from "./reference/preview.tsx";
export type { StatementTarget, StatementTargets } from "./statement/index.ts";
export type { PageTarget, PageTargets } from "../../blocks/page-ref/targets.ts";
