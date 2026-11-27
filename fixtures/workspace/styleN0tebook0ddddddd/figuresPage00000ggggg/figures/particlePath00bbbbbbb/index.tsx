/* Particle path.

   The path of a particle in a box of three walls, with its shadow on each wall. A drag turns the view inside the octant of the box. The hand over the path
   reads one time: the point, its perpendiculars to the walls, the feet of those on the axes, and the time
   beside the point. Every color, weight, angle and term of the projection is taken from the design config,
   design-config.scss and design-config.ts, and every letter from glyphs.ts.

   The canvas takes the width of its holder, and its height is fitted to that width once, so a turn of the
   view redraws the canvas and never resizes it. The hand is taken by the holder, which fills the plate
   inside the edge of the figure, so a drag that begins beside the canvas still turns the view. */

import { useEffect, useRef } from "react";
import { hand, inks as inkProperties, view as config } from "./design-config";
import { extent, paintReading, paintStill, pick, sceneOf, type Inks, type Rgb, type Scene } from "./paint";
import styles from "./s.module.scss";
import { fit, reach, type View } from "./view";

/* A color read from the page.

   The canvas cannot take a custom property, so each ink of the design config is set on a hidden mark inside
   the holder, computed by the page in the region the figure stands in, and laid on the paper on a canvas of
   one pixel, from which it is read back in bytes. A transparent step is so read as it lies on the paper. */

function readInks(box: HTMLElement): Inks {
    const mark = document.createElement("span");
    mark.hidden = true;
    box.append(mark);
    const computed = (paint: string) => {
        mark.style.color = paint;
        return getComputedStyle(mark).color;
    };
    const pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const paper = computed(`var(${inkProperties.paper})`);
    const opaque = (paint: string): Rgb => {
        if (!pixel) return [0, 0, 0];
        pixel.fillStyle = paper;
        pixel.fillRect(0, 0, 1, 1);
        pixel.fillStyle = computed(paint);
        pixel.fillRect(0, 0, 1, 1);
        const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data;
        return [r, g, b];
    };
    const inks = Object.fromEntries(Object.entries(inkProperties).map(([name, property]) => [name, opaque(`var(${property})`)])) as Inks;
    mark.remove();
    return inks;
}

/* The figure. */

export function ParticlePath() {
    const holder = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const box = holder.current;
        const surface = canvas.current;
        const letter = box?.querySelector("[data-letter]");
        const ctx = surface?.getContext("2d");
        if (!box || !surface || !ctx || !(letter instanceof HTMLElement)) return;

        let inks = readInks(box);
        let unit = 1.7;
        let size = 13;
        let ratio = 1;
        let width = 0;
        let view: View | undefined;
        let scene: Scene | undefined;
        let reading: number | undefined;
        const turn = { ...reach.opening };
        const cache = document.createElement("canvas");
        const cached = cache.getContext("2d");

        const draw = () => {
            if (!view || !scene) return;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, surface.width, surface.height);
            ctx.drawImage(cache, 0, 0);
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            if (reading !== undefined) paintReading(ctx, scene, reading, inks, unit, size);
        };

        const paint = () => {
            if (!view || !cached) return;
            scene = sceneOf(view);
            cached.setTransform(1, 0, 0, 1, 0, 0);
            cached.clearRect(0, 0, cache.width, cache.height);
            cached.setTransform(ratio, 0, 0, ratio, 0, 0);
            paintStill(cached, scene, inks, unit, size);
            draw();
        };

        /* The layout follows the width of the canvas and nothing else. The height the canvas is given
           is not a change of width, so it does not lay the figure out again. */

        const layout = () => {
            const next = surface.clientWidth;
            if (next < 2) return;
            const style = getComputedStyle(letter);
            size = parseFloat(style.fontSize) || size;
            unit = parseFloat(getComputedStyle(box).getPropertyValue("--article-step")) / 10 || unit;
            inks = readInks(box);
            ratio = Math.min(window.devicePixelRatio || 1, 2);
            width = next;
            const margin = config.margin * size;
            view = fit(width, margin, extent, turn.azimuth, turn.elevation);
            surface.style.height = `${view.height}px`;
            surface.width = Math.round(width * ratio);
            surface.height = Math.round(view.height * ratio);
            cache.width = surface.width;
            cache.height = surface.height;
            paint();
        };

        let press: { x: number; y: number; moved: boolean } | undefined;

        const local = (event: PointerEvent) => {
            const rect = surface.getBoundingClientRect();
            return { x: event.clientX - rect.left, y: event.clientY - rect.top };
        };

        const read = (x: number, y: number) => {
            const next = scene ? pick(scene, x, y, unit) : undefined;
            if (next === reading) return;
            reading = next;
            draw();
        };

        const down = (event: PointerEvent) => {
            if (event.button !== 0) return;
            try {
                box.setPointerCapture(event.pointerId);
            } catch {
                /* A press the pointer will not capture still turns the view. */
            }
            press = { ...local(event), moved: false };
        };

        const move = (event: PointerEvent) => {
            const here = local(event);
            if (!press) {
                if (event.pointerType !== "touch") read(here.x, here.y);
                return;
            }
            if (!press.moved && Math.hypot(here.x - press.x, here.y - press.y) < hand.pressReach) return;
            if (!press.moved) {
                box.dataset.held = "";
                reading = undefined;
            }
            press.moved = true;
            const perPixel = (config.turn * Math.PI) / 180 / Math.max(width, 1);
            turn.azimuth = Math.min(reach.most, Math.max(reach.least, turn.azimuth - (here.x - press.x) * perPixel));
            turn.elevation = Math.min(reach.highest, Math.max(reach.lowest, turn.elevation + (here.y - press.y) * perPixel));
            press.x = here.x;
            press.y = here.y;
            if (view) view = view.turned(turn.azimuth, turn.elevation);
            paint();
        };

        const release = (event: PointerEvent) => {
            const tapped = press && !press.moved;
            press = undefined;
            delete box.dataset.held;
            const here = local(event);
            if (tapped || event.pointerType !== "touch") read(here.x, here.y);
        };

        const leave = () => {
            if (press) return;
            reading = undefined;
            draw();
        };

        box.addEventListener("pointerdown", down);
        box.addEventListener("pointermove", move);
        box.addEventListener("pointerup", release);
        box.addEventListener("pointercancel", release);
        box.addEventListener("pointerleave", leave);

        layout();
        const resize = new ResizeObserver(() => {
            if (surface.clientWidth !== width) layout();
        });
        resize.observe(surface);
        let cancelled = false;
        document.fonts.ready.then(() => {
            if (!cancelled) layout();
        });

        return () => {
            cancelled = true;
            resize.disconnect();
            box.removeEventListener("pointerdown", down);
            box.removeEventListener("pointermove", move);
            box.removeEventListener("pointerup", release);
            box.removeEventListener("pointercancel", release);
            box.removeEventListener("pointerleave", leave);
        };
    }, []);

    return (
        <div ref={holder} className={styles.figure}>
            <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
            <span className={styles.letter} data-letter="" hidden />
        </div>
    );
}

export default ParticlePath;
