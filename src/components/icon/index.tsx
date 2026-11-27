/* Icon.

   A Lucide icon set as a letter of the text it stands in. Its size is the icon size of the style, taken in the
   cap height of that text; it is centred on the middle of the capitals and takes the height of a capital in the
   line; its stroke is the stem of the text, at the weight and in the face the text computes; its color is the
   color of the text. A document draws every icon through this component and never a Lucide component alone.

   An icon without a label is hidden from assistive technology, because the word beside it says what it means.
   An icon that stands alone is given a label, and it is announced as an image. */

import { useLayoutEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { onFaces, stem } from "./stem";
import styles from "./s.module.scss";

/* What the icon is given. */

type IconProps = {
    icon: LucideIcon;
    label?: string;
    className?: string;
};

/* The icon.

   The stroke is written in em and drawn without scaling, so it follows the size of the text without
   a second reading. It is read again when a face loads. */

export function Icon({ icon: Glyph, label, className }: IconProps) {
    const ref = useRef<SVGSVGElement>(null);

    useLayoutEffect(() => {
        const node = ref.current;
        if (!node) return;
        const read = () => {
            node.style.strokeWidth = `${stem(getComputedStyle(node))}em`;
        };
        read();
        return onFaces(read);
    }, []);

    return (
        <Glyph
            ref={ref}
            className={className ? `${styles.icon} ${className}` : styles.icon}
            nonScalingStroke
            preserveAspectRatio="xMidYMid slice"
            role={label ? "img" : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
        />
    );
}
