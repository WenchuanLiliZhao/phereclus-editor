import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";

export function ToggleView({ node, selected }: NodeViewProps) {
  const [open, setOpen] = useState(true);
  const attrs = node.attrs.attrs as Record<string, string> | undefined;
  const title = attrs?.title || "Details";
  const state = selected ? "selected" : "idle";
  return (
    <NodeViewWrapper className={`block toggle ${state}`} data-testid="toggle-node" data-open={open}>
      <button type="button" onClick={() => setOpen((value) => !value)}>
        {title}
      </button>
      <div hidden={!open}>
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
}
