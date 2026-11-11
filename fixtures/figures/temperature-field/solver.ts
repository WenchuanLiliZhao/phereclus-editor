/* Solver.

   Laplace's equation on a rectangle whose outer boundary is insulated, with two circular regions inside
   held at fixed temperatures. The mesh has one spacing in both directions, so the five-point stencil is
   the Laplacian of the rectangle itself and a disk of the plate is a circle in the picture. Every node
   outside the disks is relaxed by successive over-relaxation. On the outer edge the normal derivative
   vanishes: a node beyond the edge takes the value of its mirror inside, so an edge node and a corner
   node use the same stencil as the interior. */

import { numerical, sources } from "./design-config";

/* The solved field.

   The values are stored row by row, from the top of the plate. The columns run across the width and the
   rows down the height. */

export type Solution = {
    values: Float32Array;
    columns: number;
    rows: number;
    /* The largest absolute temperature on the plate, which scales the palette. */
    absMax: number;
};

/* The mesh.

   The width of the plate is the unit of length. The height is the width divided by the aspect, rounded
   to a whole number of spacings. */

function mesh(): { columns: number; rows: number; spacing: number } {
    const columns = numerical.count;
    const spacing = 1 / (columns - 1);
    const rows = Math.round((columns - 1) / numerical.plateAspect) + 1;
    return { columns, rows, spacing };
}

/* The fixed nodes.

   A source is placed by fractions of the width and the height, and its radius is a fraction of the width,
   so the disk is a circle on the plate. Where the two disks would share a node, the hot one holds it. */

function fixedNodes(columns: number, rows: number, spacing: number): Float32Array {
    const height = (rows - 1) * spacing;
    const fixed = new Float32Array(columns * rows).fill(Number.NaN);
    for (const source of [sources.cold, sources.hot]) {
        const cx = source.cx;
        const cy = source.cy * height;
        const r2 = source.radius * source.radius;
        for (let j = 0; j < rows; j++) {
            const dy = j * spacing - cy;
            for (let i = 0; i < columns; i++) {
                const dx = i * spacing - cx;
                if (dx * dx + dy * dy <= r2) fixed[j * columns + i] = source.temperature;
            }
        }
    }
    return fixed;
}

/* The relaxation. */

export function solveSteadyTemperature(): Solution {
    const { columns, rows, spacing } = mesh();
    const { relaxation: omega, tolerance, maxIterations } = numerical;
    const fixed = fixedNodes(columns, rows, spacing);
    const t = new Float32Array(columns * rows);
    for (let k = 0; k < t.length; k++) t[k] = Number.isNaN(fixed[k]) ? 0 : fixed[k];

    for (let iter = 0; iter < maxIterations; iter++) {
        let deltaMax = 0;
        for (let j = 0; j < rows; j++) {
            const up = j > 0 ? j - 1 : 1;
            const down = j < rows - 1 ? j + 1 : rows - 2;
            for (let i = 0; i < columns; i++) {
                const k = j * columns + i;
                if (!Number.isNaN(fixed[k])) continue;
                const left = i > 0 ? i - 1 : 1;
                const right = i < columns - 1 ? i + 1 : columns - 2;
                const sum = t[j * columns + left] + t[j * columns + right] + t[up * columns + i] + t[down * columns + i];
                const next = (1 - omega) * t[k] + (omega * sum) / 4;
                const d = Math.abs(next - t[k]);
                if (d > deltaMax) deltaMax = d;
                t[k] = next;
            }
        }
        if (deltaMax < tolerance) break;
    }

    let absMax = 0;
    for (let k = 0; k < t.length; k++) absMax = Math.max(absMax, Math.abs(t[k]));
    return { values: t, columns, rows, absMax: absMax < 1e-9 ? 1 : absMax };
}

/* A reading.

   The temperature at a place given by fractions of the width and the height, from the top left,
   interpolated between the four nodes about it. A place off the plate reads nothing. */

export function sampleTemperature(solution: Solution, u: number, v: number): number {
    if (u < 0 || u > 1 || v < 0 || v > 1) return Number.NaN;
    const { values, columns, rows } = solution;
    const fu = u * (columns - 1);
    const fv = v * (rows - 1);
    const i0 = Math.min(Math.floor(fu), columns - 2);
    const j0 = Math.min(Math.floor(fv), rows - 2);
    const tx = fu - i0;
    const ty = fv - j0;
    const k = j0 * columns + i0;
    const top = values[k] * (1 - tx) + values[k + 1] * tx;
    const bottom = values[k + columns] * (1 - tx) + values[k + columns + 1] * tx;
    return top * (1 - ty) + bottom * ty;
}
