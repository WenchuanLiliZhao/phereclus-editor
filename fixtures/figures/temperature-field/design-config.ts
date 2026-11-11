/* Design config of the steady temperature field.

   The tokens that are numbers the script uses: grid resolution, relaxation, stopping tolerance, and the
   geometry and values of the two fixed sources. The inks are in design-config.scss. */

/* The inks.

   Each entry names a custom property set on the holder that the script reads for the raster. The reading
   is a letter of the page, and the stylesheet names it. */

export const inks = {
    paper: "--temp-paper",
    warm: "--temp-warm",
    cool: "--temp-cool",
} as const;

/* The numerical solution.

   The count is the number of nodes across the width of the plate, edges included; the rows down the
   height follow from it and the aspect, at the same spacing. A larger count refines the solve and costs
   more sweeps. The relaxation lies in \((1,2)\); a larger value speeds convergence until the iteration
   diverges. The tolerance is the largest change in one sweep below which the sweeps stop.

   The aspect is the width of the plate over its height. It sets the height of the canvas from its width,
   and the rows of the mesh, so a larger aspect gives a flatter plate. */

export const numerical = {
    count: 129,
    relaxation: 1.85,
    tolerance: 5e-6,
    maxIterations: 50000,
    plateAspect: 1.35,
};

/* The sources.

   Each source is a disk. Its centre is given as fractions of the width and of the height of the plate,
   from the top left, and its radius as a fraction of the width, so the disk is a circle on the plate. The
   temperature is fixed on every node inside the disk. A larger radius fixes more nodes and steepens the
   field at its rim.

   The temperatures are in degrees Celsius. The edge is insulated and holds no temperature of its own, so
   the field between the disks is set by these two values alone. */

export const sources = {
    hot: { cx: 0.32, cy: 0.55, radius: 0.085, temperature: 50 },
    cold: { cx: 0.68, cy: 0.48, radius: 0.085, temperature: -30 },
};
