import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import mermaid from "mermaid";
import { useEffect, useId, useRef, useState } from "react";

mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });

export function MermaidView({ node, updateAttributes, selected }: NodeViewProps) {
  const code = typeof node.attrs.code === "string" ? node.attrs.code : "";
  const [editing, setEditing] = useState(false);
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);
  const reactId = useId().replaceAll(":", "");
  const host = useRef<HTMLDivElement>(null);
  const state = failed ? "error" : editing ? "editing" : selected ? "selected" : "idle";

  useEffect(() => {
    if (editing) return;
    let cancelled = false;
    void mermaid
      .render(`mermaid-${reactId}`, code)
      .then((result) => {
        if (!cancelled) {
          setSvg(result.svg);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [code, editing, reactId]);

  useEffect(() => {
    const target = host.current;
    if (!target || editing || failed || !svg) return;
    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    const root = parsed.documentElement;
    target.replaceChildren();
    if (root.tagName.toLowerCase() === "svg") target.append(document.importNode(root, true));
  }, [editing, failed, svg]);

  return (
    <NodeViewWrapper className={`block mermaid ${state}`} data-testid="mermaid-node" data-state={state}>
      {editing ? (
        <textarea
          aria-label="Mermaid source"
          value={code}
          onChange={(event) => updateAttributes({ code: event.target.value })}
          onBlur={() => setEditing(false)}
        />
      ) : (
        <button type="button" onClick={() => setEditing(true)}>
          {failed ? "Diagram failed" : "Edit diagram"}
        </button>
      )}
      {!editing && !failed ? <div ref={host} /> : null}
    </NodeViewWrapper>
  );
}
