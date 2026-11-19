import { useEffect, useMemo, useRef, useState } from "react";
import { Sheet } from "phereclus";
import type { DocNode } from "../document/node.ts";
import { statementOccurrences, upgradeStatements, type StatementTarget } from "../engines/tiptap/statements.ts";
import basic from "../../fixtures/docs/basic.json";
import "./demo.ts";
import { TiptapEditor } from "../engines/tiptap/editor.tsx";
import { defaultStatementNumbering, numberStatements, styleOf } from "../numbering/index.ts";
import { labMentions } from "./fake-pm.ts";

const initial = basic as DocNode;

/** The lab can point a reference at a statement that is not on this page. */
const labForeign: StatementTarget = {
  id: "lab-foreign",
  kind: "theorem",
  numeral: "9.9",
  name: [{ text: "Foreign" }],
  nameText: "Foreign",
  aliases: ["abroad"],
  pageId: "other",
  pageTitle: "Other",
};

export function EditorPage() {
  const [source, setSource] = useState(initial);
  const [doc, setDoc] = useState(initial);
  const opens = useRef<{ id: string; where: "current" | "new-tab" }[]>([]);
  const revealed = useRef(false);
  const [reveal, setReveal] = useState<string | null>(null);
  const statementIndex = useMemo(() => {
    const occurrences = statementOccurrences(upgradeStatements(doc));
    const format = styleOf("mathematics").formatStatementNumber;
    const spelled = new Map<string, string>();
    for (const [id, number] of numberStatements(
      occurrences.map((mark) => ({
        id: mark.id,
        kind: mark.kind,
        pageId: "page",
        chain: ["page"],
      })),
      [{ id: "page", children: [] }],
      defaultStatementNumbering(),
    )) {
      spelled.set(id, format(number));
    }
    const targets = new Map<string, StatementTarget>();
    for (const mark of occurrences) {
      targets.set(mark.id, {
        id: mark.id,
        kind: mark.kind,
        numeral: spelled.get(mark.id) ?? "",
        name: mark.name,
        nameText: mark.nameText,
        aliases: mark.aliases,
        pageId: "page",
        pageTitle: "Page",
      });
    }
    // A document that already holds this id keeps its own occurrence.
    if (!targets.has(labForeign.id)) targets.set(labForeign.id, labForeign);
    return { spelled, targets };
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
      statementOpens() {
        return opens.current;
      },
      reveal(id) {
        revealed.current = false;
        setReveal(id);
      },
      statementRevealed() {
        return revealed.current;
      },
      selection() {
        const selected = document.querySelector(".ProseMirror-selectednode");
        if (!(selected instanceof HTMLElement)) return "";
        if (selected.hasAttribute("data-statement")) {
          return `statement:${selected.getAttribute("data-statement-id") ?? ""}`;
        }
        if (selected.hasAttribute("data-statement-ref")) {
          return `statementRef:${selected.getAttribute("data-statement-ref") ?? ""}`;
        }
        return selected.tagName.toLowerCase();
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
        <Sheet variant="documentation">
          <div data-live-reading="">
            <div data-testid="tiptap-editor">
              <TiptapEditor
                key={JSON.stringify(source)}
                doc={upgradeStatements(source)}
                onDoc={setDoc}
                mentions={labMentions}
                statementNumbers={statementIndex.spelled}
                statementTargets={statementIndex.targets}
                pageId="page"
                onOpenStatement={(id, where) => {
                  opens.current.push({ id, where });
                }}
                onOpenLink={(url) => {
                  window.open(url, "_blank", "noopener");
                }}
                reveal={reveal}
                onRevealed={() => {
                  revealed.current = true;
                  setReveal(null);
                }}
              />
            </div>
          </div>
        </Sheet>
        <pre data-testid="doc-json">{JSON.stringify(doc)}</pre>
      </section>
    </main>
  );
}
