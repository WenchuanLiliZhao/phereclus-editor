/* Paint.

   The raster of the steady temperature field, and the words of a reading. Each pixel takes the solved
   temperature at its place and a color mixed from the paper toward the warm or the cool ink. The drawing
   draws no line at the outer boundary, because that boundary is insulated; the edge the reader sees is
   the edge of the tint. */

import { sampleTemperature, type Solution } from "./solver";
import type { Inks, Rgb } from "./types";

/* The color of a temperature.

   Near zero the plate is the paper. Above zero it moves toward the warm ink, and below zero toward the
   cool ink, in proportion to the largest temperature on the plate. */

function lerp(a: Rgb, b: Rgb, s: number): Rgb {
    return [
        Math.round(a[0] + (b[0] - a[0]) * s),
        Math.round(a[1] + (b[1] - a[1]) * s),
        Math.round(a[2] + (b[2] - a[2]) * s),
    ];
}

export function colorForT(T: number, absMax: number, inks: Inks): Rgb {
    const s = Math.min(Math.abs(T) / absMax, 1);
    return lerp(inks.paper, T >= 0 ? inks.warm : inks.cool, s);
}

/* The raster. */

export function paintField(
    ctx: CanvasRenderingContext2D,
    solution: Solution,
    inks: Inks,
    widthPx: number,
    heightPx: number,
): void {
    const image = ctx.createImageData(widthPx, heightPx);
    const data = image.data;
    for (let py = 0; py < heightPx; py++) {
        const v = (py + 0.5) / heightPx;
        for (let px = 0; px < widthPx; px++) {
            const u = (px + 0.5) / widthPx;
            const [r, g, b] = colorForT(sampleTemperature(solution, u, v), solution.absMax, inks);
            const o = (py * widthPx + px) * 4;
            data[o] = r;
            data[o + 1] = g;
            data[o + 2] = b;
            data[o + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);
}

/* The words of a reading, with the minus sign of the reading face. */

export function formatTemperature(T: number): string {
    const sign = T < 0 ? "−" : "";
    return `${sign}${Math.abs(T).toFixed(1)} °C`;
}
