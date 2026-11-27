/* Button.

   A control that acts when it is pressed, or a link drawn in the same box.
   Its variant gives its weight on the page, and its size gives its height, read from the name of the size,
   so that it stands level with the other controls of that size on a row.
   An icon is drawn through Icon, before the label, after it, or alone. A control with an icon alone has no word
   on it, so the caller names the action with `aria-label`.
   Given `as`, the control is that link of the router and takes the link's own props. */

import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Link, NavLink, type LinkProps, type NavLinkProps } from "react-router";
import { Icon } from "../icon";
import { defaultControlSize, type ControlSize } from "../../style/control";
import styles from "./s.module.scss";

/* The weights a button may take.

   Ghost has no ground and no edge, outlined has an edge, and contained is filled with the ink. */

export type ButtonVariant = "ghost" | "outlined" | "contained";

/* What every control is given, apart from the element it is drawn as. */

type ButtonChrome = {
    variant?: ButtonVariant;
    size?: ControlSize;
    startIcon?: LucideIcon;
    endIcon?: LucideIcon;
    className?: string;
};

/* A control drawn as a button. */

type ButtonAsButton = ButtonChrome &
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className"> & {
        as?: "button";
        type?: "button" | "submit" | "reset";
    };

/* A control drawn as a link. */

type ButtonAsLink = ButtonChrome &
    Omit<LinkProps, "className"> & {
        as: typeof Link;
    };

/* A control drawn as a navigation link.

   The class, the style, and the label stay the control's, so the link's render props are not taken. */

type ButtonAsNavLink = ButtonChrome &
    Omit<NavLinkProps, "className" | "style" | "children"> & {
        as: typeof NavLink;
        style?: CSSProperties;
        children?: ReactNode;
    };

/* What the control is given. */

export type ButtonProps = ButtonAsButton | ButtonAsLink | ButtonAsNavLink;

/* The box.

   The same classes whatever element the control is drawn as. A control with no label is square. */

function classNames(variant: ButtonVariant, size: ControlSize, className: string | undefined, labelled: boolean) {
    return [styles.button, styles[variant], styles[size], labelled ? undefined : styles.only, className]
        .filter(Boolean)
        .join(" ");
}

/* The face.

   The icon slots and the label, in the order the control is read. */

function Face({
    startIcon,
    endIcon,
    labelled,
    children,
}: {
    startIcon?: LucideIcon;
    endIcon?: LucideIcon;
    labelled: boolean;
    children?: ReactNode;
}) {
    return (
        <>
            {startIcon ? (
                <span className={styles.slot}>
                    <Icon icon={startIcon} />
                </span>
            ) : null}
            {labelled ? <span className={styles.label}>{children}</span> : null}
            {endIcon ? (
                <span className={styles.slot}>
                    <Icon icon={endIcon} />
                </span>
            ) : null}
        </>
    );
}

/* A link of the router.

   The chrome is drawn here, and the rest is the link's. */

function isRouterLink(props: ButtonProps): props is ButtonAsLink | ButtonAsNavLink {
    return props.as === Link || props.as === NavLink;
}

function LinkButton(props: ButtonAsLink | ButtonAsNavLink) {
    const { variant = "outlined", size = defaultControlSize, startIcon, endIcon, className, children, as: Comp, ...rest } = props;
    const labelled = children !== undefined && children !== null && children !== false;
    return (
        <Comp className={classNames(variant, size, className, labelled)} data-size={size} {...rest}>
            <Face startIcon={startIcon} endIcon={endIcon} labelled={labelled}>
                {children}
            </Face>
        </Comp>
    );
}

/* A button.

   The type is button unless the caller asks for a submit or a reset. */

function NativeButton({
    variant = "outlined",
    size = defaultControlSize,
    startIcon,
    endIcon,
    className,
    children,
    type = "button",
    as,
    ...rest
}: ButtonAsButton) {
    void as;
    const labelled = children !== undefined && children !== null && children !== false;
    return (
        <button type={type} className={classNames(variant, size, className, labelled)} data-size={size} {...rest}>
            <Face startIcon={startIcon} endIcon={endIcon} labelled={labelled}>
                {children}
            </Face>
        </button>
    );
}

/* The control.

   A button when no link is given, and that link when one is. */

export function Button(props: ButtonProps) {
    if (isRouterLink(props)) return <LinkButton {...props} />;
    return <NativeButton {...props} />;
}
