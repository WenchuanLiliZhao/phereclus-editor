import type { Editor } from "@tiptap/core";
import { DragHandle } from "@tiptap/extension-drag-handle";
import type { Node } from "@tiptap/pm/model";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { blockSpecs } from "../../blocks/registry.ts";
import { fakeIssues, issueMention } from "../../data/fake-pm.ts";
import { bindSource, serializeBound, type SourceBinding } from "../../fidelity/bind.ts";
import { childNodes, isEmptyParagraph } from "../pm.ts";
import { tiptapExtensions } from "./extensions.ts";
import { handleEditorKey } from "./keys.ts";

function emit(editor: Editor, binding: SourceBinding<Node>): string {
  return serializeBound(binding, childNodes(editor.state.doc), {
    isPadding: isEmptyParagraph,
    serializeFresh: (node) =>
      editor.storage.markdown.manager.serialize({
        type: "doc",
        content: [node.toJSON()],
      }),
  });
}

export function TiptapEditor({
  markdown,
  onMarkdown,
}: {
  markdown: string;
  onMarkdown: (markdown: string) => void;
}) {
  const onMarkdownRef = useRef(onMarkdown);
  onMarkdownRef.current = onMarkdown;
  const bindingRef = useRef<SourceBinding<Node> | null>(null);

  const [slashOpen, setSlashOpen] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const slashRef = useRef(false);
  const mentionRef = useRef(false);
  slashRef.current = slashOpen;
  mentionRef.current = mentionOpen;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      ...tiptapExtensions({ nodeViews: true }),
      DragHandle.configure({
        render() {
          const handle = document.createElement("button");
          handle.type = "button";
          handle.className = "drag-handle";
          handle.dataset.testid = "drag-handle";
          handle.textContent = "⋮⋮";
          return handle;
        },
      }),
    ],
    content: markdown,
    contentType: "markdown",
    onCreate: ({ editor: created }) => {
      const nodes = childNodes(created.state.doc);
      bindingRef.current = bindSource(markdown, nodes, isEmptyParagraph);
      onMarkdownRef.current(emit(created, bindingRef.current));
      const text = created.state.selection.$from.parent.textContent;
      setSlashOpen(text === "/");
      setMentionOpen(text.endsWith("@"));
    },
    onUpdate: ({ editor: updated }) => {
      if (!bindingRef.current) return;
      onMarkdownRef.current(emit(updated, bindingRef.current));
      const text = updated.state.selection.$from.parent.textContent;
      setSlashOpen(text === "/");
      setMentionOpen(text.endsWith("@"));
    },
  });

  useEffect(() => {
    if (!editor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const used = handleEditorKey(editor, event, {
        slash: slashRef.current,
        mention: mentionRef.current,
      });
      if (used) {
        setSlashOpen(false);
        setMentionOpen(false);
      }
    };
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => editor.view.dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor]);

  return (
    <>
      <button
        type="button"
        data-testid="convert-heading"
        onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        Heading
      </button>
      {slashOpen ? (
        <ul data-testid="slash-menu" className="slash-menu">
          {blockSpecs().map((spec) => (
            <li key={spec.name}>{spec.name}</li>
          ))}
        </ul>
      ) : null}
      {mentionOpen ? (
        <ul data-testid="mention-menu">
          {fakeIssues.map((issue) => (
            <li key={issue.id}>{issueMention(issue)}</li>
          ))}
        </ul>
      ) : null}
      <EditorContent editor={editor} />
    </>
  );
}
