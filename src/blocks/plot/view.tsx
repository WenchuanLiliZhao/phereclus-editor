import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";

/**
 * Plot fences stay source text. The product's plot runtime vendors a large
 * drawing kit; this demo does not execute it.
 */
export function PlotView({ node }: NodeViewProps) {
  const code = typeof node.attrs.code === "string" ? node.attrs.code : "";
  return (
    <NodeViewWrapper className="block plot" data-testid="plot-node" data-state="idle">
      <pre>{code}</pre>
    </NodeViewWrapper>
  );
}
