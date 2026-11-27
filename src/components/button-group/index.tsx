/* Button group.

   Several buttons that share one edge, so they read as one control.
   The group draws the edge and the corner. Each button draws no edge of its own,
   and a hairline parts one from the next. The first keeps the corner at the start,
   and the last keeps the corner at the end.
   The size is a size of the controls, so the group stands level with a button of that size.
   A menu may be one of the buttons. The caller gives that button to the menu, and the group does not know it. */

import type { ReactNode } from "react";
import { defaultControlSize, type ControlSize } from "../../style/control";
import styles from "./s.module.scss";

/* What the group is given.

   The buttons are the children. The size is the height of the group. */

export type ButtonGroupProps = {
    size?: ControlSize;
    children: ReactNode;
};

/* The group. */

export function ButtonGroup({ size = defaultControlSize, children }: ButtonGroupProps) {
    return <div className={`${styles.group} ${styles[size]}`}>{children}</div>;
}
