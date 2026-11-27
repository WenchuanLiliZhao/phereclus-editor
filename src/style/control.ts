/* Control.

   The names of the sizes a control may take. Each name stands for a height, written once in the control
   mixin of the scale, and a control of that size reads its height from the name. */

/* The sizes, smallest first. */

export const controlSizes = ["small", "medium", "large"] as const;

/* One size. */

export type ControlSize = (typeof controlSizes)[number];

/* The size a control takes when none is given. */

export const defaultControlSize: ControlSize = "medium";

/* The variable that holds the height of a size. */

export function controlHeight(size: ControlSize): string {
    return `--control-height-${size}`;
}
