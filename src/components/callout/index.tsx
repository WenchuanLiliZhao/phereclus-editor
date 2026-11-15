/* Callout.

   A note set apart from the reading. The kind names the note, unless the caller writes another word,
   and the kind draws its own color. The matter is given by the caller. */

import type { ReactNode } from "react";
import styles from "./s.module.scss";

/* The kinds.

   Each kind supplies the word over the matter when the caller does not, and its own color. */

export type CalloutKind = "default" | "todo" | "warning" | "error" | "later";

const name: Record<CalloutKind, string> = {
    default: "Note",
    todo: "Todo",
    warning: "Warning",
    error: "Error",
    later: "Later",
};

/* The note. */

export function Callout({ kind = "default", label, children }: { kind?: CalloutKind; label?: string; children: ReactNode }) {
    return (
        <aside className={styles.callout} data-kind={kind} data-isolated="">
            <p className={styles.label}>{label ?? name[kind]}</p>
            <div className={styles.matter}>{children}</div>
        </aside>
    );
}
