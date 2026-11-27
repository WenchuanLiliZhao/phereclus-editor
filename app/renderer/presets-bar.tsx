/**
 * The warning that the files Phereclus owns are missing, out of date, or changed.
 * It does not know the folder or the shell. The caller decides what Update does.
 */

import type { JSX } from "react";
import { Button } from "../../src/components/button";
import type { PresetReport, PresetState } from "../contract.ts";
import { Callout } from "../../src/components/callout/index.tsx";
import styles from "./presets-bar.module.scss";

function phrase(state: Exclude<PresetState, "current">): string {
  if (state === "missing") return "missing";
  if (state === "outdated") return "out of date";
  return "changed";
}

export function PresetsBar(props: {
  report: PresetReport;
  busy: boolean;
  onUpdate: () => void;
}): JSX.Element | null {
  if (props.report.newer) {
    return (
      <div className={styles.bar}>
        <Callout kind="warning" label="Phereclus files">
          <p>This workspace was prepared by a newer Phereclus. This version does not change its files.</p>
        </Callout>
      </div>
    );
  }
  const pending = props.report.files.filter((file) => file.state !== "current");
  if (pending.length === 0) return null;
  return (
    <div className={styles.bar}>
      <Callout kind="warning" label="Phereclus files">
        <p>
          These files differ from the ones this version of Phereclus writes. Update replaces a missing or out-of-date
          file. A changed file is moved to the Trash, after a confirmation.
        </p>
        {pending.map((file) =>
          file.state === "current" ? null : (
            <p key={file.name}>
              <code className={styles.path}>{file.name}</code> is {phrase(file.state)}.
            </p>
          ),
        )}
        <div className={styles.action}>
          <Button type="button" variant="contained" size="medium" disabled={props.busy} onClick={props.onUpdate}>
            Update
          </Button>
        </div>
      </Callout>
    </div>
  );
}
