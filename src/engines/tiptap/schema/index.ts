import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import { TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";
import { common, createLowlight } from "lowlight";
import { blockExtensions } from "../../../blocks/registry.ts";
import { OnlyBodyDrop } from "../block/chain.ts";
import { ParagraphContinues } from "../block/continues.ts";
import { BlockMarquee } from "../block/marquee.ts";
import { BlockComment } from "../comment/index.ts";
import { Footnote } from "../comment/footnote.ts";
import { Subsection } from "./heading.ts";
import { InlineFocus } from "./focus.ts";
import { ListMarks } from "../list/marks.ts";
import { PageTable } from "../table/index.ts";
import { BulletList, ListItem, OrderedList } from "../list/index.ts";
import { BlockMathNode, InlineMathNode } from "../math/index.ts";
import { ParagraphOpens } from "../math/opens.ts";
import { MathPreview } from "../math/preview.ts";
import { PageBlockquote } from "../quote/index.ts";
import { Mention } from "./mention.ts";

export { storedJSON } from "./stored.ts";

const lowlight = createLowlight(common);

/**
 * Schema shared by the headless adapter and the React editor.
 * A view that takes no caret, such as the preview of a reference, leaves out
 * the empty paragraph that is kept after a closing block for the caret.
 */
export function tiptapExtensions(options?: { nodeViews?: boolean; caret?: boolean }) {
  return [
    StarterKit.configure({
      blockquote: false,
      codeBlock: false,
      heading: false,
      orderedList: false,
      bulletList: false,
      listItem: false,
      ...(options?.caret === false ? { trailingNode: false as const } : {}),
    }),
    PageBlockquote,
    OrderedList,
    BulletList,
    ListItem,
    ListMarks,
    Subsection,
    CodeBlockLowlight.configure({ lowlight }),
    BlockMathNode,
    InlineMathNode,
    MathPreview,
    ParagraphOpens,
    ParagraphContinues,
    Mention,
    InlineFocus,
    PageTable.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    OnlyBodyDrop,
    BlockMarquee,
    BlockComment,
    Footnote,
    ...blockExtensions(options?.nodeViews === true),
  ];
}
