import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Component, Suspense, useState, type ReactNode } from "react";
import { figureComponent } from "./sources.ts";
import styles from "./view.module.css";

class FigureBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? <p>Figure failed.</p> : this.props.children;
  }
}

/**
 * Runs the figure in the editor's own document. The product runs it in a
 * sandboxed iframe, because the code arrives through git or from an agent.
 */
export function FigureView({ node, selected, editor, getPos }: NodeViewProps) {
  const [failed, setFailed] = useState(false);
  const select = () => {
    const pos = getPos();
    if (typeof pos === "number") editor.chain().focus().setNodeSelection(pos).run();
  };
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  const src = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const Figure = figureComponent(src);
  const state = !Figure || failed ? "error" : selected ? "selected" : "idle";

  return (
    <NodeViewWrapper
      as="figure"
      className={`block figure ${styles.figure}`}
      data-testid="figure-node"
      data-state={state}
      onClick={select}
    >
      {Figure ? (
        <FigureBoundary onError={() => setFailed(true)}>
          <Suspense fallback={<p>Loading figure.</p>}>
            <Figure />
          </Suspense>
        </FigureBoundary>
      ) : (
        <p>Unknown figure {src ? `"${src}"` : "(no src)"}.</p>
      )}
      {caption.length > 0 ? <figcaption>{caption}</figcaption> : null}
    </NodeViewWrapper>
  );
}
