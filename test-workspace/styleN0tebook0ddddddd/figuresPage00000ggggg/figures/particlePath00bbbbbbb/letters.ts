/* Letters.

   How a label set by MathJax is filled on the canvas. A label is the paths of glyphs.ts, in an em of a
   thousand units with the baseline at zero, scaled to the size of the caption read from the page. No
   letter of the figure is drawn with fillText, so a label is the same formula the caption sets. */

import { glyphs, type SetLabel } from "./glyphs";

/* The shapes, made once. */

const made = new Map<string, Path2D>();

function shape(name: string): Path2D | undefined {
    let path = made.get(name);
    if (!path) {
        const d = glyphs.shapes[name];
        if (!d) return undefined;
        path = new Path2D(d);
        made.set(name, path);
    }
    return path;
}

/* A label with its digits written.

   The label is set with zeros, and each zero, in order, takes the next digit of the text. The digits of
   the formula face share one advance, so no glyph moves. The ascent is the tallest digit's. */

const digit = /^GB-N-3[0-9]$/;

export function withDigits(label: SetLabel, text: string): SetLabel {
    const digits = [...text];
    let next = 0;
    const uses = label.uses.map((use): SetLabel["uses"][number] => {
        if (!digit.test(use[0]) || next >= digits.length) return use;
        return [`GB-N-3${digits[next++]}`, use[1], use[2], use[3], use[4]];
    });
    return { ...label, ascent: Math.max(label.ascent, glyphs.labels.digits.ascent), uses };
}

/* The box of a label at a size, in pixels. */

export function measure(label: SetLabel, size: number) {
    const k = size / 1000;
    return { width: label.width * k, ascent: label.ascent * k, descent: label.descent * k };
}

/* A label filled with its left end on the baseline at a point. */

export function fillLabel(ctx: CanvasRenderingContext2D, label: SetLabel, x: number, y: number, size: number, fill: string) {
    const k = size / 1000;
    ctx.save();
    ctx.fillStyle = fill;
    for (const [name, sx, sy, dx, dy] of label.uses) {
        const path = shape(name);
        if (!path) continue;
        ctx.save();
        ctx.translate(x + dx * k, y + dy * k);
        ctx.scale(sx * k, sy * k);
        ctx.fill(path);
        ctx.restore();
    }
    ctx.restore();
}
