/* Readout.

   The measures a page takes from what it sets, each under its name.
   A measure that departs from its rule takes the accent. */

import styles from "./s.module.scss";

/* One measure. */

export type ReadoutRow = {
    name: string;
    value: string;
    off?: boolean;
};

/* The readout. */

export function Readout({ rows }: { rows: ReadoutRow[] }) {
    return (
        <dl className={styles.readout} data-span="bleed" data-isolated="">
            {rows.map((row) => (
                <div key={row.name}>
                    <dt>{row.name}</dt>
                    <dd className={row.off ? styles.off : undefined}>{row.value}</dd>
                </div>
            ))}
        </dl>
    );
}