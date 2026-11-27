/* Mark.

   The index of a note in the reading. A mark may carry a string of its own. A mark that carries none
   shows the number the sheet gives it, in the order the reading meets the marks. The text is the note,
   and it is not drawn in the reading. */

import { useContext, useId, useSyncExternalStore, type ReactNode } from "react";
import { emptyNotes, sheetNotes } from "./notes";

/* A paragraph of a note.

   A note of one paragraph is written as the text of the mark. A note of several paragraphs writes
   each one here, and the sheet places each as a paragraph of the note. */

export function NoteParagraph({ children }: { children: ReactNode }) {
    return <span data-note-paragraph="">{children}</span>;
}

/* The mark.

   A string is the note, carried on the mark. Anything else is the note written with elements, kept in the
   hidden span that follows the mark. The sheet copies that span into the column. A template would not
   serve: React does not place the children in its content, and the note would be empty. */

export function Mark({ mark, children }: { mark?: string; children: ReactNode }) {
    const id = useId();
    const store = useContext(sheetNotes);
    const snapshot = useSyncExternalStore(
        store ? store.subscribe : subscribeNone,
        store ? store.get : getEmpty,
        store ? store.get : getEmpty,
    );
    const manual = mark?.trim() ?? "";
    const label = manual || snapshot.labels.get(id) || "";
    const plain = typeof children === "string";
    return (
        <>
            <span className="fn-anchor" aria-hidden="true" />
            <button
                type="button"
                className="fn-mark"
                data-mark-id={id}
                data-manual={manual}
                data-note={plain ? children : ""}
                data-note-body={plain ? undefined : ""}
                data-n={label}
                aria-label={label ? `Note ${label}` : undefined}
            >
                {label}
            </button>
            {plain ? null : (
                <span hidden data-note-body="">
                    {children}
                </span>
            )}
        </>
    );
}

function subscribeNone() {
    return () => {};
}

function getEmpty() {
    return emptyNotes;
}
