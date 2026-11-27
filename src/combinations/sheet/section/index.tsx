/* Section.

   A section of a reading. It gives the section its heading and holds the matter of the section,
   and it carries no class, so the voice of the sheet reaches what it holds. */

import type { ReactNode } from "react";

/* The section. */

export function Section({ title, id, children }: { title: ReactNode; id?: string; children: ReactNode }) {
    return (
        <section data-section="" id={id}>
            <h2>{title}</h2>
            {children}
        </section>
    );
}
