/* Markup.

   Matter that arrives as markup, a reading brought with its formulas and the marks of its notes.
   It stands in the flow of a sheet and reads at the sheet's body step. */

import "./math/mjx.css";
import styles from "./s.module.scss";

/* The markup. */

export function Markup({ html }: { html: string }) {
    return <div className={styles.markup} data-markup="" dangerouslySetInnerHTML={{ __html: html }} />;
}
