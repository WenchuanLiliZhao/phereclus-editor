/* Tags.

   A field that holds words already committed, and the word being typed.
   A comma commits the word being typed. The comma is not part of the word.
   A committed word is a button, so it can be removed. It is not a pill, which answers no press,
   and it is not a label, which names a control or a group. */

import { useRef, type KeyboardEvent, type Ref } from "react";
import { Button } from "../button";
import { defaultControlSize, type ControlSize } from "../../style/control";
import styles from "./s.module.scss";

/* What the field is given.

   `value` is the words already committed, in order. `draft` is the word being typed.
   `label` names the field for the reader. `edge` is "own" when the field stands alone,
   and "none" when it stands inside a box that has an edge. */

type TagsProps = {
    size?: ControlSize;
    edge?: "own" | "none";
    label: string;
    value: readonly string[];
    draft: string;
    placeholder?: string;
    disabled?: boolean;
    inputRef?: Ref<HTMLInputElement>;
    onChange: (value: readonly string[], draft: string) => void;
    onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
};

/* The words in `draft`, joined onto `tags`.

   Each word is trimmed. An empty word is dropped, and a word already kept is kept once. */

export function commitTags(tags: readonly string[], draft: string): string[] {
    const next = [...tags];
    const seen = new Set(next);
    for (const piece of draft.split(",")) {
        const word = piece.trim();
        if (word === "" || seen.has(word)) continue;
        seen.add(word);
        next.push(word);
    }
    return next;
}

/* Apply a typed value.

   A comma commits every word before it and leaves the remainder as the draft.
   A value with no comma is only the draft. */

function applyDraft(tags: readonly string[], raw: string): { value: string[]; draft: string } {
    const parts = raw.split(",");
    if (parts.length === 1) return { value: [...tags], draft: raw };
    const draft = parts.pop() ?? "";
    return { value: commitTags(tags, parts.join(",")), draft };
}

/* The field. */

export function Tags({
    size = defaultControlSize,
    edge = "own",
    label,
    value,
    draft,
    placeholder,
    disabled,
    inputRef,
    onChange,
    onKeyDown,
}: TagsProps) {
    const composing = useRef(false);
    const names = [styles.tags, styles[size], edge === "none" ? styles.bare : undefined].filter(Boolean).join(" ");

    function change(raw: string) {
        if (composing.current) {
            onChange(value, raw);
            return;
        }
        const next = applyDraft(value, raw);
        onChange(next.value, next.draft);
    }

    function onKey(event: KeyboardEvent<HTMLInputElement>) {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === ",") {
            event.preventDefault();
            const next = applyDraft(value, `${draft},`);
            onChange(next.value, next.draft);
            return;
        }
        if (event.key === "Backspace" && draft === "" && value.length > 0) {
            event.preventDefault();
            onChange(value.slice(0, -1), "");
            return;
        }
        onKeyDown?.(event);
    }

    return (
        <div className={names} data-size={size}>
            {value.map((word) => (
                <Button
                    key={word}
                    size="small"
                    variant="outlined"
                    disabled={disabled}
                    aria-label={`Remove ${word}`}
                    onClick={() => onChange(value.filter((item) => item !== word), draft)}
                >
                    {word}
                </Button>
            ))}
            <input
                ref={inputRef}
                className={styles.field}
                type="text"
                aria-label={label}
                spellCheck={false}
                disabled={disabled}
                placeholder={value.length === 0 ? placeholder : undefined}
                value={draft}
                onChange={(event) => change(event.target.value)}
                onKeyDown={onKey}
                onCompositionStart={() => {
                    composing.current = true;
                }}
                onCompositionEnd={(event) => {
                    composing.current = false;
                    const next = applyDraft(value, event.currentTarget.value);
                    onChange(next.value, next.draft);
                }}
            />
        </div>
    );
}
