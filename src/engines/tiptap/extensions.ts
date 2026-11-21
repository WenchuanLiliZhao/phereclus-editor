import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";
import { common, createLowlight } from "lowlight";
import { blockExtensions } from "../../blocks/registry.ts";
import { OnlyBodyDrop } from "./block-bars.ts";
import { BlockMarquee } from "./block-range.ts";
import { BlockComment } from "./comment.ts";
import { Subsection } from "./heading.ts";
import { InlineFocus } from "./inline-focus.ts";
import { ListMarks } from "./list-marks.ts";
import { BulletList, ListItem, OrderedList } from "./lists.ts";
import { BlockMathNode, InlineMathNode, MathPreview, ParagraphOpens } from "./math.ts";
import { Mention } from "./mention.ts";

const lowlight = createLowlight(common);

/** Schema shared by the headless adapter and the React editor. */
export function tiptapExtensions(options?: { nodeViews?: boolean }) {
  return [
    StarterKit.configure({ codeBlock: false, heading: false, orderedList: false, bulletList: false, listItem: false }),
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
    Mention,
    InlineFocus,
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    OnlyBodyDrop,
    BlockMarquee,
    BlockComment,
    ...blockExtensions(options?.nodeViews === true),
  ];
}
