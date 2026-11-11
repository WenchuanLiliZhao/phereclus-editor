import { useState } from "react";
import source from "../../fixtures/md/figure-canvas.md?raw";
import { TiptapEditor } from "../engines/tiptap/editor.tsx";
import { DiffView } from "./diff-view.tsx";

export function FigurePage() {
  const [markdown, setMarkdown] = useState("");

  return (
    <main className="page">
      <h1>Figure</h1>
      <div data-testid="figure-editor">
        <TiptapEditor markdown={source} onMarkdown={setMarkdown} />
      </div>
      <pre data-testid="figure-markdown">{markdown}</pre>
      <DiffView before={source} after={markdown} />
    </main>
  );
}
