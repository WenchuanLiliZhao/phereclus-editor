/* Control panel.

   A strip of controls along one side of a plate.
   The caller gives the controls. The strip places them and does not read them.
   One dashed hairline parts the strip from the plate, on the side where the two meet, and the hairline runs out to the frame. */

import type { ReactNode, Ref } from "react";
import styles from "./s.module.scss";

/* The side the strip takes.

   The top and the bottom are a row. The start and the end are a column. */

export type ControlPlace = "top" | "bottom" | "start" | "end";

/* What the strip is given.

   The place names the side that is drawn. A class may be added by the figure that sets the strip into its frame. */

type ControlPanelProps = {
    place: ControlPlace;
    className?: string;
    ref?: Ref<HTMLDivElement>;
    children: ReactNode;
};

/* The strip.

   The controls keep the height they are given, and the strip centres them on the line they share. */

export function ControlPanel({ place, className, ref, children }: ControlPanelProps) {
    const classes = className ? `${styles.panel} ${className}` : styles.panel;
    return (
        <div ref={ref} className={classes} data-place={place}>
            {children}
        </div>
    );
}
