import { useLayoutEffect, useRef } from "react";
import styles from "./quiet-trigger.module.scss";

export function QuietTrigger() {
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    // The menu focuses its trigger after Escape and after a choice. This
    // button only satisfies the trigger type, so that focus would leave the
    // editor or the source field.
    node.focus = () => undefined;
  }, []);
  return <button ref={ref} type="button" className={styles.trigger} tabIndex={-1} aria-hidden />;
}
