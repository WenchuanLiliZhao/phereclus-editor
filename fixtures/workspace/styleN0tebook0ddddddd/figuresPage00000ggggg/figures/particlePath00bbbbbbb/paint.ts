/* Paint.

   The drawing of the box, the path and its shadows, and the reading of one time on the path. Every color,
   weight and mark of direction is taken from the design config, design-config.scss and design-config.ts,
   and every letter from glyphs.ts. Lengths are in CSS pixels; a weight is multiplied by the unit of the
   drawing.

   The marks are laid from the back to the front. The walls stand behind everything at every view the
   drag reaches. They are not filled: each is drawn by its net and closed by its edges, so the paper stays
   open behind the path. The shadows lie on the walls, and the path is laid last, in one ink, with the heads
   that mark its direction. */

import { coordinate, direction, grid, view as config, weight, type inks } from "./design-config";
import { glyphs, type SetLabel } from "./glyphs";
import { fillLabel, measure, withDigits } from "./letters";
import { at, motion, samples, type Vec3 } from "./motion";
import type { View } from "./view";

export type Rgb = [number, number, number];
export type Inks = Record<keyof typeof inks, Rgb>;

const css = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;

/* The box.

   Wall k is the plane on which coordinate k is zero. The axes run from the corner where the walls meet, a
   little past the box, by the length the design config gives, so their heads and letters stand clear of it. */

type Axis = 0 | 1 | 2;

const axes: Axis[] = [0, 1, 2];

const axisLength = config.axisLength;

const walls: Vec3[][] = [
    [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]],
    [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
];

const tip = (k: Axis): Vec3 => {
    const p: Vec3 = [0, 0, 0];
    p[k] = axisLength;
    return p;
};

const onWall = (p: Vec3, k: Axis): Vec3 => {
    const q: Vec3 = [p[0], p[1], p[2]];
    q[k] = 0;
    return q;
};

const onAxis = (p: Vec3, k: Axis): Vec3 => {
    const q: Vec3 = [0, 0, 0];
    q[k] = p[k];
    return q;
};

/* The points the canvas must hold at every view. */

export const extent: Vec3[] = [
    ...[0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z): Vec3 => [x, y, z]))),
    ...axes.map(tip),
];

/* The scene.

   The canvas images of the path and of its shadows, at one view. The scene is made again only when the
   view turns. */

type Placed = [number, number, number];

export type Scene = {
    view: View;
    path: Placed[];
    shadows: Placed[][];
};

export function sceneOf(view: View): Scene {
    const path = samples.map(({ p }) => view.project(p));
    const shadows = axes.map((k) => samples.map(({ p }) => view.project(onWall(p, k))));
    return { view, path, shadows };
}

/* A line through placed points. */

function trace(ctx: CanvasRenderingContext2D, points: Placed[] | [number, number][]) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
}

/* An axis.

   The shaft stops inside the head, so its cap does not show past the point. */

function paintAxis(ctx: CanvasRenderingContext2D, view: View, k: Axis, ink: string, unit: number) {
    const [ox, oy] = view.project([0, 0, 0]);
    const [tx, ty] = view.project(tip(k));
    const length = Math.hypot(tx - ox, ty - oy);
    if (length < 1) return;
    const ux = (tx - ox) / length;
    const uy = (ty - oy) / length;
    const long = weight.axisHead.long * unit;
    const half = weight.axisHead.half * unit;
    ctx.strokeStyle = ink;
    ctx.lineWidth = weight.axis * unit;
    ctx.lineCap = "butt";
    trace(ctx, [[ox, oy], [tx - ux * long * 0.7, ty - uy * long * 0.7]]);
    ctx.stroke();
    paintHead(ctx, [tx, ty], [tx - ux * long, ty - uy * long], half, ink);
}

/* The letter of an axis.

   It stands beyond the head, along the axis, by the gap and by the half of its box that faces the head. */

function paintAxisLetter(ctx: CanvasRenderingContext2D, view: View, k: Axis, ink: string, unit: number, size: number) {
    const label = glyphs.labels[(["x", "y", "z"] as const)[k]];
    const box = measure(label, size);
    const [ox, oy] = view.project([0, 0, 0]);
    const [tx, ty] = view.project(tip(k));
    const length = Math.hypot(tx - ox, ty - oy) || 1;
    const ux = (tx - ox) / length;
    const uy = (ty - oy) / length;
    const height = box.ascent + box.descent;
    const reachOut = weight.labelGap * unit + Math.abs(ux) * (box.width / 2) + Math.abs(uy) * (height / 2);
    const cx = tx + ux * reachOut;
    const cy = ty + uy * reachOut;
    fillLabel(ctx, label, cx - box.width / 2, cy - height / 2 + box.ascent, size, ink);
}

/* The still drawing.

   Everything but the reading of a time, laid from the back to the front. */

export function paintStill(ctx: CanvasRenderingContext2D, scene: Scene, inks: Inks, unit: number, size: number) {
    const { view } = scene;
    ctx.lineJoin = "round";

    /* The net. On wall k, the lines of each other coordinate at the inner divisions, from edge to edge. */

    ctx.strokeStyle = css(inks.grid);
    ctx.lineWidth = weight.grid * unit;
    ctx.lineCap = "butt";
    ctx.beginPath();
    for (const k of axes) {
        for (const j of axes) {
            if (j === k) continue;
            const m = (3 - k - j) as Axis;
            for (let n = 1; n < grid.divisions; n += 1) {
                const from: Vec3 = [0, 0, 0];
                const to: Vec3 = [0, 0, 0];
                from[j] = to[j] = n / grid.divisions;
                to[m] = 1;
                const [ax, ay] = view.project(from);
                const [bx, by] = view.project(to);
                ctx.moveTo(ax, ay);
                ctx.lineTo(bx, by);
            }
        }
    }
    ctx.stroke();

    ctx.strokeStyle = css(inks.edge);
    ctx.lineWidth = weight.edge * unit;
    for (const wall of walls) {
        trace(ctx, wall.map((p) => view.project(p)));
        ctx.closePath();
        ctx.stroke();
    }
    for (const k of axes) paintAxis(ctx, view, k, css(inks.axis), unit);

    ctx.strokeStyle = css(inks.shadow);
    ctx.lineWidth = weight.shadow * unit;
    ctx.lineCap = "round";
    for (const shadow of scene.shadows) {
        trace(ctx, shadow);
        ctx.stroke();
    }

    /* The path. */

    const pathInk = css(inks.path);
    const run = along(scene.path);
    const long = weight.pathHead.long * unit;
    const half = weight.pathHead.half * unit;
    const end = direction.mark === "end" && run.total > 2 * long ? run.at(run.total - long * 0.7) : undefined;
    const drawn = end ? [...scene.path.slice(0, end.piece + 1), end.point] : scene.path;

    ctx.lineWidth = weight.path * unit;
    ctx.lineCap = "round";
    ctx.strokeStyle = pathInk;
    trace(ctx, drawn);
    ctx.stroke();

    /* The heads of direction. At the end, the point of the head is the end of the path and the path stops
       inside the head. Along the path, each head is centred on the line, at an even length of the path in
       space, so the heads keep their places on the path as the view turns. */

    if (end) {
        const base = run.at(run.total - long);
        paintHead(ctx, scene.path[scene.path.length - 1], base.point, half, pathInk);
    } else if (direction.mark === "along") {
        for (let n = 0; n < direction.along; n += 1) {
            const i = sampleAtLength(((n + 0.5) / direction.along) * spaceLength[spaceLength.length - 1]);
            const middle = run.lengths[i];
            const point = run.at(Math.min(run.total, middle + long / 2));
            const base = run.at(Math.max(0, middle - long / 2));
            paintHead(ctx, point.point, base.point, half, pathInk);
        }
    }

    for (const k of axes) paintAxisLetter(ctx, view, k, css(inks.letter), unit, size);
}

/* Length along a line.

   The lengths of a line on the canvas from its first point, and the place at a given length, with the piece
   it lies on. A head is measured on the canvas, since its length is a length of the page. */

function along(points: Placed[]) {
    const lengths = [0];
    for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const total = lengths[lengths.length - 1];
    const at = (length: number): { piece: number; point: Placed } => {
        let piece = 0;
        while (piece < points.length - 2 && lengths[piece + 1] < length) piece += 1;
        const a = points[piece];
        const b = points[piece + 1];
        const span = lengths[piece + 1] - lengths[piece];
        const share = span > 0 ? Math.min(1, Math.max(0, (length - lengths[piece]) / span)) : 0;
        return { piece, point: [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share] };
    };
    return { lengths, total, at };
}

/* The length of the path in space, from its first sample, and the sample nearest a given length. */

const spaceLength = samples.reduce<number[]>((out, { p }, i) => {
    out.push(i === 0 ? 0 : out[i - 1] + Math.hypot(p[0] - samples[i - 1].p[0], p[1] - samples[i - 1].p[1], p[2] - samples[i - 1].p[2]));
    return out;
}, []);

function sampleAtLength(length: number): number {
    let i = 0;
    while (i < spaceLength.length - 1 && spaceLength[i] < length) i += 1;
    return i;
}

/* A head.

   A filled triangle whose point is the tip and whose base, of the given half-width, stands across the line
   at the base point. */

function paintHead(ctx: CanvasRenderingContext2D, tip: Placed | [number, number], base: Placed | [number, number], half: number, ink: string) {
    const length = Math.hypot(tip[0] - base[0], tip[1] - base[1]);
    if (length < 1e-6) return;
    const ux = (tip[0] - base[0]) / length;
    const uy = (tip[1] - base[1]) / length;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(tip[0], tip[1]);
    ctx.lineTo(base[0] - uy * half, base[1] + ux * half);
    ctx.lineTo(base[0] + uy * half, base[1] - ux * half);
    ctx.closePath();
    ctx.fill();
}

/* The time under the hand.

   The nearest place on the path within the reach, measured on the canvas. Where two pieces of the path
   cross, the nearer to the reader is taken. */

export function pick(scene: Scene, x: number, y: number, unit: number): number | undefined {
    const reach = weight.reach * unit;
    let best: { distance: number; depth: number; t: number } | undefined;
    for (let i = 0; i + 1 < scene.path.length; i += 1) {
        const a = scene.path[i];
        const b = scene.path[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const span = dx * dx + dy * dy;
        const share = span > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / span)) : 0;
        const distance = Math.hypot(a[0] + dx * share - x, a[1] + dy * share - y);
        if (distance > reach) continue;
        const depth = a[2] + (b[2] - a[2]) * share;
        const t = samples[i].t + (samples[i + 1].t - samples[i].t) * share;
        if (!best || distance < best.distance - 1 || (distance < best.distance + 1 && depth > best.depth)) best = { distance, depth, t };
    }
    return best?.t;
}

/* The reading of a time.

   The point on the path, its feet on the three walls, and the feet of those on the axes. The
   perpendiculars from the point are dashed; the lines from each foot on a wall to the two axes of that
   wall, one order further from the point, are dotted. The reading is laid over the whole drawing, because
   it is what the reader asked to see. The time stands beside the point, and the value
   of each coordinate beside its foot on its axis, each on a ground of the paper. */

export function paintReading(ctx: CanvasRenderingContext2D, scene: Scene, t: number, inks: Inks, unit: number, size: number) {
    const { view } = scene;
    const p = at(Math.min(motion.span, Math.max(0, t)));
    const placed = view.project(p);
    const feet = axes.map((k) => onWall(p, k));
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = css(inks.guide);

    ctx.lineWidth = weight.toAxis * unit;
    ctx.setLineDash(weight.toAxisDash.map((d) => d * unit));
    for (const k of axes) {
        for (const j of axes) {
            if (j === k) continue;
            trace(ctx, [view.project(feet[k]), view.project(onAxis(p, j))]);
            ctx.stroke();
        }
    }

    ctx.lineWidth = weight.perpendicular * unit;
    ctx.lineCap = "butt";
    ctx.setLineDash(weight.perpendicularDash.map((d) => d * unit));
    for (const foot of feet) {
        trace(ctx, [placed, view.project(foot)]);
        ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.fillStyle = css(inks.point);
    const dots: [Vec3, number][] = [...feet.map((f): [Vec3, number] => [f, weight.foot]), ...axes.map((k): [Vec3, number] => [onAxis(p, k), weight.foot]), [p, weight.point]];
    for (const [at3, radius] of dots) {
        const [x, y] = view.project(at3);
        ctx.beginPath();
        ctx.arc(x, y, radius * unit, 0, 2 * Math.PI);
        ctx.fill();
    }

    const pad = weight.labelPad * unit;
    const taken: Ground[] = [];
    const lines: [number, number][][] = [
        ...axes.map((k) => [view.project([0, 0, 0]), view.project(tip(k))].map(([x, y]): [number, number] => [x, y])),
        ...feet.map((f) => [placed, view.project(f)].map(([x, y]): [number, number] => [x, y])),
        ...axes.flatMap((k) => axes.filter((j) => j !== k).map((j) => [view.project(feet[k]), view.project(onAxis(p, j))].map(([x, y]): [number, number] => [x, y]))),
    ];
    const marks = [...scene.path.map(([x, y]): [number, number] => [x, y]), ...lines.flatMap(([a, b]) => pointsOn(a, b, unit * 2))];
    const lay = (label: SetLabel, ground: Ground) => {
        const box = measure(label, size);
        ctx.fillStyle = css(inks.paper);
        ctx.fillRect(ground.left, ground.top, ground.width, ground.height);
        fillLabel(ctx, label, ground.left + pad, ground.top + pad + box.ascent, size, css(inks.letter));
        taken.push(ground);
    };

    const time = withDigits(glyphs.labels.time, t.toFixed(2).replace(".", ""));
    const timeGap = weight.labelGap * unit + weight.point * unit;
    lay(time, placeLabel(scene, cornersAbout(placed, measure(time, size), timeGap, pad), scene.path, taken));

    /* Each coordinate stands from its foot along a dotted line that meets the foot, turned back, or across
       its axis, and takes the place that covers the least of the path and of the lines of the reading. */

    for (const k of axes) {
        const value = withDigits(glyphs.labels[(["xValue", "yValue", "zValue"] as const)[k]], p[k].toFixed(coordinate.decimals).replace(".", ""));
        const box = measure(value, size);
        const foot = view.project(onAxis(p, k));
        const away: [number, number][] = axes
            .filter((j) => j !== k)
            .map((j) => {
                const [x, y] = view.project(feet[j]);
                return [foot[0] - x, foot[1] - y];
            });
        const [ax, ay] = view.project(tip(k));
        const [ox, oy] = view.project([0, 0, 0]);
        away.push([-(ay - oy), ax - ox], [ay - oy, -(ax - ox)]);
        const gap = weight.labelGap * unit + weight.foot * unit;
        const places = away.flatMap(([dx, dy]) => {
            const length = Math.hypot(dx, dy);
            if (length < 1e-6) return [];
            return [groundFrom(foot, [dx / length, dy / length], box, gap, pad)];
        });
        lay(value, placeLabel(scene, places, marks, taken));
    }
    ctx.restore();
}

/* The places of a label.

   A ground of the paper about a label, with its box and its pad. About a point, the four corners. From a
   point along a direction, the ground whose nearest side stands the gap beyond the point, so the ground
   keeps clear of the point whichever way the direction runs. */

type Ground = { left: number; top: number; width: number; height: number };
type Box = { width: number; ascent: number; descent: number };

function cornersAbout([x, y]: Placed, box: Box, gap: number, pad: number): Ground[] {
    const width = box.width + 2 * pad;
    const height = box.ascent + box.descent + 2 * pad;
    return [
        { left: x + gap - pad, top: y - gap - height + pad, width, height },
        { left: x - gap - width + pad, top: y - gap - height + pad, width, height },
        { left: x + gap - pad, top: y + gap - pad, width, height },
        { left: x - gap - width + pad, top: y + gap - pad, width, height },
    ];
}

function groundFrom([x, y]: Placed, [ux, uy]: [number, number], box: Box, gap: number, pad: number): Ground {
    const width = box.width + 2 * pad;
    const height = box.ascent + box.descent + 2 * pad;
    const reach = gap - pad + Math.abs(ux) * (width / 2) + Math.abs(uy) * (height / 2);
    return { left: x + ux * reach - width / 2, top: y + uy * reach - height / 2, width, height };
}

/* Points along a line on the canvas, a step apart. */

function pointsOn([ax, ay]: [number, number], [bx, by]: [number, number], step: number): [number, number][] {
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    return Array.from({ length: count + 1 }, (_, i) => [ax + ((bx - ax) * i) / count, ay + ((by - ay) * i) / count]);
}

/* The place of a label.

   Of its places, the label takes the one that lies inside the canvas, does not overlap a label already laid,
   and covers the fewest of the given marks, so its ground hides as little as it can; among equals, the first
   place given. */

function placeLabel(scene: Scene, places: Ground[], marks: [number, number][] | Placed[], taken: Ground[]): Ground {
    const inside = (g: Ground) => g.left >= 0 && g.top >= 0 && g.left + g.width <= scene.view.width && g.top + g.height <= scene.view.height;
    const overlaps = (g: Ground) => taken.some((o) => g.left < o.left + o.width && o.left < g.left + g.width && g.top < o.top + o.height && o.top < g.top + g.height);
    const covered = (g: Ground) => marks.filter(([px, py]) => px >= g.left && px <= g.left + g.width && py >= g.top && py <= g.top + g.height).length;
    let best = places[0];
    let least = Infinity;
    for (const place of places) {
        const cost = covered(place) + (overlaps(place) ? 1e4 : 0) + (inside(place) ? 0 : 1e6);
        if (cost < least) {
            least = cost;
            best = place;
        }
    }
    return best;
}
