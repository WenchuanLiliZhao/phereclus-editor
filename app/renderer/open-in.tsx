/**
 * The button group that opens a directory.
 * The left button opens it in the last choice. The chevron opens the menu.
 * The menu marks that choice. This component does not know which directory.
 */

import type { JSX } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "../../src/components/button";
import { ButtonGroup } from "../../src/components/button-group";
import { Dropdown, type DropdownEntry } from "../../src/components/dropdown";
import { type OpenAppChoice, type OpenAppMenu, type OpenApps } from "../contract.ts";
import styles from "./open-in.module.scss";

function mark(icon: string | null, label: string): JSX.Element {
  return (
    <>
      {icon === null ? <span className={styles.mark} /> : <img className={styles.mark} src={icon} alt="" />}
      {label}
    </>
  );
}

/** The menu of one control. `target` selects which stored choice that control marks. */
export function openMenu(apps: OpenApps | null, target: "asset" | "workspace"): OpenAppMenu | null {
  if (apps === null) return null;
  return { apps: apps.apps, current: apps[target] };
}

export function currentApp(apps: OpenAppMenu | null): OpenAppChoice | null {
  if (apps === null || apps.apps.length === 0) return null;
  return apps.apps.find((app) => app.id === apps.current) ?? apps.apps[0] ?? null;
}

function openItems(
  apps: readonly OpenAppChoice[],
  currentId: string,
  onOpen: (appId: string) => void,
  onCopy: () => void,
): DropdownEntry[] {
  const items: DropdownEntry[] = [];
  if (apps.length > 0) {
    items.push({
      key: "open-in",
      label: "Open in",
      items: apps.map((app) => ({
        key: app.id,
        label: mark(app.icon, app.label),
        selected: app.id === currentId,
        onSelect: () => {
          onOpen(app.id);
        },
      })),
    });
  }
  items.push({
    key: "path",
    items: [
      {
        key: "copy",
        label: mark(null, "Copy path"),
        onSelect: onCopy,
      },
    ],
  });
  return items;
}

export function OpenIn(props: {
  apps: OpenAppMenu | null;
  onOpen: (appId: string) => void;
  onCopy: () => void;
}): JSX.Element | null {
  const current = currentApp(props.apps);
  if (current === null) return null;
  return (
    <ButtonGroup size="small">
      <Button
        type="button"
        size="small"
        variant="outlined"
        aria-label={`Open in ${current.label}`}
        onClick={() => {
          props.onOpen(current.id);
        }}
      >
        <span className={styles.choice}>
          {current.icon === null ? null : <img className={styles.mark} src={current.icon} alt="" />}
          {current.label}
        </span>
      </Button>
      <Dropdown
        align="end"
        size="small"
        items={openItems(props.apps?.apps ?? [], current.id, props.onOpen, props.onCopy)}
        trigger={
          <Button type="button" size="small" variant="outlined" startIcon={ChevronDown} aria-label="Open in" />
        }
      />
    </ButtonGroup>
  );
}
