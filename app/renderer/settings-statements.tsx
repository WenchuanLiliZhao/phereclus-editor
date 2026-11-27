/**
 * The statements of the folder.
 * The preset statements and the statements the folder adds stand on one page.
 */

import { useState } from "react";
import { Button } from "../../src/components/button";
import { Dropdown } from "../../src/components/dropdown";
import {
  defaultNumbering,
  numberStatements,
  styleOf,
  type BookStyle,
  type NumberingSettings,
  type NumberNode,
  type StatementCounter,
  type StatementKind,
  type StatementNumbering,
  statementKinds,
} from "../../src/numbering/index.ts";
import {
  builtinEnvironments,
  statementWord,
  type BodyVoice,
  type BuiltinEnvironment,
  type CustomEnvironment,
  type NotebookNotation,
} from "../../src/notation/notation.ts";
import { BodyMenu, carry } from "./settings-form.tsx";
import styles from "./notebook-settings.module.scss";

function replaceCounter(
  statements: StatementNumbering,
  kind: StatementKind,
  counter: StatementCounter,
): StatementNumbering {
  return { ...statements, [kind]: counter };
}

function releaseCounter(counter: StatementCounter, id: string): StatementCounter {
  if (counter.relation === "share" && counter.with === id) return { relation: "page" };
  return counter;
}

function counterKey(counter: StatementCounter): string {
  if (counter.relation === "share") return `share:${counter.with}`;
  return counter.relation;
}

function counterLabel(counter: StatementCounter, notation: NotebookNotation): string {
  if (counter.relation === "book") return "Through the book";
  if (counter.relation === "page") return "Within the page";
  if (counter.relation === "share") return `Share with ${statementWord(counter.with, notation)}`;
  return "Under the previous statement";
}

type CounterRow = { id: string; counter: StatementCounter };

function counterRows(statements: StatementNumbering, environments: readonly CustomEnvironment[]): CounterRow[] {
  return [
    ...builtinEnvironments.map((item) => ({ id: item.id, counter: statements[item.id] })),
    ...environments.map((item) => ({ id: item.id, counter: item.counter })),
  ];
}

function counterRepeats(rows: readonly CounterRow[]): boolean {
  const byId = new Map(rows.map((row) => [row.id, row.counter]));
  for (const start of rows) {
    const seen = new Set<string>();
    let current = start.id;
    for (let guard = 0; guard < rows.length + 1; guard += 1) {
      if (seen.has(current)) return true;
      seen.add(current);
      const counter = byId.get(current);
      if (counter === undefined || counter.relation !== "share") break;
      if (!byId.has(counter.with)) break;
      current = counter.with;
    }
  }
  return false;
}

function counterChoices(
  statements: StatementNumbering,
  notation: NotebookNotation,
  id: string,
): { key: string; label: string; counter: StatementCounter }[] {
  const environments = notation.environments;
  const rows = counterRows(statements, environments);
  const candidates: StatementCounter[] = [{ relation: "book" }, { relation: "page" }, { relation: "sub" }];
  for (const other of rows) {
    if (other.id === id) continue;
    candidates.push({ relation: "share", with: other.id });
  }
  const found: { key: string; label: string; counter: StatementCounter }[] = [];
  for (const counter of candidates) {
    const next = rows.map((row) => (row.id === id ? { id, counter } : row));
    if (counterRepeats(next)) continue;
    found.push({ key: counterKey(counter), label: counterLabel(counter, notation), counter });
  }
  return found;
}

/**
 * The sample the line under the counters is drawn on: the second page under
 * the first chapter of a book, so the page reads 1.2. Each notebook still spells
 * the prefix of a statement with its own page numbering.
 */
const schematicRoots: readonly NumberNode[] = [
  {
    id: "schematic-chapter",
    children: [
      { id: "schematic-first", children: [] },
      { id: "schematic-page", children: [] },
    ],
  },
];

function schematicLine(statements: StatementNumbering, notation: NotebookNotation): string {
  const style: BookStyle = "mathematics";
  const numbering: NumberingSettings = { ...defaultNumbering(), enabled: true };
  const environments = notation.environments;
  const order = [...builtinEnvironments.map((item) => item.id), ...environments.map((item) => item.id)];
  const occurrences = order.map((kind) => ({
    id: kind,
    kind,
    pageId: "schematic-page",
    chain: ["schematic-chapter", "schematic-page"],
  }));
  const numbers = numberStatements(occurrences, schematicRoots, statements, numbering, environments);
  const spelling = styleOf(style);
  return order
    .map((kind) => {
      const number = numbers.get(kind);
      const label = statementWord(kind, notation);
      if (number === undefined) return label;
      return `${label} ${spelling.formatStatementNumber(number)}`;
    })
    .join(", ");
}

function CounterMenu({
  name,
  current,
  choices,
  notation,
  onSelect,
}: {
  name: string;
  current: StatementCounter;
  choices: { key: string; label: string; counter: StatementCounter }[];
  notation: NotebookNotation;
  onSelect: (counter: StatementCounter) => void;
}) {
  return (
    <Dropdown
      size="medium"
      items={choices.map((row) => ({
        key: row.key,
        label: row.label,
        selected: row.key === counterKey(current),
        onSelect: () => onSelect(row.counter),
      }))}
      trigger={
        <Button type="button" variant="outlined" size="medium" aria-label={`${name} counter`}>
          {counterLabel(current, notation)}
        </Button>
      }
    />
  );
}

export function StatementSettings({
  statements,
  notation,
  onStatements,
  onNotation,
}: {
  statements: StatementNumbering;
  notation: NotebookNotation;
  onStatements: (next: StatementNumbering) => void;
  onNotation: (next: NotebookNotation) => void;
}) {
  const environments = notation.environments;

  function replaceCustom(index: number, next: CustomEnvironment) {
    onNotation(carry(notation, { environments: environments.map((item, place) => (place === index ? next : item)) }));
  }

  function removeCustom(id: string) {
    let released = statements;
    for (const kind of statementKinds) {
      const counter = releaseCounter(released[kind], id);
      if (counter !== released[kind]) released = { ...released, [kind]: counter };
    }
    if (released !== statements) onStatements(released);
    onNotation(
      carry(notation, {
        environments: environments
          .filter((item) => item.id !== id)
          .map((item) => {
            const counter = releaseCounter(item.counter, id);
            return counter === item.counter ? item : { ...item, counter };
          }),
      }),
    );
  }

  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Statements</div>
      {builtinEnvironments.map((item) => (
        <PresetStatementRow
          key={item.id}
          item={item}
          word={notation.words[item.id]}
          body={notation.voices[item.id]}
          current={statements[item.id]}
          choices={counterChoices(statements, notation, item.id)}
          notation={notation}
          onWord={(word) => onNotation({ ...notation, words: { ...notation.words, [item.id]: word } })}
          onBody={(body) => onNotation({ ...notation, voices: { ...notation.voices, [item.id]: body } })}
          onCounter={(counter) => onStatements(replaceCounter(statements, item.id, counter))}
        />
      ))}
      {environments.map((item, index) => (
        <CustomStatementRow
          key={item.id}
          item={item}
          choices={counterChoices(statements, notation, item.id)}
          notation={notation}
          onChange={(next) => replaceCustom(index, next)}
          onRemove={() => removeCustom(item.id)}
        />
      ))}
      <Button
        type="button"
        variant="outlined"
        size="medium"
        onClick={() => {
          const id = freshStatementId(environments);
          onNotation(
            carry(notation, {
              environments: [
                ...environments,
                { id, label: freshStatementLabel(id), description: "", counter: { relation: "share", with: "theorem" }, body: "normal" },
              ],
            }),
          );
        }}
      >
        New statement
      </Button>
      <div className={styles.line}>{schematicLine(statements, notation)}</div>
    </div>
  );
}


function freshStatementId(environments: readonly CustomEnvironment[]): string {
  const used = new Set(environments.map((item) => item.id));
  if (!used.has("statement")) return "statement";
  let index = 2;
  while (used.has(`statement${index}`)) index += 1;
  return `statement${index}`;
}

function freshStatementLabel(id: string): string {
  if (id === "statement") return "Statement";
  return `Statement ${id.slice("statement".length)}`;
}

function PresetStatementRow({
  item,
  word,
  body,
  current,
  choices,
  notation,
  onWord,
  onBody,
  onCounter,
}: {
  item: BuiltinEnvironment;
  word: string;
  body: BodyVoice;
  current: StatementCounter;
  choices: { key: string; label: string; counter: StatementCounter }[];
  notation: NotebookNotation;
  onWord: (word: string) => void;
  onBody: (body: BodyVoice) => void;
  onCounter: (counter: StatementCounter) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so this control is native. A rule inside the spec would use a control the package exports. */}
      <input
        className={styles.text}
        type="text"
        aria-label={`${item.label} word`}
        value={draft ?? word}
        onChange={(event) => {
          const value = event.target.value.trim();
          if (value === "") {
            setDraft(event.target.value);
            return;
          }
          setDraft(null);
          if (value !== word) onWord(value);
        }}
        onBlur={() => setDraft(null)}
      />
      <p className={styles.accountCopy}>{item.description}</p>
      <CounterMenu
        name={item.label}
        current={current}
        choices={choices}
        notation={notation}
        onSelect={onCounter}
      />
      <BodyMenu name={item.label} body={body} onBody={onBody} />
    </div>
  );
}

function CustomStatementRow({
  item,
  choices,
  notation,
  onChange,
  onRemove,
}: {
  item: CustomEnvironment;
  choices: { key: string; label: string; counter: StatementCounter }[];
  notation: NotebookNotation;
  onChange: (next: CustomEnvironment) => void;
  onRemove: () => void;
}) {
  const [labelDraft, setLabelDraft] = useState<string | null>(null);
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so these controls are native. A rule inside the spec would use a control the package exports. */}
      <input
        className={styles.text}
        type="text"
        aria-label="Statement"
        value={labelDraft ?? item.label}
        onChange={(event) => {
          const value = event.target.value.trim();
          if (value === "") {
            setLabelDraft(event.target.value);
            return;
          }
          setLabelDraft(null);
          if (value !== item.label) onChange({ ...item, label: value });
        }}
        onBlur={() => setLabelDraft(null)}
      />
      <textarea
        className={styles.account}
        aria-label="Statement account"
        rows={2}
        value={item.description}
        onChange={(event) => onChange({ ...item, description: event.target.value })}
      />
      <CounterMenu
        name={item.label}
        current={item.counter}
        choices={choices}
        notation={notation}
        onSelect={(counter) => onChange({ ...item, counter })}
      />
      <BodyMenu name={item.label} body={item.body} onBody={(body) => onChange({ ...item, body })} />
      <Button type="button" variant="outlined" size="medium" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

