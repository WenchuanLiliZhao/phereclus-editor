/**
 * The numbering of one notebook.
 * The sheet offers three structures, and the structure names each level and fixes the depth.
 * Delete stands at the foot. The folder's settings are other pages.
 * The window owns the saved value.
 */

import { useState, type JSX, type KeyboardEvent } from "react";
import { Button } from "../../src/components/button";
import { Dropdown } from "../../src/components/dropdown";
import { Pop } from "../../src/components/pop";
import { UNTITLED_TITLE, type PageNode } from "../contract.ts";
import {
  appendixLevels,
  schemeLevels,
  styleOf,
  withScheme,
  type LevelName,
  type LevelRule,
  type NumberingScheme,
  type NumberingSettings,
  type NumeralFormat,
} from "../../src/numbering/index.ts";
import { SettingsPages } from "./settings-nav.tsx";
import styles from "./notebook-settings.module.scss";
import warning from "./warning.module.scss";

/** The words that confirm deletion of a notebook. Any other text leaves the notebook where it is. */
const deletePhrase = "I know what I am doing";

/** What the notebook settings view is given. The window owns the saved value. The structure fixes the depth. */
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
    scheme: patch.scheme !== undefined ? patch.scheme : settings.scheme,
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

function levelTitle(name: LevelName): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function StructureField({
  settings,
  onSettings,
}: {
  settings: NumberingSettings;
  onSettings: (next: NumberingSettings) => void;
}) {
  const schemes = styleOf("mathematics").schemes;
  const label = schemes.find((item) => item.name === settings.scheme)?.label ?? "Book";
  return (
    <div className={styles.field}>
      <span className={styles.fieldName}>Structure</span>
      <Dropdown
        size="medium"
        items={schemes.map((item) => ({
          key: item.name,
          label: item.label,
          selected: item.name === settings.scheme,
          onSelect: () => onSettings(withScheme(settings, item.name)),
        }))}
        trigger={
          <Button type="button" variant="outlined" size="medium" aria-label="Structure">
            {label}
          </Button>
        }
      />
    </div>
  );
}

function LevelGroup({
  kind,
  scheme,
  rules,
  onRules,
}: {
  kind: "main" | "appendix";
  scheme: NumberingScheme;
  rules: readonly LevelRule[];
  onRules: (next: readonly LevelRule[]) => void;
}) {
  const heading = kind === "main" ? "Main matter" : "Appendix";
  const matter = kind === "main" ? "Main matter" : "Appendix";
  const names = kind === "main" ? schemeLevels[scheme] : appendixLevels[scheme];
  return (
    <div className={styles.group}>
      <div className={styles.groupName}>{heading}</div>
      {names.map((name, index) => {
        const rule = rules[index];
        if (rule === undefined) return null;
        const spelling = formats.find((item) => item.value === rule.format)?.label ?? rule.format;
        const above = index === 0 ? null : names[index - 1];
        const last = index === names.length - 1;
        return (
          <div key={name} className={styles.level}>
            <span className={styles.fieldName}>{levelTitle(name)}</span>
            <Dropdown
              size="medium"
              items={formats.map((item) => ({
                key: item.value,
                label: item.label,
                selected: item.value === rule.format,
                onSelect: () => onRules(ruleAt(rules, index, { format: item.value })),
              }))}
              trigger={
                <Button type="button" variant="outlined" size="medium" aria-label={`${matter} ${name}`}>
                  {spelling}
                </Button>
              }
            />
            {last ? null : (
              <NativeCheck
                name="Shown in lower numbers"
                checked={rule.shownBelow}
                onChange={(shownBelow) => onRules(ruleAt(rules, index, { shownBelow }))}
              />
            )}
            {above === undefined || above === null ? null : (
              <NativeCheck
                name={`Restarts in each ${above}`}
                checked={rule.restarts}
                onChange={(restarts) => onRules(ruleAt(rules, index, { restarts }))}
              />
            )}
          </div>
        );
      })}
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
  settings,
  tree,
  onSettings,
  onDelete,
}: NotebookSettingsViewProps): JSX.Element {
  return (
    <SettingsPages
      title="Settings"
      pages={[
        {
          id: "numbering",
          title: "Numbering",
          content: (
            <>
              <NativeCheck
                name="Number pages"
                checked={settings.enabled}
                onChange={(enabled) => onSettings(nextSettings(settings, { enabled }))}
              />
              {settings.enabled ? (
                <>
                  <StructureField settings={settings} onSettings={onSettings} />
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
                    scheme={settings.scheme}
                    rules={settings.main}
                    onRules={(main) => onSettings(nextSettings(settings, { main }))}
                  />
                  <LevelGroup
                    kind="appendix"
                    scheme={settings.scheme}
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
            </>
          ),
        },
      ]}
    />
  );
}
