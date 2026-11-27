/* Sheet.

   A sheet is an opening followed by its matter, at the measure and the inset of a page, laid in a grid
   of twelve cells. The reading takes the first nine, and its notes take the last three.
   The matter is written in bare tags, in sections, and in parts, and the sheet gives them their voice. Matter of any other kind
   brings a root element of its own and stands apart from that voice.
   When the sheet is too narrow for its twelve cells, the notes fold away and a chosen note opens in a window. */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";
import { Pop } from "../../components/pop";
import { useReadingView } from "../../style/view";
import { collectSheetNotes, createSheetNotes, sheetNotes } from "./notes";
import { mountSheet, type FoldedNote, type SheetHandle, type SheetMeasures } from "./place";
import styles from "./s.module.scss";

export type { PlacedNote, SheetMeasures } from "./place";
export { Kicker } from "./kicker";
export { Mark, NoteParagraph } from "./mark";
export { Markup } from "./markup";
export { Para } from "./para";
export { Section } from "./section";
export { Masthead, MastheadByline, MastheadDate, type BylineArrangement } from "./masthead";

/* The variants.

   An article lays its reading in the grid of the body step, as an essay or a paper does.
   Documentation, for the pages that state and explain, lays it in the grid of the subheading step, which is wider.
   The two share one voice at the body step and one grid of twelve cells. */

export type SheetVariant = "article" | "documentation";

/* What the sheet is given.

   A page may add a class and an id of its own and hold a ref to the sheet. The notes are markup, each note
   answering a mark in the reading. A mark may carry a string of its own. A mark that carries none is numbered
   in the order of the reading, and the text it is given is its note. The guides mark the cells, and the
   measures are reported after each layout. */

type SheetProps = {
    variant: SheetVariant;
    ref?: Ref<HTMLDivElement>;
    id?: string;
    className?: string;
    notes?: string;
    guides?: boolean;
    onMeasure?: (measures: SheetMeasures) => void;
    children: ReactNode;
};

/* The sheet.

   The notes are placed once the sheet is in the page, again when its variant changes,
   and again when the reading changes band. */

export function Sheet({ variant, ref, id, className, notes, guides = false, onMeasure, children }: SheetProps) {
    const root = useRef<HTMLDivElement | null>(null);
    const flow = useRef<HTMLDivElement>(null);
    const notesNode = useRef<HTMLElement>(null);
    const handle = useRef<SheetHandle | null>(null);
    const measure = useRef(onMeasure);
    const [note, setNote] = useState<FoldedNote | null>(null);
    const [store] = useState(() => createSheetNotes());
    const claimed = useSyncExternalStore(store.subscribe, store.get, store.get);
    const band = useReadingView().band;
    const readingNotes = [notes, claimed.html].filter((part) => part && part.length > 0).join("");

    useEffect(() => {
        measure.current = onMeasure;
    });

    const setRoot = useCallback(
        (node: HTMLDivElement | null) => {
            root.current = node;
            if (typeof ref === "function") ref(node);
            else if (ref) ref.current = node;
        },
        [ref],
    );

    /* The numbers.

       A mark that carries no string is numbered once the reading is in the page, in the order the marks are met. */

    useLayoutEffect(() => {
        if (!flow.current) return;
        store.publish(collectSheetNotes(flow.current));
    }, [store, children, readingNotes]);

    useLayoutEffect(() => {
        if (!readingNotes || !root.current || !flow.current || !notesNode.current) return;
        const mounted = mountSheet(
            { root: root.current, flow: flow.current, notes: notesNode.current },
            {
                show: setNote,
                measure: (measures) => measure.current?.(measures),
            },
        );
        handle.current = mounted;
        return () => {
            mounted.destroy();
            handle.current = null;
        };
    }, [readingNotes, variant]);

    useEffect(() => {
        handle.current?.render();
    }, [band]);

    return (
        <div
            ref={setRoot}
            id={id}
            className={className ? `${styles.sheet} ${className}` : styles.sheet}
            data-sheet={variant}
            data-guides={guides ? "" : undefined}
        >
            <sheetNotes.Provider value={store}>
                <div ref={flow} data-flow="">
                    {children}
                </div>
            </sheetNotes.Provider>
            {readingNotes ? (
                <>
                    <aside ref={notesNode} className={styles.notes} dangerouslySetInnerHTML={{ __html: readingNotes }} />
                    <Pop
                        open={note !== null}
                        label={note ? `Note ${note.index}` : "Note"}
                        onClose={() => handle.current?.dismiss()}
                    >
                        {note ? (
                            <>
                                <p className={styles.popIndex}>{note.index}</p>
                                <div className={styles.popText} dangerouslySetInnerHTML={{ __html: note.html }} />
                            </>
                        ) : null}
                    </Pop>
                </>
            ) : null}
        </div>
    );
}
