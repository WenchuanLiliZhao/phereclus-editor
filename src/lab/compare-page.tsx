import { useEffect, useState } from "react";
import { TiptapEditor } from "../engines/tiptap/editor.tsx";
import { DiffView } from "./diff-view.tsx";

const INITIAL = "Alpha\n\nBeta\n";

export function ComparePage() {
  const [source, setSource] = useState(INITIAL);
  const [markdown, setMarkdown] = useState("");

  useEffect(() => {
    window.__demo = {
      getMarkdown() {
        return markdown;
      },
      setSource(text) {
        setSource(text);
      },
    };
    return () => {
      delete window.__demo;
    };
  }, [markdown]);

  return (
    <main className="page">
      <h1>Editor</h1>
      <label className="column">
        Fixture
        <textarea
          aria-label="Fixture"
          value={source}
          onChange={(event) => setSource(event.target.value)}
          spellCheck={false}
        />
      </label>
      <section>
        <div data-testid="tiptap-editor">
          <TiptapEditor key={source} markdown={source} onMarkdown={setMarkdown} />
        </div>
        <pre data-testid="tiptap-markdown">{markdown}</pre>
        <DiffView before={source} after={markdown} />
      </section>
    </main>
  );
}
