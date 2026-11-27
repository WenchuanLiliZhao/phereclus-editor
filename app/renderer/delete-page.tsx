/**
 * The question asked before a page is moved to the system trash.
 * Closing the window deletes nothing.
 */

import { Button } from "../../src/components/button";
import { Pop } from "../../src/components/pop";
import styles from "./warning.module.scss";

export function DeletePageDialog({
  title,
  onClose,
  onConfirm,
}: {
  title: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Pop open label="Delete page" onClose={onClose}>
      <p className={styles.copy}>{`Delete "${title}".`}</p>
      <p className={styles.copy}>
        This moves the page, and every page nested under it, to the system trash. They leave this notebook. The
        system trash can restore them. A reference to a statement on a page that has left reads as missing.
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
