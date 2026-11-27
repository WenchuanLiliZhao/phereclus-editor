/**
 * The form that creates a workspace.
 * The person names the workspace. The folder name follows from the title and is shown
 * before the shell asks where to place it. The window never sees the path.
 */

import { useState, type FormEvent, type JSX } from "react";
import { Button } from "../../src/components/button";
import { Masthead, Sheet } from "../../src/combinations/sheet";
import type { RecentWorkspace } from "../contract.ts";
import { workspaceFolderName } from "../../src/grammar/folder-name.ts";
import styles from "./create-workspace.module.scss";

const DEFAULT_TITLE = "My Workspace";

export function CreateWorkspaceView(props: {
  /** True when a workspace is already open, so the form may be left. */
  canCancel: boolean;
  /** Resolves to the sentence of a refusal, or to null when the workspace was created or the person cancelled. */
  onCreate: (title: string) => Promise<string | null>;
  /** Resolves to the sentence of a refusal, or to null when a folder was opened or the person cancelled. */
  onOpen: () => Promise<string | null>;
  /** Folders opened before, newest first. The list carries no path. */
  recent: readonly RecentWorkspace[];
  /** Resolves to the sentence of a refusal, or to null when that recent folder was opened or the person cancelled. */
  onOpenRecent: (index: number) => Promise<string | null>;
  /** A refusal from the menu, which does not pass through this form. */
  notice: string | null;
  onCancel: () => void;
}): JSX.Element {
  const [title, setTitle] = useState(DEFAULT_TITLE);
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blank = title.trim() === "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blank || busy) return;
    setBusy(true);
    setReason(null);
    try {
      setReason(await props.onCreate(title));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead title="New workspace" />
          <form className={styles.form} onSubmit={(event) => void submit(event)}>
            {props.canCancel ? null : <p className={styles.line}>No workspace is open. Name one to begin, or open a folder.</p>}
            <label className={styles.field}>
              <span className={styles.fieldName}>Title</span>
              {/* Departs from the spec. The package exports no text field, so this control is a native input. A rule inside the spec would use a control the package exports. */}
              <input
                className={styles.text}
                type="text"
                aria-label="Workspace title"
                placeholder={DEFAULT_TITLE}
                value={title}
                autoFocus
                onChange={(event) => {
                  setTitle(event.target.value);
                  setReason(null);
                }}
              />
            </label>
            <p className={styles.line}>
              {blank ? (
                "A workspace needs a title."
              ) : (
                <>
                  The folder will be named <code className={styles.code}>{workspaceFolderName(title)}</code>. Create
                  asks where to place it.
                </>
              )}
            </p>
            {reason === null && props.notice === null ? null : (
              <p className={styles.refusal} role="alert">
                {reason ?? props.notice}
              </p>
            )}
            <div className={styles.actions}>
              <Button type="submit" variant="contained" size="medium" disabled={blank || busy}>
                Create…
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="medium"
                disabled={busy}
                onClick={() => {
                  if (busy) return;
                  setBusy(true);
                  setReason(null);
                  void props.onOpen().then(
                    (next) => {
                      setReason(next);
                      setBusy(false);
                    },
                    () => {
                      setReason("The folder could not be opened.");
                      setBusy(false);
                    },
                  );
                }}
              >
                Open Folder…
              </Button>
              {props.canCancel ? (
                <Button type="button" variant="ghost" size="medium" disabled={busy} onClick={props.onCancel}>
                  Cancel
                </Button>
              ) : null}
            </div>
            {props.recent.length === 0 ? null : (
              <div className={styles.recent}>
                <p className={styles.fieldName}>Recent</p>
                {props.recent.map((item, index) => {
                  const label = item.folder === item.title ? item.title : `${item.title} (${item.folder})`;
                  return (
                    <Button
                      key={`${item.title}\u0000${item.folder}\u0000${index}`}
                      type="button"
                      variant="ghost"
                      size="medium"
                      disabled={busy}
                      onClick={() => {
                        if (busy) return;
                        setBusy(true);
                        setReason(null);
                        void props.onOpenRecent(index).then(
                          (next) => {
                            setReason(next);
                            setBusy(false);
                          },
                          () => {
                            setReason("The folder could not be opened.");
                            setBusy(false);
                          },
                        );
                      }}
                    >
                      {label}
                    </Button>
                  );
                })}
              </div>
            )}
          </form>
        </Sheet>
      </div>
    </div>
  );
}
