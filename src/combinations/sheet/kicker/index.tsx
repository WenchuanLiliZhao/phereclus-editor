/* Kicker.

   A label set as furniture. The frame uses it for the label over its contents, and a sheet of
   design-guide notes sets each of its sections under a heading in the same voice. */

import type { ReactNode } from "react";
import styles from "./s.module.scss";

/* What the label is given. */

type KickerProps = {
    id?: string;
    children: ReactNode;
};

/* The label. */

export function Kicker({ id, children }: KickerProps) {
    return (
        <h2 className={styles.kicker} id={id}>
            {children}
        </h2>
    );
}
