import { useEffect, useMemo, useState } from "react";
import type { DocNode } from "../document/node.ts";
import { statementOccurrences, upgradeStatements } from "../engines/tiptap/statements.ts";
import basic from "../../fixtures/docs/basic.json";
import "./demo.ts";
import { TiptapEditor } from "../engines/tiptap/editor.tsx";
import { defaultStatementNumbering, numberStatements, styleOf } from "../numbering/index.ts";
import { labMentions } from "./fake-pm.ts";

const initial = basic as DocNode;

export function EditorPage() {
  const [source, setSource] = useState(initial);
  const [doc, setDoc] = useState(initial);
  const statementNumbers = useMemo(() => {
    const occurrences = statementOccurrences(upgradeStatements(doc)).map((mark) => ({
      id: mark.id,
      kind: mark.kind,
      pageId: "page",
      chain: ["page"],
    }));
    const format = styleOf("mathematics").formatStatementNumber;
    const spelled = new Map<string, string>();
    for (const [id, number] of numberStatements(
      occurrences,
      [{ id: "page", children: [] }],
      defaultStatementNumbering(),
    )) {
      spelled.set(id, format(number));
    }
    return spelled;
  }, [doc]);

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
          <TiptapEditor
            key={JSON.stringify(source)}
            doc={upgradeStatements(source)}
            onDoc={setDoc}
            mentions={labMentions}
            statementNumbers={statementNumbers}
          />
        </div>
        <pre data-testid="doc-json">{JSON.stringify(doc)}</pre>
      </section>
    </main>
  );
}
