/* Labels.

   The TeX of every letter the figure draws. npm run glyphs sets each one as paths in glyphs.ts. The time is
   set once with zeros in place of its digits, and the figure writes the digits of the hovered time into
   those places, since the digits of the formula face share one advance. Each coordinate of the read point
   is set the same way, with its letter, so a value names its coordinate wherever its place puts it. */

export const labels = {
    x: "x",
    y: "y",
    z: "z",
    time: "t = 0.00\\,\\mathrm{s}",
    xValue: "x = 0.00",
    yValue: "y = 0.00",
    zValue: "z = 0.00",
    digits: "0123456789",
};
