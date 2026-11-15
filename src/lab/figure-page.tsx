import { useState } from "react";
import type { DocNode } from "../document/node.ts";
import figure from "../../fixtures/docs/figure.json";
import { TiptapEditor } from "../engines/tiptap/editor.tsx";
import { labMentions } from "./fake-pm.ts";

const initial = figure as DocNode;

export function FigurePage() {
  const [doc, setDoc] = useState(initial);

  return (
    <main className="page">
      <h1>Figure</h1>
      <div data-testid="figure-editor">
        <TiptapEditor doc={initial} onDoc={setDoc} mentions={labMentions} />
      </div>
      <pre data-testid="doc-json">{JSON.stringify(doc)}</pre>
    </main>
  );
}
