/* Region table.

   A table that sets each row twice, once on the light page and once in a dark region.
   The name column follows the page. Each region column carries its own class, so it holds against the page. */

import { useLayoutEffect, useRef, type ReactNode } from "react";
import styles from "./s.module.scss";

/* What a region cell shows.

   A swatch with its value, or a ramp of several swatches.
   A swatch without a value prints the color it resolves to in its column. */

type Swatch = { paint: string; value?: ReactNode } | { ramp: string[] };

/* A row, and a run of rows. */

export type RegionRow = {
    key: string;
    name: ReactNode;
    use?: ReactNode;
    light: Swatch;
    dark: Swatch;
};

export type RegionGroup = {
    title?: ReactNode;
    note?: ReactNode;
    rows: RegionRow[];
};

/* What the table is given. */

type RegionTableProps = {
    groups: RegionGroup[];
    heads?: { light: ReactNode; dark: ReactNode };
    names?: "wide" | "narrow";
};

/* A resolved color, written as hex.

   A color that is not opaque is written as its hex and its alpha. */

function written(color: string): string | null {
    let channels: number[];
    let alpha = 1;
    const rgb = color.match(/^rgba?\(([^)]+)\)$/);
    const srgb = color.match(/^color\(srgb ([^)]+)\)$/);
    if (rgb) {
        const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        channels = parts.slice(0, 3);
        if (parts.length > 3) alpha = parts[3];
    } else if (srgb) {
        const [body, tail] = srgb[1].split("/");
        channels = body.trim().split(/\s+/).map((part) => Number(part) * 255);
        if (tail) alpha = Number(tail);
    } else {
        return null;
    }
    const hex = `#${channels.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0")).join("")}`;
    return alpha < 1 ? `${hex} at ${Math.round(alpha * 100)}%` : hex;
}

/* A region cell. */

function Cell({ region, swatch }: { region: "light" | "dark"; swatch?: Swatch }) {
    return (
        <td className={`${styles.cell} ${region}`}>
            {!swatch ? null : "ramp" in swatch ? (
                <span
                    className={styles.ramp}
                    style={{ gridTemplateColumns: `repeat(${swatch.ramp.length}, minmax(0, 1fr))` }}
                    aria-hidden="true"
                >
                    {swatch.ramp.map((paint, index) => <i key={index} style={{ background: paint }} />)}
                </span>
            ) : (
                <span className={styles.swatch}>
                    <span
                        className={styles.chip}
                        style={{ background: swatch.paint }}
                        data-resolve={swatch.value === undefined ? "" : undefined}
                    />
                    <span className={styles.value}>{swatch.value}</span>
                </span>
            )}
        </td>
    );
}

/* The table.

   A swatch without a value is read once the table is drawn. */

export function RegionTable({ groups, heads = { light: "light", dark: "dark" }, names = "wide" }: RegionTableProps) {
    const root = useRef<HTMLTableElement>(null);

    useLayoutEffect(() => {
        const node = root.current;
        if (!node) return;
        node.querySelectorAll<HTMLElement>("[data-resolve]").forEach((chip) => {
            const value = chip.nextElementSibling;
            if (!value) return;
            const color = getComputedStyle(chip).backgroundColor;
            value.textContent = written(color) ?? color;
        });
    }, [groups]);

    return (
        <div className={styles.frame} data-span="bleed" data-isolated="">
            <table ref={root} className={styles.table}>
                <colgroup>
                    <col className={names === "narrow" ? styles.narrow : styles.wide} />
                    <col />
                    <col />
                </colgroup>
                <thead>
                    <tr>
                        <th className={styles.corner} />
                        <th scope="col" className={`${styles.cell} ${styles.head} light`}>{heads.light}</th>
                        <th scope="col" className={`${styles.cell} ${styles.head} dark`}>{heads.dark}</th>
                    </tr>
                </thead>
                {groups.map((group, index) => (
                    <tbody key={index}>
                        {group.title ? (
                            <tr className={styles.group}>
                                <th scope="rowgroup" className={styles.title}>
                                    {group.title}
                                    {group.note ? <span className={styles.note}>{group.note}</span> : null}
                                </th>
                                <Cell region="light" />
                                <Cell region="dark" />
                            </tr>
                        ) : null}
                        {group.rows.map((row) => (
                            <tr key={row.key}>
                                <th scope="row" className={styles.name}>
                                    <span className={styles.token}>{row.name}</span>
                                    {row.use ? <span className={styles.use}>{row.use}</span> : null}
                                </th>
                                <Cell region="light" swatch={row.light} />
                                <Cell region="dark" swatch={row.dark} />
                            </tr>
                        ))}
                    </tbody>
                ))}
            </table>
        </div>
    );
}
