import type { JSONContent } from "@tiptap/core";
import { DragHandle } from "@tiptap/extension-drag-handle";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import type { DocNode } from "../../document/node.ts";
import { tiptapExtensions } from "./extensions.ts";
import { handleEditorKey } from "./keys.ts";

export function TiptapEditor({
  doc,
  onDoc,
  mentions = [],
}: {
  doc: DocNode;
  onDoc: (doc: DocNode) => void;
  mentions?: readonly { id: string }[];
}) {
  const onDocRef = useRef(onDoc);
  onDocRef.current = onDoc;
  const mentionsRef = useRef(mentions);
  mentionsRef.current = mentions;
  const atMention = (text: string) => text.endsWith("@") && mentionsRef.current.length > 0;

  const [mentionOpen, setMentionOpen] = useState(false);
  const mentionRef = useRef(false);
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
          // The plugin shows this only after a block is under the pointer, and
          // until then the handle sits at the origin of its box.
          handle.style.visibility = "hidden";
          handle.style.pointerEvents = "none";
          return handle;
        },
      }),
    ],
    content: doc as JSONContent,
    onCreate: ({ editor: created }) => {
      const text = created.state.selection.$from.parent.textContent;
      setMentionOpen(atMention(text));
    },
    onUpdate: ({ editor: updated }) => {
      onDocRef.current(updated.getJSON() as DocNode);
      const text = updated.state.selection.$from.parent.textContent;
      setMentionOpen(atMention(text));
    },
  });

  useEffect(() => {
    if (!editor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const used = handleEditorKey(editor, event, {
        mention: mentionRef.current,
        mentionId: mentionsRef.current[0]?.id,
      });
      if (used) setMentionOpen(false);
    };
    editor.view.dom.addEventListener("keydown", onKeyDown, true);
    return () => editor.view.dom.removeEventListener("keydown", onKeyDown, true);
  }, [editor]);

  return (
    <>
      {mentionOpen ? (
        <ul data-testid="mention-menu">
          {mentions.map((mention) => (
            <li key={mention.id}>{mention.id}</li>
          ))}
        </ul>
      ) : null}
      <EditorContent editor={editor} />
    </>
  );
}
