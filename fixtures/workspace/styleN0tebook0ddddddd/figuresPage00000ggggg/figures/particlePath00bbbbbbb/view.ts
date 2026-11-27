/* View.

   The eye that looks into the box. It stands in the octant of the positive axes and looks toward the centre
   of the box, so the three walls stand behind the path and the box is open to the reader. A drag turns the
   eye inside that octant and never past a wall. The projection is parallel or in perspective, as the design
   config gives it.

   The size of the canvas is taken from the width of its frame alone. The scale and the height are fitted
   once, to hold the box at every view the drag can reach, so turning the view never changes the size of
   the canvas. */

import { projection, view as config } from "./design-config";
import type { Vec3 } from "./motion";

/* The reach of the drag, in radians, from the design config. */

const degree = Math.PI / 180;

export const reach = {
    least: config.reach.least * degree,
    most: config.reach.most * degree,
    lowest: config.reach.lowest * degree,
    highest: config.reach.highest * degree,
    opening: { azimuth: config.opening.azimuth * degree, elevation: config.opening.elevation * degree },
};

export const centre: Vec3 = [0.5, 0.5, 0.5];

/* The distance of the eye.

   Infinite for the parallel projection, and otherwise never nearer than the design config allows. */

const distance = Number.isFinite(projection.distance) ? Math.max(projection.distance, projection.nearest) : Infinity;

/* A turned eye.

   Toward is the unit vector from the box to the eye, so a point with a larger depth stands nearer the
   reader. Right and up span the plane of the canvas. */

type Eye = { toward: Vec3; right: Vec3; up: Vec3 };

function eyeOf(azimuth: number, elevation: number): Eye {
    const ca = Math.cos(azimuth);
    const sa = Math.sin(azimuth);
    const ce = Math.cos(elevation);
    const se = Math.sin(elevation);
    return {
        toward: [ce * ca, ce * sa, se],
        right: [-sa, ca, 0],
        up: [-se * ca, -se * sa, ce],
    };
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/* A point seen by an eye.

   Across and up are in sides of the box at the centre of the box, and depth is the reach toward the eye.
   In perspective, a point is enlarged by the ratio of the eye's distance from the centre to its distance
   from the point, so a point at the depth of the centre keeps the scale of the parallel projection. */

function seen(eye: Eye, p: Vec3): Vec3 {
    const rel: Vec3 = [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]];
    const depth = dot(rel, eye.toward);
    const gain = Number.isFinite(distance) ? distance / (distance - depth) : 1;
    return [dot(rel, eye.right) * gain, dot(rel, eye.up) * gain, depth];
}

/* The view.

   A point is carried to the canvas in CSS pixels, with y running down, and keeps its depth. */

export class View {
    readonly width: number;
    readonly height: number;
    readonly scale: number;
    readonly azimuth: number;
    readonly elevation: number;
    private readonly middle: number;
    private readonly eye: Eye;

    constructor(width: number, height: number, scale: number, middle: number, azimuth: number, elevation: number) {
        this.width = width;
        this.height = height;
        this.scale = scale;
        this.middle = middle;
        this.azimuth = azimuth;
        this.elevation = elevation;
        this.eye = eyeOf(azimuth, elevation);
    }

    /* Departs from the spec. The box turns about its centre, which keeps the place the fit gave it, and the drawing is not centred again by the weight of its ink. The spec centres a figure by the centroid of its ink, and lets a figure drawn in the browser read its ink and move itself. Staying inside the spec would have moved the box at each step of a drag, so it would slide across the canvas while the hand holds it. */
    turned(azimuth: number, elevation: number): View {
        const a = Math.min(reach.most, Math.max(reach.least, azimuth));
        const e = Math.min(reach.highest, Math.max(reach.lowest, elevation));
        return new View(this.width, this.height, this.scale, this.middle, a, e);
    }

    project(p: Vec3): Vec3 {
        const [across, up, depth] = seen(this.eye, p);
        return [this.width / 2 + across * this.scale, this.height / 2 - (up - this.middle) * this.scale, depth];
    }
}

/* The fit.

   Over a lattice of the views the drag can reach, the farthest of the given points from the centre across
   the canvas sets the scale that holds them inside the width less the margin. The highest and the lowest
   of them set the height at that scale, and the canvas stands its middle between the two, so the room
   above the box and below it is the same at the extremes of the drag. The margin is room for the letters
   that stand outside the box. */

export function fit(width: number, margin: number, points: Vec3[], azimuth = reach.opening.azimuth, elevation = reach.opening.elevation): View {
    let across = 0;
    let top = -Infinity;
    let bottom = Infinity;
    const steps = 8;
    for (let i = 0; i <= steps; i += 1) {
        for (let j = 0; j <= steps; j += 1) {
            const eye = eyeOf(reach.least + ((reach.most - reach.least) * i) / steps, reach.lowest + ((reach.highest - reach.lowest) * j) / steps);
            for (const p of points) {
                const [x, y] = seen(eye, p);
                across = Math.max(across, Math.abs(x));
                top = Math.max(top, y);
                bottom = Math.min(bottom, y);
            }
        }
    }
    const scale = Math.max((width / 2 - margin) / Math.max(across, 1e-6), 1);
    const height = Math.ceil((top - bottom) * scale + 2 * margin);
    return new View(width, height, scale, (top + bottom) / 2, azimuth, elevation);
}
