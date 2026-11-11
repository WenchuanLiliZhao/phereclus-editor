import { CodeBlockLowlight } from "@tiptap/extension-code-block-lowlight";
import { Mathematics } from "@tiptap/extension-mathematics";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { common, createLowlight } from "lowlight";
import { blockExtensions } from "../../blocks/registry.ts";
import { Mention } from "./mention.ts";

const lowlight = createLowlight(common);

/** Schema shared by the headless adapter and the React editor. */
export function tiptapExtensions(options?: { nodeViews?: boolean }) {
  return [
    StarterKit.configure({ codeBlock: false }),
    Markdown,
    CodeBlockLowlight.configure({ lowlight }),
    Mathematics.configure({ katexOptions: { throwOnError: false } }),
    Mention,
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    ...blockExtensions(options?.nodeViews === true),
  ];
}
