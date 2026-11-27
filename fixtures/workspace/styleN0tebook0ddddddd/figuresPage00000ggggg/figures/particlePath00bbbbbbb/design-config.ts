/* Design config of the particle path.

   The tokens of the figure that are numbers the script uses: the view it opens at and how far a drag may
   turn it, the projection, the weights of the marks, the marks of the path's direction, and the hand. The
   inks are in design-config.scss, and this file only names the properties that hold them. A value may be
   changed here by hand; a comment states what the token governs, its unit, and what a change does, and
   never the value. The mathematics of the motion is not a token of design and stays in motion.ts. */

/* The inks.

   Each entry is the custom property, set in design-config.scss on the holder of the figure, that holds the
   ink of one kind of mark. The script reads the properties this list names and no others, so an ink added
   to the style sheet is added here too, under the name the painting uses. */

export const inks = {
    paper: "--particle-paper",
    letter: "--particle-letter",
    grid: "--particle-grid",
    edge: "--particle-edge",
    axis: "--particle-axis",
    shadow: "--particle-shadow",
    path: "--particle-path",
    guide: "--particle-guide",
    point: "--particle-point",
};

/* The view.

   Angles are in degrees. The azimuth is measured about the vertical axis, from the x axis toward the y
   axis; the elevation is measured up from the floor. The eye looks at the centre of the box.

   The opening is the view the figure is first drawn in, and the view it returns to when the page is opened
   again. A smaller azimuth turns the wall on which x is zero toward the reader and shows the y axis more
   nearly across the canvas; a larger one does the same for the other wall. A higher elevation looks down
   into the floor and shows its shadow more fully; a lower one looks across the box and shows the two
   standing walls more fully.

   The reach bounds what a drag can do. The eye is kept inside the octant of the positive axes, so the three
   walls stay behind the path and the box stays open to the reader; each bound stands short of a wall, since
   a wall seen edge-on draws nothing. The canvas is sized to hold the box at every view inside the reach, so
   a wider reach costs height on the page, and a narrower one gives a larger box.

   The turn of a drag is the angle a drag across the whole width of the figure turns the view, in azimuth
   from a horizontal drag and in elevation from a vertical one.

   The axes run from the corner of the walls past the box by the given length, in sides of the box, so their
   heads and letters stand clear of the walls. The margin, in caption steps, is the room the fit keeps about
   the box for the letters of the axes. */

export const view = {
    opening: { azimuth: 36, elevation: 30 },
    reach: { least: 8, most: 82, lowest: 6, highest: 78 },
    turn: 90,
    axisLength: 1.1,
    margin: 2,
};

/* The projection.

   The distance is how far the eye stands from the centre of the box, in sides of the box. An infinite
   distance gives the parallel projection: the edges of the box stay parallel and a side keeps one length
   along each axis, as a plate of a textbook draws it, and this is what the study states for this figure.
   A finite distance gives a perspective: the near corner grows and the far corner shrinks, the more so the
   nearer the eye. The eye is never let stand closer than the nearest distance, in sides of the box, at
   which the whole box still lies well in front of it. A change from the parallel projection is a change of
   what the section of the study states. */

export const projection = {
    distance: 10,
    nearest: 2,
};

/* The weights.

   In units of the drawing, a tenth of the step the figure is read at, so a stroke keeps its width in pixels
   whatever the width of the frame. The path is the matter and takes the heaviest stroke. A shadow is the path
   seen again on a wall and is lighter than the path. The axes, the edges and the net are the reference.
   The net takes the light stroke of a net, and the edges, which close the walls as a rim closes a sheet,
   a little more. A net of few lines may take a weight a dense net could not, since its tone on the wall is
   its weight times its count of lines. A head is given as its length along the line and its half-width
   across it; the head of the path marks the direction of the matter and is larger than the head of an axis.

   The marks of a reading are told apart by their order. The perpendiculars from the point are dashed, and
   the lines from the feet on the walls to the axes, one order further from the point, are dotted. A dash
   pattern is a list of lengths of paint and gap; a zero is a dot, painted at the width of the stroke. The
   point read is the largest dot, and its feet are smaller.

   The gap parts a label from the mark it names, the pad is the ground laid about a label beyond its box,
   and the reach is how far from the path, on the canvas, the pointer still reads a time. */

export const weight = {
    path: 0.9,
    shadow: 0.7,
    axis: 0.5,
    edge: 0.5,
    grid: 0.4,
    axisHead: { long: 4.4, half: 1.5 },
    pathHead: { long: 5.6, half: 2 },
    perpendicular: 0.5,
    perpendicularDash: [2, 2.4],
    toAxis: 0.6,
    toAxisDash: [0, 1.9],
    point: 1.9,
    foot: 1.15,
    labelGap: 3,
    labelPad: 1.6,
    reach: 9,
};

/* The net of the walls.

   Each wall is ruled by lines of equal coordinate, parallel to its two axes, which divide each side of the
   box into the given count of equal parts. The edges of the box stand at the first and the last division
   and are not ruled again. The tone the net lays on a wall grows with its count and with the weight of its
   lines, so a larger count reads a coordinate more closely and keeps the wall as light only if the weight
   of a line, weight.grid, falls in proportion; at the same weight the net closes into a tone and crowds the
   walls, where the shadows stand. A small count lets the cells be counted. At one division the walls carry
   no net. */

export const grid = {
    divisions: 4,
};

/* The coordinates of a reading.

   Beside each foot of the read point on an axis stands that coordinate with its letter and its value, in
   sides of the box, to the given count of decimals, which must match the zeros of the coordinates in
   labels.ts. A value stands from its foot along a dotted line that meets the foot, turned back, which is
   the direction farthest from the dotted lines there, or across its axis; of these places, it takes the one
   that covers the least of the path and of the lines of the reading and does not overlap a label already
   placed. */

export const coordinate = {
    decimals: 2,
};

/* The direction of the path.

   The direction of the motion is marked by heads on the path, in the ink of the path. A path that ends
   inside the canvas takes one head at its end, so the end of the line is the point of the head; this is the
   mark for a path drawn over a finite span of time. A path that runs out of the canvas has no end to carry a
   head, so its direction is marked along it instead: the given count of heads stands at even lengths of the
   path in space, each centred on the line, so a head keeps its place on the path as the view turns. The
   study states the mark at the end for
   this figure, and a change to the mark along the path is a change of what its section states. */

export const direction: { mark: "end" | "along"; along: number } = {
    mark: "end",
    along: 4,
};

/* The hand.

   A press that moves less than this, in CSS pixels, is a tap and reads a time; beyond it, the press is a
   drag and turns the view. */

export const hand = {
    pressReach: 3,
};
