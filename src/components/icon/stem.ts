/* Stem.

   The stem of a face, read from its lower-case l, as a share of the em. The faces of the guide are stacks
   that each system fills with a face of its own, so the stem is read in the browser and not written down. */

/* A face, as the browser computes it for an element. */

export type Face = {
    fontStyle: string;
    fontWeight: string;
    fontFamily: string;
};

/* The reading.

   The letter is drawn large on a canvas, and one row is read across its stem, below the middle of the letter,
   where only the stem crosses. The coverage of that row, summed, is the width of the stem with its antialiasing
   counted at its share. A reading is kept for each face, and the readings are dropped when a face loads. */

const size = 200;
const readings = new Map<string, number>();

export function stem(face: Face): number {
    const key = `${face.fontStyle} ${face.fontWeight} ${face.fontFamily}`;
    const known = readings.get(key);
    if (known !== undefined) return known;
    const canvas = document.createElement("canvas");
    canvas.width = size * 2;
    canvas.height = size * 2;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return 0;
    const base = size * 1.5;
    ctx.font = `${face.fontStyle} ${face.fontWeight} ${size}px ${face.fontFamily}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText("l", size / 2, base);
    const row = ctx.getImageData(0, Math.round(base - size * 0.3), canvas.width, 1).data;
    let coverage = 0;
    for (let i = 3; i < row.length; i += 4) coverage += row[i];
    const width = coverage / 255 / size;
    readings.set(key, width);
    return width;
}

/* The faces as they load.

   A face that arrives after an icon was drawn changes its stem, so the readings are dropped
   and each listener reads again. */

const listeners = new Set<() => void>();

function reload() {
    readings.clear();
    listeners.forEach((listener) => listener());
}

if (typeof document !== "undefined" && document.fonts) {
    document.fonts.addEventListener("loadingdone", reload);
    void document.fonts.ready.then(reload);
}

export function onFaces(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
