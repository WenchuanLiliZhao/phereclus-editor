/* Specimen.

   The frame around matter that a page sets out to be reviewed. Inside the frame stands what the rule
   of the page produces; outside it stands what the page says about it.

   The rule of use.

   - A specimen is framed when it is set by the rule the page states and is distinct from the page itself:
     an article, a run of samples at each step, a row of faces on one grid, a pair of hosts.
   - Matter that makes one specimen stands in one frame. Two specimens are two frames.
   - The page's own record of values is not framed: a readout, a table of names and their values.
     A readout of a specimen stands after its frame.
   - Matter that brings its own edge is not framed: a region on its ground, a plate, a map.
     There the edge is part of what is shown, and a second edge would hide it.
   - Matter that is the page itself is not framed: the opening, a label, a note. Inside a frame it is
     no longer the part it shows.
   - The frame is the edge of the specimen, and the inset follows it. Either may be withheld on its own:
     `border` false draws no edge, and `padding` false draws no inset. Matter that brings an edge of its own,
     such as a block of code, withholds both, so that a second edge does not stand about it.
   - A rule that bounds the specimen as a whole is dropped, and the first and the last child of the frame
     keep no outer margin.
   - The matter stands at the middle of the frame. A sheet in the frame begins its cells at the left of that frame.
   - A specimen with guides is given `guides`. The toggle stands in the bar of the frame, and the
     children are a function of the state. The key to the marks of a specimen is its `legend`,
     and the controls that change what it shows are its `controls`. Both stand in the same bar.
   - In the flow of a sheet the frame bleeds into the twelve cells. A specimen that should keep to the reading
     is given the `span` of the nine. */

import { useState, type ReactNode } from "react";
import styles from "./s.module.scss";

/* What the frame is given. */

type SpecimenProps = {
    guides?: boolean;
    span?: "nine" | "bleed";
    /* Departs from the spec. The frame sets the edge and the inset together. Either may be set alone. A rule inside the spec would give the specimen one frame, and the inset would follow it. */
    border?: boolean;
    padding?: boolean;
    legend?: ReactNode;
    controls?: ReactNode;
    children: ReactNode | ((guides: boolean) => ReactNode);
};

/* The frame.

   The bar is drawn only when it holds a legend, controls, or the toggle. The guides start shown. */

export function Specimen({ guides = false, span = "bleed", border = true, padding = true, legend, controls, children }: SpecimenProps) {
    const [shown, setShown] = useState(true);
    const on = guides && shown;

    return (
        <div
            className={styles.specimen}
            data-span={span === "nine" ? undefined : span}
            data-border={border ? "" : undefined}
            data-isolated=""
        >
            {legend || controls || guides ? (
                <div className={styles.bar}>
                    {legend ? <div className={styles.legend}>{legend}</div> : null}
                    {controls ? <div className={styles.controls}>{controls}</div> : null}
                    {guides ? (
                        <button
                            type="button"
                            className={styles.toggle}
                            aria-pressed={shown}
                            onClick={() => setShown((value) => !value)}
                        >
                            Guides
                        </button>
                    ) : null}
                </div>
            ) : null}
            <div className={styles.body} data-padding={padding ? "" : undefined}>
                {typeof children === "function" ? children(on) : children}
            </div>
        </div>
    );
}
