/* Type.

   The names of the steps of running text. Each name stands for a size, written once in the steps
   mixin of the scale, and a thing set at a step of the reading reads its size from the name. */

/* The steps, largest first.

   The order is the order of the scale. */

export const textSteps = ["heading", "crosshead", "pull", "subheading", "body", "box-text", "caption"] as const;

/* One step. */

export type TextStep = (typeof textSteps)[number];

/* The variable that holds the size of a step. */

export function textSize(step: TextStep): string {
    return `--scale-${step}`;
}
