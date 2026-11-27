/* Motion.

   The path of a charged particle in a uniform magnetic field along \(z\), in a medium whose drag is in
   proportion to the velocity. The field turns the velocity about \(z\) at a constant rate, and the drag
   shortens it at a constant rate, so the velocity is \(\mathbf{v}_0 e^{-t/\tau}\) turned by \(\omega t\). Integrated, the
   particle runs on a spiral about a fixed axis whose radius falls by the same factor, and it rises along
   the field by a height that tends to a limit. The path lies in the unit box of the drawing. The numbers
   are chosen for the drawing: the radius, the rise, the turn and the decay put three turns in the box,
   with the last turn small but still open. */

export type Vec3 = [number, number, number];

/* The constants of the motion.

   The time runs in seconds and the lengths in the side of the box. */

export const motion = {
    span: 5,
    turn: (2 * Math.PI) / 1.6,
    decay: 2.5,
    axis: [0.5, 0.5] as const,
    radius: 0.4,
    foot: 0.06,
    rise: 0.9,
};

/* The place at a time. */

export function at(t: number): Vec3 {
    const { turn, decay, axis, radius, foot, rise } = motion;
    const fall = Math.exp(-t / decay);
    return [axis[0] + radius * fall * Math.cos(turn * t), axis[1] + radius * fall * Math.sin(turn * t), foot + rise * (1 - fall)];
}

/* The samples.

   The path is drawn through these points, each with its time. They are close enough that no corner shows
   on the widest frame. */

const count = 720;

export const samples: { t: number; p: Vec3 }[] = Array.from({ length: count + 1 }, (_, i) => {
    const t = (i / count) * motion.span;
    return { t, p: at(t) };
});
