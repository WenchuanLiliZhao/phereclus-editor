import { useEffect, useState } from "react";
import type { DocNode } from "../document/node.ts";
import basic from "../../fixtures/docs/basic.json";
import "./demo.ts";
import { TiptapEditor } from "../engines/tiptap/editor.tsx";
import { labMentions } from "./fake-pm.ts";

const initial = basic as DocNode;

export function EditorPage() {
  const [source, setSource] = useState(initial);
  const [doc, setDoc] = useState(initial);

  useEffect(() => {
    window.__demo = {
      getDoc() {
        return doc;
      },
      setDoc(next) {
        setSource(next);
        setDoc(next);
      },
    };
    return () => {
      delete window.__demo;
    };
  }, [doc]);

  return (
    <main className="page">
      <h1>Editor</h1>
      <section>
        <div data-testid="tiptap-editor">
          <TiptapEditor key={JSON.stringify(source)} doc={source} onDoc={setDoc} mentions={labMentions} />
        </div>
        <pre data-testid="doc-json">{JSON.stringify(doc)}</pre>
      </section>
    </main>
  );
}
