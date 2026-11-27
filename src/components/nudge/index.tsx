/* Nudge.

   An optical adjustment, written where it is made. It moves what follows it, inside its own parent,
   by a length written in the code, so that a follower meets its anchor at the ink.
   It names the anchor it answers to. Search for `data-nudge` to find every adjustment of the site. */

import type { CSSProperties } from "react";
import styles from "./s.module.scss";

/* What the nudge is given.

   The length is a written length, which may be negative. It is never a measurement taken while the page runs.
   The anchor is the thing the follower is set against, in words a reader can find. */

type NudgeProps = {
    by: string;
    anchor: string;
    axis?: "inline" | "block";
};

/* The nudge.

   It has no size of its own and draws nothing. It shifts the next sibling along the axis by its margin. */

export function Nudge({ by, anchor, axis = "inline" }: NudgeProps) {
    return (
        <span
            className={styles.nudge}
            data-nudge={axis}
            data-anchor={anchor}
            aria-hidden="true"
            style={{ "--nudge": by } as CSSProperties}
        />
    );
}
