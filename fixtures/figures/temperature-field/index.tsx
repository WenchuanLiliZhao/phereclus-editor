/* Temperature field.

   The steady temperature on a rectangle with an insulated edge and two disks held at fixed temperatures.
   The field is solved once, drawn as a raster, and read under the pointer. Every color the drawing uses
   is taken from the design config and read through the paper.

   The canvas takes the whole width the figure gives it, which is the nine cells of the reading. The
   plate's height follows from that width. The view does not turn, so a touch on the plate may still
   scroll the page; a tap reads the place it falls on. */

import { useEffect, useRef, useState } from "react";
import { inks as inkProperties, numerical } from "./design-config";
import { formatTemperature, paintField } from "./paint";
import { sampleTemperature, solveSteadyTemperature, type Solution } from "./solver";
import styles from "./s.module.css";
import type { Inks, Rgb } from "./types";

function parseColor(value: string): { rgb: Rgb; alpha: number } {
    const channels = (r: string, g: string, b: string, a: string | undefined, unit: number) => {
        const alpha = a === undefined ? 1 : a.endsWith("%") ? Number(a.slice(0, -1)) / 100 : Number(a);
        return { rgb: [Number(r) * unit, Number(g) * unit, Number(b) * unit] as Rgb, alpha };
    };
    const comma = value.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+%?))?\s*\)/);
    if (comma) return channels(comma[1], comma[2], comma[3], comma[4], 1);
    const space = value.match(/rgba?\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+%?))?\s*\)/);
    if (space) return channels(space[1], space[2], space[3], space[4], 1);
    const srgb = value.match(/color\(srgb\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+%?))?\)/);
    if (srgb) return channels(srgb[1], srgb[2], srgb[3], srgb[4], 255);
    return { rgb: [0, 0, 0], alpha: 1 };
}

function pigmentSource(token: string): string {
    if (token.startsWith("--")) return `var(${token})`;
    return `var(--${token})`;
}

function readInks(box: HTMLElement): Inks {
    const mark = document.createElement("span");
    mark.hidden = true;
    box.append(mark);
    const computed = (paint: string) => {
        mark.style.color = paint;
        return getComputedStyle(mark).color;
    };
    const pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const paperCss = computed(`var(${inkProperties.paper})`);
    const opaque = (paint: string): Rgb => {
        if (!pixel) return [0, 0, 0];
        pixel.fillStyle = paperCss;
        pixel.fillRect(0, 0, 1, 1);
        pixel.fillStyle = computed(paint);
        pixel.fillRect(0, 0, 1, 1);
        const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data;
        return [r, g, b];
    };
    const resolveOpaque = (property: string): Rgb => {
        const read = parseColor(computed(pigmentSource(property)));
        if (read.alpha >= 0.999) return read.rgb;
        return opaque(pigmentSource(property));
    };
    const out: Inks = {
        paper: opaque(pigmentSource(inkProperties.paper)),
        warm: resolveOpaque(inkProperties.warm),
        cool: resolveOpaque(inkProperties.cool),
    };
    mark.remove();
    return out;
}

/* The figure. */

export default function TemperatureField() {
    const holder = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const [reading, setReading] = useState<{ text: string; x: number; y: number } | null>(null);

    useEffect(() => {
        const box = holder.current;
        const surface = canvas.current;
        const letter = box?.querySelector("[data-letter]");
        const ctx = surface?.getContext("2d");
        if (!box || !surface || !ctx || !(letter instanceof HTMLElement)) return;

        const solution: Solution = solveSteadyTemperature();
        let cssWidth = 0;
        let fieldHeight = 0;

        const layout = () => {
            const next = surface.clientWidth;
            if (next < 2) return;
            const inks = readInks(box);
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            cssWidth = next;
            fieldHeight = cssWidth / numerical.plateAspect;
            surface.style.height = `${fieldHeight}px`;
            surface.width = Math.round(cssWidth * ratio);
            surface.height = Math.round(fieldHeight * ratio);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, surface.width, surface.height);
            paintField(ctx, solution, inks, surface.width, surface.height);
        };

        const updateRead = (clientX: number, clientY: number) => {
            const rect = surface.getBoundingClientRect();
            const x = clientX - rect.left;
            const y = clientY - rect.top;
            if (x < 0 || y < 0 || x > cssWidth || y > fieldHeight) {
                setReading(null);
                return;
            }
            const u = x / cssWidth;
            const v = y / fieldHeight;
            const T = sampleTemperature(solution, u, v);
            if (Number.isNaN(T)) {
                setReading(null);
                return;
            }
            const pad = 8;
            const text = formatTemperature(T);
            const estW = text.length * (parseFloat(getComputedStyle(letter).fontSize) || 13) * 0.52;
            let lx = x + pad;
            let ly = y + pad;
            if (lx + estW > cssWidth - 4) lx = x - pad - estW;
            if (ly + 22 > fieldHeight - 4) ly = y - pad - 22;
            lx = Math.max(4, Math.min(lx, cssWidth - estW - 4));
            ly = Math.max(4, Math.min(ly, fieldHeight - 24));
            setReading({ text, x: lx, y: ly });
        };

        const move = (event: PointerEvent) => {
            if (event.pointerType === "touch") return;
            updateRead(event.clientX, event.clientY);
        };

        const tap = (event: PointerEvent) => {
            if (event.pointerType !== "touch") return;
            updateRead(event.clientX, event.clientY);
        };

        const leave = () => {
            setReading(null);
        };

        surface.addEventListener("pointermove", move);
        surface.addEventListener("pointerdown", tap);
        surface.addEventListener("pointerleave", leave);

        layout();
        const resize = new ResizeObserver(() => {
            if (surface.clientWidth !== cssWidth) layout();
        });
        resize.observe(surface);

        return () => {
            resize.disconnect();
            surface.removeEventListener("pointermove", move);
            surface.removeEventListener("pointerdown", tap);
            surface.removeEventListener("pointerleave", leave);
        };
    }, []);

    return (
        <div ref={holder} className={styles.figure}>
            <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
            <span className={styles.letter} data-letter="" hidden />
            {reading && (
                <span className={styles.reading} style={{ left: reading.x, top: reading.y }}>
                    {reading.text}
                </span>
            )}
        </div>
    );
}
