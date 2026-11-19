/**
 * The settings of one notebook.
 * The sheet holds the numbering of its pages. The window owns the saved value.
 */

import { useState, type JSX, type KeyboardEvent } from "react";
import { Button, Dropdown, Masthead, Pop, Sheet } from "phereclus";
import { UNTITLED_TITLE, type PageNode } from "../contract.ts";
import {
  numberStatements,
  parseStatementNumbering,
  styleOf,
  type BookStyle,
  type LevelRule,
  type NumberingSettings,
  type NumberNode,
  type NumeralFormat,
  type Preset,
  type StatementCounter,
  type StatementKind,
  type StatementNumbering,
} from "../../src/numbering/index.ts";
import styles from "./notebook-settings.module.scss";
import warning from "./warning.module.scss";

/** The words that confirm deletion of a notebook. Any other text leaves the notebook where it is. */
const deletePhrase = "I know what I am doing";

/** What the notebook settings view is given. The window owns the saved value. */
export type NotebookSettingsViewProps = {
  title: string;
  style: BookStyle;
  settings: NumberingSettings;
  statements: StatementNumbering;
  tree: readonly PageNode[];
  onSettings: (next: NumberingSettings) => void;
  onStatements: (next: StatementNumbering) => void;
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

/** The preset's joiner and rules, each rule in a new object. The preset is not changed. */
function applyPreset(settings: NumberingSettings, preset: Preset): NumberingSettings {
  return nextSettings(settings, {
    join: preset.join,
    main: preset.main.map(copyRule),
    appendix: preset.appendix.map(copyRule),
  });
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

function PresetField({
  style,
  settings,
  onSettings,
}: {
  style: BookStyle;
  settings: NumberingSettings;
  onSettings: (next: NumberingSettings) => void;
}) {
  const numbering = styleOf(style);
  // Lecture notes uses the book's rules, so the match reports book.
  const matched = numbering.matchingPreset(settings);
  const label = numbering.presets.find((preset) => preset.name === matched)?.label ?? "Custom";
  return (
    <div className={styles.field}>
      <span className={styles.fieldName}>Preset</span>
      <Dropdown
        size="medium"
        items={[
          ...numbering.presets.map((preset) => ({
            key: preset.name,
            label: preset.label,
            selected: preset.name === matched,
            onSelect: () => onSettings(applyPreset(settings, preset)),
          })),
          {
            key: "custom",
            label: "Custom",
            selected: matched === "custom",
          },
        ]}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label="Preset">
            {label}
          </Button>
        }
      />
    </div>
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

const statementKinds: readonly StatementKind[] = ["theorem", "definition", "lemma"];

function kindWord(kind: StatementKind): string {
  if (kind === "theorem") return "Theorem";
  if (kind === "definition") return "Definition";
  return "Lemma";
}

function replaceCounter(
  statements: StatementNumbering,
  kind: StatementKind,
  counter: StatementCounter,
): StatementNumbering {
  return {
    within: statements.within,
    theorem: kind === "theorem" ? counter : statements.theorem,
    definition: kind === "definition" ? counter : statements.definition,
    lemma: kind === "lemma" ? counter : statements.lemma,
  };
}

function replaceWithin(statements: StatementNumbering, within: number | null): StatementNumbering {
  return {
    within,
    theorem: statements.theorem,
    definition: statements.definition,
    lemma: statements.lemma,
  };
}

function counterKey(counter: StatementCounter): string {
  if (counter.relation === "own") return "own";
  if (counter.relation === "share") return `share:${counter.with}`;
  return `sub:${counter.of}`;
}

function counterLabel(counter: StatementCounter): string {
  if (counter.relation === "own") return "Own counter";
  if (counter.relation === "share") return `Share with ${kindWord(counter.with)}`;
  return `Sub of ${kindWord(counter.of)}`;
}

function counterChoices(
  statements: StatementNumbering,
  kind: StatementKind,
): { key: string; label: string; counter: StatementCounter }[] {
  const candidates: StatementCounter[] = [{ relation: "own" }];
  for (const other of statementKinds) {
    if (other === kind) continue;
    candidates.push({ relation: "share", with: other });
    candidates.push({ relation: "sub", of: other });
  }
  const rows: { key: string; label: string; counter: StatementCounter }[] = [];
  for (const counter of candidates) {
    if (parseStatementNumbering(replaceCounter(statements, kind, counter)) === null) continue;
    rows.push({ key: counterKey(counter), label: counterLabel(counter), counter });
  }
  return rows;
}

function deepestPage(nodes: readonly PageNode[]): number {
  let deepest = 0;
  const walk = (pages: readonly PageNode[], depth: number) => {
    for (const page of pages) {
      if (depth > deepest) deepest = depth;
      walk(page.children, depth + 1);
    }
  };
  walk(nodes, 0);
  return deepest;
}

function depthLabel(depth: number): string {
  return depth === 0 ? "Each root page" : `Each page at depth ${depth}`;
}

function withinDepths(tree: readonly PageNode[], within: number | null): number[] {
  const deepest = deepestPage(tree);
  const depths: number[] = [];
  for (let depth = 0; depth <= deepest; depth += 1) depths.push(depth);
  if (within !== null && within > deepest) depths.push(within);
  return depths;
}

function schematicPlace(within: number | null): { roots: NumberNode[]; pageId: string; chain: string[] } {
  const depth = within ?? 0;
  const ids = Array.from({ length: depth + 1 }, (_, index) => `schematic-${index}`);
  let node: NumberNode = { id: ids[depth] ?? "schematic-0", children: [] };
  for (let index = depth - 1; index >= 0; index -= 1) {
    const id = ids[index];
    if (id === undefined) continue;
    node = { id, children: [node] };
  }
  return { roots: [node], pageId: ids[depth] ?? node.id, chain: ids };
}

function schematicLine(statements: StatementNumbering, style: BookStyle, numbering: NumberingSettings): string {
  const order: readonly StatementKind[] = ["theorem", "lemma", "definition"];
  const place = schematicPlace(statements.within);
  const occurrences = order.map((kind) => ({
    id: kind,
    kind,
    pageId: place.pageId,
    chain: place.chain,
  }));
  const numbers = numberStatements(occurrences, place.roots, statements, numbering);
  const spelling = styleOf(style);
  return order
    .map((kind) => {
      const number = numbers.get(kind);
      const label = spelling.statementLabel(kind);
      if (number === undefined) return label;
      return `${label} ${spelling.formatStatementNumber(number)}`;
    })
    .join(", ");
}

function StatementSettings({
  style,
  statements,
  numbering,
  tree,
  onStatements,
}: {
  style: BookStyle;
  statements: StatementNumbering;
  numbering: NumberingSettings;
  tree: readonly PageNode[];
  onStatements: (next: StatementNumbering) => void;
}) {
  const within = statements.within;
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>Statements</div>
      <div className={styles.field}>
        <span className={styles.fieldName}>Within</span>
        <Dropdown
          size="medium"
          items={[
            {
              key: "book",
              label: "Through the book",
              selected: within === null,
              onSelect: () => onStatements(replaceWithin(statements, null)),
            },
            ...withinDepths(tree, within).map((depth) => ({
              key: `depth-${depth}`,
              label: depthLabel(depth),
              selected: within === depth,
              onSelect: () => onStatements(replaceWithin(statements, depth)),
            })),
          ]}
          trigger={
            <Button type="button" variant="outlined" size="medium" aria-label="Within">
              {within === null ? "Through the book" : depthLabel(within)}
            </Button>
          }
        />
      </div>
      {statementKinds.map((kind) => {
        const current = statements[kind];
        return (
          <div key={kind} className={styles.field}>
            <span className={styles.fieldName}>{kindWord(kind)}</span>
            <Dropdown
              size="medium"
              items={counterChoices(statements, kind).map((row) => ({
                key: row.key,
                label: row.label,
                selected: row.key === counterKey(current),
                onSelect: () => onStatements(replaceCounter(statements, kind, row.counter)),
              }))}
              trigger={
                <Button type="button" variant="outlined" size="medium" aria-label={kindWord(kind)}>
                  {counterLabel(current)}
                </Button>
              }
            />
          </div>
        );
      })}
      <div className={styles.line}>{schematicLine(statements, style, numbering)}</div>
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

export function NotebookSettingsView({
  title,
  style,
  settings,
  statements,
  tree,
  onSettings,
  onStatements,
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
                <PresetField style={style} settings={settings} onSettings={onSettings} />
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
            <StatementSettings
              style={style}
              statements={statements}
              numbering={settings}
              tree={tree}
              onStatements={onStatements}
            />
            <NotebookDelete title={title} onDelete={onDelete} />
          </div>
        </Sheet>
      </div>
    </div>
  );
}
