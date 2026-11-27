/**
 * The question asked before a notebook is moved to the system trash.
 * Closing the window deletes nothing.
 */

import { Button } from "../../src/components/button";
import { Pop } from "../../src/components/pop";
import styles from "./warning.module.scss";

export function DeleteNotebookDialog({
  title,
  onClose,
  onConfirm,
}: {
  title: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Pop open label="Delete notebook" onClose={onClose}>
      <p className={styles.copy}>{`Delete "${title}".`}</p>
      <p className={styles.copy}>
        This moves the notebook, and every page it holds, to the system trash. They leave this workspace. The system
        trash can restore them.
      </p>
      <Button
        type="button"
        variant="contained"
        size="medium"
        className={`${styles.button} ${styles.confirm}`}
        onClick={onConfirm}
      >
        Delete
      </Button>
    </Pop>
  );
}
