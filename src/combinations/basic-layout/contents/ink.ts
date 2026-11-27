/* Ink.

   The top and the bottom of the painted word, read from the face that is drawn.
   A column that asks for one gap measures that gap from these edges. The face is a stack,
   so the ink is not a length written once. */

/* The word as it is painted.

   An uppercase setting draws capitals, and the ink is the ink of those capitals. */

function painted(element: HTMLElement): string {
    const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
    const transform = getComputedStyle(element).textTransform;
    if (transform === "uppercase") return text.toUpperCase();
    if (transform === "lowercase") return text.toLowerCase();
    return text;
}

/* The line that holds the word.

   A control draws its word in an inner line, and a row may draw an icon before that word.
   The icon's box holds no letters, so the first box is not the word.
   The word is the line that holds the letters. A label is that line itself. */

function holdsLetters(element: HTMLElement): boolean {
    return [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim(),
    );
}

function lineOf(element: HTMLElement): HTMLElement {
    if (holdsLetters(element)) return element;
    const inner = element.querySelectorAll<HTMLElement>("span, button, a");
    for (const node of inner) {
        if (holdsLetters(node)) return node;
    }
    return element;
}

/* The line the baseline is read from.

   In a row the probe is one of the children, so it does not sit on the baseline.
   The word is held in a line of its own for the reading and put back after it. */

function heldLine(line: HTMLElement): { node: HTMLElement; restore: () => void } {
    const display = getComputedStyle(line).display;
    const row = display === "flex" || display === "inline-flex" || display === "grid" || display === "inline-grid";
    if (!row) return { node: line, restore: () => {} };
    const text = [...line.childNodes].find((node): node is Text => (
        node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim()
    ));
    if (!text?.parentNode) return { node: line, restore: () => {} };
    const wrap = document.createElement("span");
    text.parentNode.insertBefore(wrap, text);
    wrap.appendChild(text);
    return { node: wrap, restore: () => wrap.replaceWith(text) };
}

/* The baseline of the painted word. */

function baseline(line: HTMLElement): number {
    const { node, restore } = heldLine(line);
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline;pointer-events:none";
    node.appendChild(probe);
    try {
        return probe.getBoundingClientRect().bottom;
    } finally {
        probe.remove();
        restore();
    }
}

/* The paint of a drawing.

   The drawing is read from the columns that are painted. A drawing that has not loaded yet has no ink. */

function imagePaint(image: HTMLImageElement): { box: DOMRect; data: Uint8ClampedArray; width: number; scale: number } | null {
    if (!image.complete || image.naturalWidth === 0) return null;
    const box = image.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return null;
    const scale = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(box.width * scale));
    const height = Math.max(1, Math.round(box.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, width, height);
    try {
        return { box, data: ctx.getImageData(0, 0, width, height).data, width, scale };
    } catch {
        return null;
    }
}

/* The left of a drawing.

   The drawing is painted into its box, and the ink is the first column that is painted.
   A drawing that has not loaded yet has no ink to read. */

function imageInkLeft(image: HTMLImageElement): number | null {
    const paint = imagePaint(image);
    if (!paint) return null;
    const { box, data, width, scale } = paint;
    const height = data.length / 4 / width;
    for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
            if (data[(y * width + x) * 4 + 3] > 127) return box.left + x / scale;
        }
    }
    return null;
}

/* The right of a drawing.

   The ink is the far side of the last column that is painted. */

function imageInkRight(image: HTMLImageElement): number | null {
    const paint = imagePaint(image);
    if (!paint) return null;
    const { box, data, width, scale } = paint;
    const height = data.length / 4 / width;
    for (let x = width - 1; x >= 0; x--) {
        for (let y = 0; y < height; y++) {
            if (data[(y * width + x) * 4 + 3] > 127) return box.left + (x + 1) / scale;
        }
    }
    return null;
}

/* The left of a word.

   The alignment point is the start of the line. The ink may begin to either side of it. */

function textInkLeft(element: HTMLElement): number {
    const line = lineOf(element);
    const text = painted(line);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const box = line.getBoundingClientRect();
    if (!ctx || !text) return box.left;
    ctx.font = getComputedStyle(line).font;
    return box.left - ctx.measureText(text).actualBoundingBoxLeft;
}

/* The left of the ink.

   A drawing is read from its paint. A word is read from the face. */

export function inkLeft(element: HTMLElement): number | null {
    const image = element instanceof HTMLImageElement ? element : element.querySelector("img");
    if (image) return imageInkLeft(image);
    return textInkLeft(element);
}

/* The right of the ink.

   A drawing is read from its paint. A word is read from the last letter the face draws. */

export function inkRight(element: HTMLElement): number | null {
    const image = element instanceof HTMLImageElement ? element : element.querySelector("img");
    if (image) return imageInkRight(image);
    return wordInk(element)?.right ?? null;
}

/* One run of text.

   The first letter and the last are enough: the ink of a word begins at the first and ends at the last. */

function textRun(element: HTMLElement): { line: HTMLElement; node: Text; start: number; end: number } | null {
    const line = lineOf(element);
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            return node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
    });
    const node = walker.nextNode();
    if (!node?.textContent) return null;
    const raw = node.textContent;
    const start = raw.search(/\S/);
    const end = raw.trimEnd().length;
    if (start < 0 || end <= start) return null;
    return { line, node: node as Text, start, end };
}

/* Where a letter is placed.

   A collapsed range sits at the origin of that letter, after the tracking that precedes it. */

function letterOrigin(node: Text, index: number): number {
    const range = document.createRange();
    range.setStart(node, index);
    range.collapse(true);
    return range.getBoundingClientRect().left;
}

/* The ink of a word.

   The left is the ink of the first letter and the right is the ink of the last.
   The bearing is the face's, so it is read from the letters that are drawn. */

export function wordInk(element: HTMLElement): { left: number; right: number } | null {
    const run = textRun(element);
    if (!run) return null;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const raw = run.node.textContent ?? "";
    ctx.font = getComputedStyle(run.line).font;
    const first = ctx.measureText(raw.slice(run.start, run.start + 1));
    const last = ctx.measureText(raw.slice(run.end - 1, run.end));
    return {
        left: letterOrigin(run.node, run.start) - first.actualBoundingBoxLeft,
        right: letterOrigin(run.node, run.end - 1) + last.actualBoundingBoxRight,
    };
}

/* The ink.

   The baseline is taken from the line, and the ink is the painted word about that baseline. */

export function inkEdges(element: HTMLElement): { top: number; bottom: number } {
    const line = lineOf(element);
    const text = painted(line);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const box = element.getBoundingClientRect();
    if (!ctx || !text) return { top: box.top, bottom: box.bottom };
    ctx.font = getComputedStyle(line).font;
    const metrics = ctx.measureText(text);
    const base = baseline(line);
    return {
        top: base - metrics.actualBoundingBoxAscent,
        bottom: base + metrics.actualBoundingBoxDescent,
    };
}

/* The gap between two lines.

   The lines share a box and a face. The box gap is the distance between the boxes.
   The ink gap is that distance plus the room under one ink and the room above the next,
   read from one line, so a descender in another line does not rewrite the gap. */

export function lineInkGap(line: HTMLElement, boxGap: number): number {
    const box = line.getBoundingClientRect();
    const ink = inkEdges(line);
    return (box.bottom - ink.bottom) + boxGap + (ink.top - box.top);
}

/* The margin under a label.

   It is the margin that leaves, from the label's ink to the first line's ink,
   the same distance the lines keep from ink to ink. */

export function labelGap(label: HTMLElement, line: HTMLElement, boxGap: number): number {
    const gap = lineInkGap(line, boxGap);
    const labelBox = label.getBoundingClientRect();
    const labelInk = inkEdges(label);
    const lineBox = line.getBoundingClientRect();
    const lineInk = inkEdges(line);
    return gap - (labelBox.bottom - labelInk.bottom) - (lineInk.top - lineBox.top);
}

/* The room written on a list.

   The lines keep the gap between their boxes. This writes the label's room, and leaves it
   when the reading has not changed. */

export function writeLabelGap(label: HTMLElement, list: HTMLElement, line: HTMLElement) {
    const boxGap = Number.parseFloat(getComputedStyle(list).rowGap);
    if (!Number.isFinite(boxGap)) return;
    const margin = Math.round(labelGap(label, line, boxGap) * 100) / 100;
    const current = Number.parseFloat(list.style.getPropertyValue("--ink-gap"));
    if (!Number.isFinite(current) || Math.abs(current - margin) > 0.05) {
        list.style.setProperty("--ink-gap", `${margin}px`);
    }
}
