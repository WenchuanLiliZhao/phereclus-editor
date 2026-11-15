import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";

function toneOf(node: NodeViewProps["node"]): string {
  return typeof node.attrs.tone === "string" && node.attrs.tone.length > 0 ? node.attrs.tone : "note";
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
            updateAttributes({ tone: next });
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
