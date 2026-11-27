/* Tab row.

   A horizontal row of tabs. The caller names each tab and which one is
   current, and the row reports a choice and a close. The row does not
   know what a tab holds. */

import type { JSX } from "react";
import { X } from "lucide-react";
import { Button, type ButtonProps } from "../button";
import styles from "./s.module.scss";

export function TabRow(props: {
    tabs: readonly { id: string; title: string }[];
    activeId: string | null;
    label: string;
    onActivate: (id: string) => void;
    onClose: (id: string) => void;
}): JSX.Element {
    return (
        <div className={styles.tabRow} role="tablist" aria-label={props.label}>
            {props.tabs.map((tab) => (
                <div
                    key={tab.id}
                    className={styles.tab}
                    role="tab"
                    aria-selected={tab.id === props.activeId}
                    tabIndex={0}
                    onClick={() => props.onActivate(tab.id)}
                    onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        props.onActivate(tab.id);
                    }}
                >
                    <span className={styles.title}>{tab.title}</span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="small"
                        aria-label="Close"
                        className={styles.close}
                        startIcon={X as NonNullable<ButtonProps["startIcon"]>}
                        onClick={(event) => {
                            event.stopPropagation();
                            props.onClose(tab.id);
                        }}
                    />
                </div>
            ))}
        </div>
    );
}
