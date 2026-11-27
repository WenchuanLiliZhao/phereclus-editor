/* Search.

   A field of one size of the controls.
   The height is the height of the size. The line of the word and the slot of the mark are that height,
   so the box has no inset above or below them.
   The mark is drawn through Icon, at the start, and the word begins after it. */

import type { HTMLAttributes, InputHTMLAttributes, KeyboardEvent } from "react";
import { Search as SearchMark } from "lucide-react";
import { Icon } from "../icon";
import { defaultControlSize, type ControlSize } from "../../style/control";
import styles from "./s.module.scss";

/* What the field is given.

   `size` is a size of the controls, not the width of the field.
   `edge` is "own" when the field stands alone, and "none" when it stands inside a box that has an edge,
   such as the panel of a menu: the box keeps the edge, and the field drops its own.
   `input` is the word: a name, and the list the word owns. The rest is the box:
   a measurement mark, for one, is read from the box and not from the word. */

type SearchInput = Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "onChange" | "onKeyDown" | "value" | "defaultValue" | "placeholder" | "disabled" | "type" | "className" | "children"
>;

type SearchProps = Omit<HTMLAttributes<HTMLLabelElement>, "onChange" | "onKeyDown"> & {
    size?: ControlSize;
    edge?: "own" | "none";
    placeholder?: string;
    value?: string;
    defaultValue?: string;
    disabled?: boolean;
    input?: SearchInput;
    onChange?: (value: string) => void;
    onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
};

/* The field. */

export function Search({
    size = defaultControlSize,
    edge = "own",
    className,
    placeholder = "Search",
    value,
    defaultValue,
    disabled,
    input,
    onChange,
    onKeyDown,
    ...rest
}: SearchProps) {
    const names = [styles.search, styles[size], edge === "none" ? styles.bare : undefined, className].filter(Boolean).join(" ");

    return (
        <label className={names} data-size={size} {...rest}>
            <span className={styles.slot}>
                <Icon icon={SearchMark} />
            </span>
            <input
                {...input}
                className={styles.field}
                type="search"
                placeholder={placeholder}
                value={value}
                defaultValue={defaultValue}
                disabled={disabled}
                onChange={onChange ? (event) => onChange(event.target.value) : undefined}
                onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                    onKeyDown?.(event);
                }}
            />
        </label>
    );
}
