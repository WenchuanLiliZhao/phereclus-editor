/* Line.

   Where the ink of a line of the opening stands: its baseline, its cap line, and where a run of its text begins and
   ends. Where the ink stands in its box is the face's, so it is read in the browser. */

/* A baseline.

   A probe on the baseline is put at the start of the element for its first line, or at the end for its last. */

export function baseline(element: HTMLElement, at: "first" | "last"): number {
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline;pointer-events:none";
    if (at === "first") element.insertBefore(probe, element.firstChild);
    else element.appendChild(probe);
    try {
        return probe.getBoundingClientRect().bottom;
    } finally {
        probe.remove();
    }
}

/* The face of an element.

   The face is written from its parts, because a setting such as tabular figures leaves the shorthand empty. */

function face(element: Element): CanvasRenderingContext2D | null {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return null;
    const style = getComputedStyle(element);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    return ctx;
}

/* The height of a capital.

   A capital of the element's face, in the lengths of the element and not of the window. */

export function capHeight(element: HTMLElement): number {
    return face(element)?.measureText("H").actualBoundingBoxAscent ?? 0;
}

/* A word space of the element's face. */

export function wordSpace(element: HTMLElement): number {
    return face(element)?.measureText(" ").width ?? 0;
}

/* The ink of a run of text across the line.

   From the first letter of the element's text to its last, in the window. The run is taken over the text alone, so
   a portrait or another box inside the element does not widen it. The box of the text holds the bearings of its first
   and last letters, so each is measured in its face and taken off, at the zoom the element is drawn at. */

function texts(element: HTMLElement): Text[] {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => (node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    return nodes;
}

export function inkRun(element: HTMLElement, zoom = 1): { left: number; right: number } | null {
    const nodes = texts(element);
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (!first || !last) return null;
    const head = first.textContent?.trimStart() ?? "";
    const tail = last.textContent?.trimEnd() ?? "";
    const range = document.createRange();
    range.setStart(first, (first.textContent?.length ?? 0) - head.length);
    range.setEnd(last, tail.length);
    const box = range.getBoundingClientRect();
    const opening = first.parentElement ? face(first.parentElement)?.measureText(head.charAt(0)) : undefined;
    const closing = last.parentElement ? face(last.parentElement)?.measureText(tail.charAt(tail.length - 1)) : undefined;
    return {
        left: box.left - (opening?.actualBoundingBoxLeft ?? 0) * zoom,
        right: box.right - (closing ? closing.width - closing.actualBoundingBoxRight : 0) * zoom,
    };
}

/* The bearing before the first letter.

   How far the ink of the element's first letter stands inside its box, in the lengths of the element. It is less than
   nothing where the letter reaches out of its box, as a W does. */

export function leadingBearing(element: HTMLElement): number {
    const first = texts(element)[0];
    const head = first?.textContent?.trimStart() ?? "";
    if (!first?.parentElement || !head) return 0;
    return -(face(first.parentElement)?.measureText(head.charAt(0)).actualBoundingBoxLeft ?? 0);
}

/* The ink of one glyph.

   In the lengths of the element: how wide its ink is, how far the middle of its ink stands from the middle of its
   advance, and how far the middle of its ink stands over the baseline. */

export function glyphInk(element: HTMLElement, glyph: string): { width: number; offset: number; middle: number } | null {
    const measured = face(element)?.measureText(glyph);
    if (!measured) return null;
    return {
        width: measured.actualBoundingBoxLeft + measured.actualBoundingBoxRight,
        offset: (measured.actualBoundingBoxRight - measured.actualBoundingBoxLeft - measured.width) / 2,
        middle: (measured.actualBoundingBoxAscent - measured.actualBoundingBoxDescent) / 2,
    };
}

/* The cap line of the first line.

   A capital of the element's face is measured above the first baseline. */

export function capLine(element: HTMLElement): number {
    return baseline(element, "first") - capHeight(element);
}
