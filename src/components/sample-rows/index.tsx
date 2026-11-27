/* Sample rows.

   A run of samples, one row for each step or value: the name of the row and its notes at the start,
   one sample or more after it, and an aside at the end when the row has one. The run stands inside
   the specimen that frames it and draws no frame and no column rule of its own; the rows are parted
   by a rule between them.

   The rule of use.

   - A sample is one line. It does not wrap, and a sample longer than its cell fades at the end.
     A run of paragraphs at several sizes is not a run of samples and is set as a table of its own.
   - The cells of a row share one alignment, given as `align`, and the default is the centre of the row.
     `baseline` sets the first line of each cell on the line of the sample, and `last baseline` sets
     the last line of each cell there. A page that compares the letters of the sample with the last line
     of its name takes the last of these; the centre is what a row takes when no such comparison is made.
   - A row the page singles out, such as the value of a rule, is given a mark under its name.
   - Heads are given when a row holds more than one sample, so that each column says what it shows. */

import type { CSSProperties, ReactNode } from "react";
import styles from "./s.module.scss";

/* One row. */

export type SampleRow = {
    key: string;
    name: ReactNode;
    notes?: ReactNode[];
    mark?: ReactNode;
    samples: ReactNode[];
    aside?: ReactNode[];
};

/* The alignment of a row.

   The centre, the first line, or the last line. */

export type SampleAlign = "center" | "baseline" | "last baseline";

/* What the run is given. */

type SampleRowsProps = {
    rows: SampleRow[];
    heads?: { name?: ReactNode; samples: ReactNode[]; aside?: ReactNode };
    align?: SampleAlign;
};

/* The run.

   The columns are counted from the rows, so the heads and every row share one template. */

export function SampleRows({ rows, heads, align = "center" }: SampleRowsProps) {
    const count = Math.max(1, ...rows.map((row) => row.samples.length));
    const aside = rows.some((row) => row.aside && row.aside.length > 0);
    const template = { "--rows-columns": `var(--rows-name) repeat(${count}, minmax(0, 1fr))${aside ? " var(--rows-aside)" : ""}` } as CSSProperties;

    return (
        <div className={styles.rows} role="table" data-isolated="" data-align={align}>
            {heads ? (
                <div className={`${styles.row} ${styles.heads}`} role="row" style={template}>
                    <span role="columnheader">{heads.name}</span>
                    {Array.from({ length: count }, (_, index) => (
                        <span role="columnheader" key={index}>{heads.samples[index]}</span>
                    ))}
                    {aside ? <span role="columnheader" className={styles.aside}>{heads.aside}</span> : null}
                </div>
            ) : null}
            {rows.map((row) => (
                <div className={styles.row} role="row" style={template} key={row.key}>
                    <p className={styles.name} role="rowheader">
                        <b>{row.name}</b>
                        {row.notes?.map((note, index) => <span key={index}>{note}</span>)}
                        {row.mark ? <span className={styles.mark}>{row.mark}</span> : null}
                    </p>
                    {Array.from({ length: count }, (_, index) => (
                        <p className={styles.sample} role="cell" key={index}>{row.samples[index]}</p>
                    ))}
                    {aside ? (
                        <p className={`${styles.name} ${styles.aside}`} role="cell">
                            {row.aside?.map((line, index) => <span key={index}>{line}</span>)}
                        </p>
                    ) : null}
                </div>
            ))}
        </div>
    );
}
