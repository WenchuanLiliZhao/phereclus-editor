/* Pop.

   A window over the page.
   It closes from its veil, from Escape, and from its own control. */

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./s.module.scss";

/* What the window is given. */

type PopProps = {
    open: boolean;
    label: string;
    onClose: () => void;
    children: ReactNode;
};

/* The window.

   Focus stays on the close control while the window is open, and returns when it closes. */

export function Pop({ open, label, onClose, children }: PopProps) {
    const close = useRef(onClose);
    const button = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        close.current = onClose;
    });

    useEffect(() => {
        if (!open) return;
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        button.current?.focus();

        function onKey(event: KeyboardEvent) {
            if (event.key === "Escape") {
                event.preventDefault();
                close.current();
                return;
            }
            if (event.key !== "Tab") return;
            event.preventDefault();
            button.current?.focus();
        }

        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("keydown", onKey);
            if (previous?.isConnected) previous.focus();
        };
    }, [open]);

    if (!open) return null;

    return createPortal(
        <div className={styles.root}>
            <div className={styles.veil} onClick={() => close.current()} />
            <div className={styles.panel} role="dialog" aria-modal="true" aria-label={label}>
                <button ref={button} type="button" className={styles.close} onClick={() => close.current()}>
                    Close
                </button>
                <div className={styles.body}>{children}</div>
            </div>
        </div>,
        document.body,
    );
}
