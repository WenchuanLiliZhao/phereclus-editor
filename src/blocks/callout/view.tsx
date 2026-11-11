import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";

function toneOf(node: NodeViewProps["node"]): string {
  const attrs = node.attrs.attrs as Record<string, string> | undefined;
  return attrs?.tone || "note";
}

export function CalloutView({ node, selected, updateAttributes }: NodeViewProps) {
  const tone = toneOf(node);
  const broken = tone !== "note" && tone !== "warning";
  const state = broken ? "error" : selected ? "selected" : "idle";
  return (
    <NodeViewWrapper className={`block callout ${state}`} data-testid="callout-node" data-state={state}>
      {broken ? <p>Missing tone.</p> : null}
      <label>
        Tone
        <select
          aria-label="Callout tone"
          value={tone === "warning" ? "warning" : "note"}
          onChange={(event) => {
            const next = event.target.value === "warning" ? "warning" : "note";
            const attrs = (node.attrs.attrs as Record<string, string> | undefined) ?? {};
            updateAttributes({ attrs: { ...attrs, tone: next } });
          }}
        >
          <option value="note">note</option>
          <option value="warning">warning</option>
        </select>
      </label>
      <NodeViewContent />
    </NodeViewWrapper>
  );
}
