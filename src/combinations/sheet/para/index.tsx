/* Para.

   A part of a section. It gives the part its title and holds the matter of the part,
   and it carries no class, so the voice of the sheet reaches what it holds. */

import type { ReactNode } from "react";

/* The part. */

export function Para({ title, id, children }: { title: ReactNode; id?: string; children: ReactNode }) {
    return (
        <section data-para="" id={id}>
            <h3>{title}</h3>
            {children}
        </section>
    );
}
