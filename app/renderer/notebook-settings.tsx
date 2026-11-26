/**
 * The settings of one notebook, and the notation groups the workspace settings draw.
 * The sheet of a notebook holds the numbering of its pages.
 * Statements, environments, marks, macros, and the labels of lists are the workspace's. They are drawn
 * here and placed on the workspace settings. A notebook does not replace them.
 * The window owns the saved value.
 */

import { useState, type JSX, type KeyboardEvent } from "react";
import { Button, Dropdown, Masthead, Pop, Sheet } from "phereclus";
import { UNTITLED_TITLE, type PageNode } from "../contract.ts";
import {
  defaultNumbering,
  numberStatements,
  styleOf,
  type BookStyle,
  type LevelRule,
  type NumberingSettings,
  type NumberNode,
  type NumeralFormat,
  type StatementCounter,
  type StatementKind,
  type StatementNumbering,
  statementKinds,
} from "../../src/numbering/index.ts";
import { spellLabel, type ListFont } from "../../src/notation/lists.ts";
import {
  builtinEnvironments,
  builtinForms,
  defaultProofFace,
  presetMarks,
  statementWord,
  type BodyVoice,
  type BuiltinEnvironment,
  type CustomEnvironment,
  type FormFace,
  type NotebookForm,
  type NotebookMacro,
  type NotebookNotation,
} from "../../src/notation/notation.ts";
import styles from "./notebook-settings.module.scss";
import warning from "./warning.module.scss";

/** The words that confirm deletion of a notebook. Any other text leaves the notebook where it is. */
const deletePhrase = "I know what I am doing";

/** A notation patch that keeps the lists the patch does not name. */
function carry(
  notation: NotebookNotation,
  patch: Partial<Pick<NotebookNotation, "environments" | "forms" | "macros">>,
): NotebookNotation {
  return {
    words: notation.words,
    voices: notation.voices,
    faces: notation.faces,
    environments: patch.environments ?? notation.environments,
    forms: patch.forms ?? notation.forms,
    macros: patch.macros ?? notation.macros,
    lists: notation.lists,
  };
}

/** What the notebook settings view is given. The window owns the saved value. */
export type NotebookSettingsViewProps = {
  title: string;
  settings: NumberingSettings;
  tree: readonly PageNode[];
  onSettings: (next: NumberingSettings) => void;
  onDelete: () => void;
};

const formats: readonly { value: NumeralFormat; label: string }[] = [
  { value: "arabic", label: "1" },
  { value: "roman", label: "i" },
  { value: "Roman", label: "I" },
  { value: "alph", label: "a" },
  { value: "Alph", label: "A" },
];

/** A level rule in a new object. */
function copyRule(rule: LevelRule): LevelRule {
  return { format: rule.format, shownBelow: rule.shownBelow, restarts: rule.restarts };
}

/**
 * A settings value the view can hand back.
 * The arrays are new, and the given settings are left unchanged.
 */
function nextSettings(settings: NumberingSettings, patch: Partial<NumberingSettings>): NumberingSettings {
  return {
    enabled: patch.enabled !== undefined ? patch.enabled : settings.enabled,
    mainFrom: patch.mainFrom !== undefined ? patch.mainFrom : settings.mainFrom,
    appendixFrom: patch.appendixFrom !== undefined ? patch.appendixFrom : settings.appendixFrom,
    backFrom: patch.backFrom !== undefined ? patch.backFrom : settings.backFrom,
    join: patch.join !== undefined ? patch.join : settings.join,
    main: (patch.main !== undefined ? patch.main : settings.main).map(copyRule),
    appendix: (patch.appendix !== undefined ? patch.appendix : settings.appendix).map(copyRule),
    unnumbered: [...(patch.unnumbered !== undefined ? patch.unnumbered : settings.unnumbered)],
  };
}

function shownTitle(title: string): string {
  return title.length === 0 ? UNTITLED_TITLE : title;
}

function ruleAt(rules: readonly LevelRule[], index: number, patch: Partial<LevelRule>): LevelRule[] {
  return rules.map((rule, place) => (place === index ? { ...copyRule(rule), ...patch } : copyRule(rule)));
}

function NativeCheck({
  name,
  checked,
  onChange,
}: {
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.check}>
      {/* Departs from the spec. The package exports no checkbox, so this control is a native checkbox. A rule inside the spec would use a control the package exports. */}
      <input
        type="checkbox"
        aria-label={name}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {name}
    </label>
  );
}

function RootMenu({
  name,
  tree,
  selectedId,
  allowNone,
  onChoose,
}: {
  name: string;
  tree: readonly PageNode[];
  selectedId: string | null;
  allowNone: boolean;
  onChoose: (id: string | null) => void;
}) {
  const selected = tree.find((node) => node.id === selectedId) ?? null;
  const disabled = !allowNone && tree.length === 0;
  const chosenId = allowNone ? (selected?.id ?? null) : (selected?.id ?? tree[0]?.id ?? null);
  let shown = UNTITLED_TITLE;
  if (!disabled && selected !== null) shown = shownTitle(selected.title);
  else if (!disabled && !allowNone && tree[0] !== undefined) shown = shownTitle(tree[0].title);
  else if (!disabled && allowNone) shown = "None";

  return (
    <div className={styles.field}>
      <span className={styles.fieldName}>{name}</span>
      <Dropdown
        size="medium"
        items={[
          ...(allowNone
            ? [
                {
                  key: "none",
                  label: "None",
                  selected: chosenId === null,
                  onSelect: () => onChoose(null),
                },
              ]
            : []),
          ...tree.map((node) => ({
            key: node.id,
            label: shownTitle(node.title),
            selected: node.id === chosenId,
            onSelect: () => onChoose(node.id),
          })),
        ]}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label={name} disabled={disabled}>
            {shown}
          </Button>
        }
      />
    </div>
  );
}

function LevelGroup({
  kind,
  rules,
  onRules,
}: {
  kind: "main" | "appendix";
  rules: readonly LevelRule[];
  onRules: (next: readonly LevelRule[]) => void;
}) {
  const heading = kind === "main" ? "Main matter" : "Appendix";
  const levelName = kind === "main" ? "Main matter level" : "Appendix level";
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>{heading}</div>
      {rules.map((rule, index) => {
        const level = index + 1;
        const spelling = formats.find((item) => item.value === rule.format)?.label ?? rule.format;
        const canRemove = kind === "appendix" || rules.length > 1;
        return (
          <div key={level} className={styles.level}>
            <Dropdown
              size="medium"
              items={formats.map((item) => ({
                key: item.value,
                label: item.label,
                selected: item.value === rule.format,
                onSelect: () => onRules(ruleAt(rules, index, { format: item.value })),
              }))}
              trigger={
                <Button type="button" variant="outlined" size="medium" aria-label={`${levelName} ${level}`}>
                  {spelling}
                </Button>
              }
            />
            <NativeCheck
              name="Shown in lower numbers"
              checked={rule.shownBelow}
              onChange={(shownBelow) => onRules(ruleAt(rules, index, { shownBelow }))}
            />
            {index === 0 ? null : (
              <NativeCheck
                name="Restarts under the level above"
                checked={rule.restarts}
                onChange={(restarts) => onRules(ruleAt(rules, index, { restarts }))}
              />
            )}
            {canRemove ? (
              <Button
                type="button"
                variant="ghost"
                size="medium"
                aria-label={`Remove ${kind} level ${level}`}
                onClick={() => onRules(rules.filter((_, place) => place !== index).map(copyRule))}
              >
                Remove
              </Button>
            ) : null}
          </div>
        );
      })}
      <Button
        type="button"
        variant="ghost"
        size="medium"
        onClick={() => onRules([...rules.map(copyRule), { format: "arabic", shownBelow: true, restarts: true }])}
      >
        {kind === "main" ? "Add main level" : "Add appendix level"}
      </Button>
    </div>
  );
}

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

function StatementSettings({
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

function NotebookDelete({ title, onDelete }: { title: string; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState("");
  const shown = title.length === 0 ? UNTITLED_TITLE : title;
  const confirmed = phrase === deletePhrase;

  function close() {
    setOpen(false);
    setPhrase("");
  }

  function confirm() {
    if (!confirmed) return;
    close();
    onDelete();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.key !== "Enter") return;
    event.preventDefault();
    confirm();
  }

  return (
    <>
      <Button
        type="button"
        variant="contained"
        size="medium"
        className={warning.button}
        onClick={() => setOpen(true)}
      >
        Delete notebook
      </Button>
      <Pop open={open} label="Delete notebook" onClose={close}>
        <p className={warning.copy}>{`Delete "${shown}".`}</p>
        <p className={warning.copy}>
          This moves the notebook, and every page it holds, to the system trash. The notebook leaves this library.
          The system trash can restore it. Until then this window will not open it.
        </p>
        <p className={warning.copy}>
          Type <code>{deletePhrase}</code> to confirm.
        </p>
        {/* Departs from the spec. The package exports no text field, so this control is a native input. A rule inside the spec would use a control the package exports. */}
        <input
          className={styles.phrase}
          type="text"
          aria-label="Confirmation"
          value={phrase}
          onChange={(event) => setPhrase(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button
          type="button"
          variant="contained"
          size="medium"
          className={`${warning.button} ${warning.confirm}`}
          disabled={!confirmed}
          onClick={confirm}
        >
          Delete notebook
        </Button>
      </Pop>
    </>
  );
}

/** The next statement id. The id stays when the label changes, so a statement keeps its kind. */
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

/** The next macro name. A name is letters, and it is the command without a backslash. */
function freshMacroName(macros: readonly NotebookMacro[]): string {
  const used = new Set(macros.map((item) => item.name));
  let name = "macro";
  while (used.has(name)) name += "a";
  return name;
}

function MacroRow({
  item,
  taken,
  onChange,
  onRemove,
}: {
  item: NotebookMacro;
  taken: ReadonlySet<string>;
  onChange: (next: NotebookMacro) => void;
  onRemove: () => void;
}) {
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [countDraft, setCountDraft] = useState<string | null>(null);
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so these controls are native. A rule inside the spec would use a control the package exports. */}
      <label className={styles.field}>
        <span className={styles.fieldName}>Command</span>
        <input
          className={`${styles.text} ${styles.code}`}
          type="text"
          aria-label="Command"
          placeholder="Letters, no backslash"
          spellCheck={false}
          value={nameDraft ?? item.name}
          onChange={(event) => {
            const value = event.target.value;
            if (!/^[A-Za-z]+$/.test(value) || taken.has(value)) {
              setNameDraft(value);
              return;
            }
            setNameDraft(null);
            onChange({ ...item, name: value });
          }}
          onBlur={() => setNameDraft(null)}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldName}>Arguments</span>
        <input
          className={`${styles.text} ${styles.code} ${styles.count}`}
          type="text"
          inputMode="numeric"
          aria-label="Arguments"
          placeholder="0–9"
          spellCheck={false}
          value={countDraft ?? String(item.arguments)}
          onChange={(event) => {
            const value = event.target.value;
            if (!/^[0-9]$/.test(value)) {
              setCountDraft(value);
              return;
            }
            setCountDraft(null);
            onChange({ ...item, arguments: Number(value) });
          }}
          onBlur={() => setCountDraft(null)}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldName}>Renders as</span>
        <textarea
          className={`${styles.account} ${styles.code}`}
          aria-label="Render target"
          placeholder="TeX, with #1 for the first argument"
          spellCheck={false}
          rows={2}
          value={item.definition}
          onChange={(event) => onChange({ ...item, definition: event.target.value })}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldName}>Account</span>
        <textarea
          className={styles.account}
          aria-label="Macro account"
          placeholder="What this command is"
          rows={2}
          value={item.description}
          onChange={(event) => onChange({ ...item, description: event.target.value })}
        />
      </label>
      <Button type="button" variant="outlined" size="medium" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

const BODY_VOICES: { key: string; label: string; body: BodyVoice }[] = [
  { key: "normal", label: "Normal", body: "normal" },
  { key: "italic", label: "Italic", body: "italic" },
];

const TITLE_STYLES: { key: string; label: string; italic: boolean }[] = [
  { key: "italic", label: "Italic", italic: true },
  { key: "roman", label: "Roman", italic: false },
];

const TITLE_WEIGHTS: { key: string; label: string; bold: boolean }[] = [
  { key: "bold", label: "Bold", bold: true },
  { key: "regular", label: "Regular", bold: false },
];

function BodyMenu({ name, body, onBody }: { name: string; body: BodyVoice; onBody: (body: BodyVoice) => void }) {
  const shown = BODY_VOICES.find((row) => row.body === body)?.label ?? "Normal";
  return (
    <Dropdown
      size="medium"
      items={BODY_VOICES.map((row) => ({
        key: row.key,
        label: row.label,
        selected: row.body === body,
        onSelect: () => onBody(row.body),
      }))}
      trigger={
        <Button type="button" variant="outlined" size="medium" aria-label={`${name} body`}>
          {shown}
        </Button>
      }
    />
  );
}

function FaceMenus({ name, face, onFace }: { name: string; face: FormFace; onFace: (face: FormFace) => void }) {
  const style = TITLE_STYLES.find((row) => row.italic === face.titleItalic)?.label ?? "Italic";
  const weight = TITLE_WEIGHTS.find((row) => row.bold === face.titleBold)?.label ?? "Regular";
  return (
    <>
      <Dropdown
        size="medium"
        items={TITLE_STYLES.map((row) => ({
          key: row.key,
          label: row.label,
          selected: row.italic === face.titleItalic,
          onSelect: () => onFace({ ...face, titleItalic: row.italic }),
        }))}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label={`${name} title style`}>
            {style}
          </Button>
        }
      />
      <Dropdown
        size="medium"
        items={TITLE_WEIGHTS.map((row) => ({
          key: row.key,
          label: row.label,
          selected: row.bold === face.titleBold,
          onSelect: () => onFace({ ...face, titleBold: row.bold }),
        }))}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label={`${name} title weight`}>
            {weight}
          </Button>
        }
      />
      <BodyMenu name={name} body={face.body} onBody={(body) => onFace({ ...face, body })} />
    </>
  );
}

function freshFormId(forms: readonly NotebookForm[]): string {
  const used = new Set(forms.map((item) => item.id));
  if (!used.has("environment")) return "environment";
  let index = 2;
  while (used.has(`environment${index}`)) index += 1;
  return `environment${index}`;
}

function freshFormLabel(id: string): string {
  if (id === "environment") return "Environment";
  return `Environment ${id.slice("environment".length)}`;
}

function CustomFormRow({
  item,
  onChange,
  onRemove,
}: {
  item: NotebookForm;
  onChange: (next: NotebookForm) => void;
  onRemove: () => void;
}) {
  const [labelDraft, setLabelDraft] = useState<string | null>(null);
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so these controls are native. A rule inside the spec would use a control the package exports. */}
      <input
        className={styles.text}
        type="text"
        aria-label="Environment"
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
        aria-label="Environment account"
        placeholder="What this environment is"
        rows={2}
        value={item.description}
        onChange={(event) => onChange({ ...item, description: event.target.value })}
      />
      <FaceMenus name={item.label} face={item} onFace={(face) => onChange({ ...item, ...face })} />
      <Button type="button" variant="outlined" size="medium" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

function EnvironmentSettings({
  notation,
  onNotation,
}: {
  notation: NotebookNotation;
  onNotation: (next: NotebookNotation) => void;
}) {
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Environments</div>
      <p className={styles.line}>
        An environment is unnumbered. Its title may be italic, bold, or both, and its body may be italic or the voice of
        the sheet. A period follows the head unless the head already ends with punctuation. The text continues on that
        line. Proof and Paragraph are preset. A head typed in the text replaces the name.
      </p>
      {builtinForms.map((item) => (
        <div key={item.id} className={styles.entry}>
          <span className={styles.fieldName}>{item.label}</span>
          <p className={styles.accountCopy}>{item.description}</p>
          <FaceMenus
            name={item.label}
            face={item.id === "paragraph" ? notation.faces.paragraph : notation.faces.proof}
            onFace={(face) => {
              if (item.id !== "proof" && item.id !== "paragraph") return;
              onNotation({ ...notation, faces: { ...notation.faces, [item.id]: face } });
            }}
          />
        </div>
      ))}
      {notation.forms.map((item, index) => (
        <CustomFormRow
          key={item.id}
          item={item}
          onChange={(next) =>
            onNotation(carry(notation, { forms: notation.forms.map((form, place) => (place === index ? next : form)) }))
          }
          onRemove={() => onNotation(carry(notation, { forms: notation.forms.filter((form) => form.id !== item.id) }))}
        />
      ))}
      <Button
        type="button"
        variant="outlined"
        size="medium"
        onClick={() => {
          const id = freshFormId(notation.forms);
          onNotation(
            carry(notation, {
              forms: [...notation.forms, { id, label: freshFormLabel(id), description: "", ...defaultProofFace() }],
            }),
          );
        }}
      >
        New environment
      </Button>
    </div>
  );
}

function MarkSettings() {
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Marks</div>
      <p className={styles.line}>
        qedstep and qed are preset. They stand in the text, not in a formula. Each stands at the right of its line, a
        quad after the words before it. When the quad and the mark do not fit, the mark stands alone on the next line,
        still at the right.
      </p>
      {presetMarks.map((item) => (
        <div key={item.name} className={styles.entry}>
          <span className={`${styles.fieldName} ${styles.code}`}>{item.name}</span>
          <p className={`${styles.line} ${styles.code}`}>{item.renders}</p>
          <p className={styles.accountCopy}>{item.description}</p>
        </div>
      ))}
    </div>
  );
}

function NotationSettings({
  notation,
  onNotation,
}: {
  notation: NotebookNotation;
  onNotation: (next: NotebookNotation) => void;
}) {
  const reserved = new Set(presetMarks.map((item) => item.name));

  function replaceMacro(index: number, next: NotebookMacro) {
    onNotation(carry(notation, { macros: notation.macros.map((item, place) => (place === index ? next : item)) }));
  }

  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Macros</div>
      <p className={styles.line}>
        A macro is a command in a formula. The command, the number of arguments, and the TeX it renders as are set
        apart.
      </p>
      {/* The command is typed in the row, so the row is keyed by its place. A key taken from the command would remount the row on each letter, and the field would lose focus. */}
      {notation.macros.map((item, index) => (
        <MacroRow
          key={index}
          item={item}
          taken={
            new Set([
              ...reserved,
              ...notation.macros.filter((_, place) => place !== index).map((macro) => macro.name),
            ])
          }
          onChange={(next) => replaceMacro(index, next)}
          onRemove={() => onNotation(carry(notation, { macros: notation.macros.filter((_, place) => place !== index) }))}
        />
      ))}
      <Button
        type="button"
        variant="outlined"
        size="medium"
        onClick={() =>
          onNotation(
            carry(notation, {
              macros: [
                ...notation.macros,
                { name: freshMacroName(notation.macros), arguments: 0, definition: "", description: "" },
              ],
            }),
          )
        }
      >
        New macro
      </Button>
    </div>
  );
}

const LEVEL_NAMES = ["First", "Second", "Third", "Fourth"];

function levelName(index: number): string {
  return LEVEL_NAMES[index] ?? `Level ${index + 1}`;
}

const LIST_FONTS: { key: string; label: string; font: ListFont | null }[] = [
  { key: "text", label: "As the text", font: null },
  { key: "upright", label: "Upright", font: "upright" },
  { key: "bold", label: "Bold", font: "bold" },
  { key: "italic", label: "Italic", font: "italic" },
];

function ListSettings({
  notation,
  onNotation,
}: {
  notation: NotebookNotation;
  onNotation: (next: NotebookNotation) => void;
}) {
  const lists = notation.lists;

  function setEnumerate(index: number, patch: { label?: string; font?: ListFont | null }) {
    onNotation({
      ...notation,
      lists: {
        ...lists,
        enumerate: lists.enumerate.map((level, place) => (place === index ? { ...level, ...patch } : level)),
      },
    });
  }

  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Lists</div>
      {lists.enumerate.map((level, index) => (
        <EnumerateLevelRow
          key={`enumerate-${index}`}
          name={levelName(index)}
          label={level.label}
          font={level.font}
          onLabel={(label) => setEnumerate(index, { label })}
          onFont={(font) => setEnumerate(index, { font })}
        />
      ))}
    </div>
  );
}

function EnumerateLevelRow({
  name,
  label,
  font,
  onLabel,
  onFont,
}: {
  name: string;
  label: string;
  font: ListFont | null;
  onLabel: (label: string) => void;
  onFont: (font: ListFont | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = LIST_FONTS.find((row) => row.font === font)?.label ?? "As the text";
  return (
    <div className={styles.entry}>
      {/* Departs from the spec. The package exports no text field, so this control is native. A rule inside the spec would use a control the package exports. */}
      <input
        className={styles.text}
        type="text"
        aria-label={`Enumerate ${name} label`}
        value={draft ?? label}
        onChange={(event) => {
          const value = event.target.value.trim();
          if (value === "") {
            setDraft(event.target.value);
            return;
          }
          setDraft(null);
          if (value !== label) onLabel(value);
        }}
        onBlur={() => setDraft(null)}
      />
      <Dropdown
        size="medium"
        items={LIST_FONTS.map((row) => ({
          key: row.key,
          label: row.label,
          selected: row.font === font,
          onSelect: () => onFont(row.font),
        }))}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label={`Enumerate ${name} font`}>
            {shown}
          </Button>
        }
      />
      <div className={styles.line}>{[1, 2, 3].map((value) => spellLabel(draft?.trim() || label, value)).join(" ")}</div>
    </div>
  );
}

/** Statements, environments, marks, macros, and the labels of ordered lists. The workspace settings view places this on its sheet. */
export function WorkspaceNotationSettings({
  statements,
  notation,
  onStatements,
  onNotation,
}: {
  statements: StatementNumbering;
  notation: NotebookNotation;
  onStatements: (next: StatementNumbering) => void;
  onNotation: (next: NotebookNotation) => void;
}): JSX.Element {
  return (
    <>
      <StatementSettings
        statements={statements}
        notation={notation}
        onStatements={onStatements}
        onNotation={onNotation}
      />
      <ListSettings notation={notation} onNotation={onNotation} />
      <EnvironmentSettings notation={notation} onNotation={onNotation} />
      <MarkSettings />
      <NotationSettings notation={notation} onNotation={onNotation} />
    </>
  );
}

export function NotebookSettingsView({
  title,
  settings,
  tree,
  onSettings,
  onDelete,
}: NotebookSettingsViewProps): JSX.Element {
  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead title="Settings" />
          <div className={styles.form}>
            <NativeCheck
              name="Number pages"
              checked={settings.enabled}
              onChange={(enabled) => onSettings(nextSettings(settings, { enabled }))}
            />
            {settings.enabled ? (
              <>
                <RootMenu
                  name="Main matter begins at"
                  tree={tree}
                  selectedId={settings.mainFrom}
                  allowNone={false}
                  onChoose={(id) => {
                    if (id === null) return;
                    onSettings(nextSettings(settings, { mainFrom: id }));
                  }}
                />
                <RootMenu
                  name="Appendix begins at"
                  tree={tree}
                  selectedId={settings.appendixFrom}
                  allowNone
                  onChoose={(id) => onSettings(nextSettings(settings, { appendixFrom: id }))}
                />
                <RootMenu
                  name="Back matter begins at"
                  tree={tree}
                  selectedId={settings.backFrom}
                  allowNone
                  onChoose={(id) => onSettings(nextSettings(settings, { backFrom: id }))}
                />
                <LevelGroup
                  kind="main"
                  rules={settings.main}
                  onRules={(main) => onSettings(nextSettings(settings, { main }))}
                />
                <LevelGroup
                  kind="appendix"
                  rules={settings.appendix}
                  onRules={(appendix) => onSettings(nextSettings(settings, { appendix }))}
                />
                <div className={styles.field}>
                  <span className={styles.fieldName}>Separator</span>
                  {/* Departs from the spec. The package exports no text field, so this control is a native input. A rule inside the spec would use a control the package exports. */}
                  <input
                    className={styles.separator}
                    type="text"
                    aria-label="Separator"
                    value={settings.join}
                    onChange={(event) => onSettings(nextSettings(settings, { join: event.target.value }))}
                  />
                </div>
              </>
            ) : null}
            <NotebookDelete title={title} onDelete={onDelete} />
          </div>
        </Sheet>
      </div>
    </div>
  );
}
