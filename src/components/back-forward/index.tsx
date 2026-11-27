/* Back and forward.

   Two controls for the history of one place. Back shows the previous entry.
   Forward shows the next. Each is quiet when it has nowhere to go.
   The pair does not know what the entries are. */

import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button, type ButtonProps } from "../button";
import styles from "./s.module.scss";

export function BackForward({
    canBack,
    canForward,
    onBack,
    onForward,
}: {
    canBack: boolean;
    canForward: boolean;
    onBack: () => void;
    onForward: () => void;
}) {
    return (
        <div className={styles.backForward}>
            <Button
                type="button"
                variant="ghost"
                size="medium"
                aria-label="Back"
                disabled={!canBack}
                startIcon={ArrowLeft as NonNullable<ButtonProps["startIcon"]>}
                onClick={onBack}
            />
            <Button
                type="button"
                variant="ghost"
                size="medium"
                aria-label="Forward"
                disabled={!canForward}
                startIcon={ArrowRight as NonNullable<ButtonProps["startIcon"]>}
                onClick={onForward}
            />
        </div>
    );
}
