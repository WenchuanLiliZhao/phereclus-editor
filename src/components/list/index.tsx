/* List.

   A flat list that is not carried and does not nest.
   Each row is the box of a medium control, and the rows stand apart so their grounds do not meet.
   The matter of a row may be anything. The root is a block in the flow of a sheet.
   The list does not tell a row that it holds rows. */

import type { ReactNode } from "react";
import styles from "./s.module.scss";

/* One row of the list.

   The id is unique in the list. The matter may be anything. */

export type ListItem = {
    id: string;
    content: ReactNode;
};

/* What the list is given.

   `label` names the list for assistive technology, and it is not drawn. */

export type ListProps = {
    items: readonly ListItem[];
    label?: string;
};

/* The list. */

export function List({ items, label }: ListProps) {
    return (
        <div className={styles.list} role="list" aria-label={label} data-isolated="">
            {items.map((item) => (
                <div key={item.id} className={styles.row} role="listitem" data-line="">
                    {item.content}
                </div>
            ))}
        </div>
    );
}
