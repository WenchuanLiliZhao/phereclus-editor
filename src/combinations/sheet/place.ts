/* Place.

   Folds the notes of a sheet when the sheet is too narrow for its twelve cells, and keeps the notes clear
   of one another and of matter that runs past the nine cells. A folded note is given to the window,
   and the measures of the grid are given to whoever reads them. */

/* A folded note.

   The index and the text the window shows. */

export type FoldedNote = {
    index: string;
    html: string;
};

/* A placed note.

   How far a note at the side stands from the line of its mark, and whether it is clear of the matter
   that runs past the nine cells. */

export type PlacedNote = {
    n: string;
    shift: number;
    clear: boolean;
};

/* The measures.

   The lengths of the grid as the sheet lays it out, and the places of the notes at the side.
   A length the folded sheet does not have is null, and a folded sheet places no note. */

export type SheetMeasures = {
    body: number;
    step: number;
    target: number;
    nine: number;
    column: number;
    gap: number;
    three: number | null;
    rest: number | null;
    textTop: number | null;
    folded: boolean;
    placed: PlacedNote[];
};

/* The parts of the sheet.

   The root holds the grid. The flow holds the matter, and the notes stand beside the nine cells of it. */

export type SheetParts = {
    root: HTMLElement;
    flow: HTMLElement;
    notes: HTMLElement;
};

/* The host of the sheet.

   The sheet gives it a folded note and the measures. */

export type SheetHost = {
    show: (note: FoldedNote | null) => void;
    measure: (measures: SheetMeasures) => void;
};

/* The handle.

   The sheet is laid out again, a chosen note is dismissed, or the placing is taken down. */

export type SheetHandle = {
    render: () => void;
    dismiss: () => void;
    destroy: () => void;
};

type Item = {
    fn: HTMLElement;
    n: string;
    mark: HTMLElement;
    ideal: number;
    height: number;
    top: number;
    displaced: boolean;
};

/* A span the notes keep clear of.

   The top and the bottom of matter that runs past the nine cells, measured from the top of the notes. */

type Obstacle = {
    top: number;
    bottom: number;
};

const covers = (top: number, height: number, obstacle: Obstacle, gap: number) =>
    top < obstacle.bottom + gap && top + height > obstacle.top - gap;

/* Clearance.

   A note that would cover matter running past the nine cells takes the nearer of two clear places:
   ending above that matter, where the floor and the matter before it leave room, or starting below it.
   A note that stands just before a figure therefore stays beside its line where it can, and is not sent
   past the whole figure. The matter is taken in the order of the flow. */

function clear(top: number, height: number, obstacles: Obstacle[], gap: number, floor: number) {
    let next = top;
    obstacles.forEach((obstacle, i) => {
        if (!covers(next, height, obstacle, gap)) return;
        const below = obstacle.bottom + gap;
        const above = obstacle.top - gap - height;
        const prior = obstacles[i - 1];
        const room = above >= floor && (!prior || above >= prior.bottom + gap);
        next = room && next - above <= below - next ? above : below;
    });
    return next;
}

/* Rising clear.

   A note pushed up by the one below it rises past matter it would cover, so it ends above that matter. */

function rise(top: number, height: number, obstacles: Obstacle[], gap: number) {
    let next = top;
    for (let i = obstacles.length - 1; i >= 0; i -= 1) {
        const obstacle = obstacles[i];
        if (obstacle && covers(next, height, obstacle, gap)) next = obstacle.top - gap - height;
    }
    return next;
}

/* The packing.

   A later note moves down until its box is clear of the one above, and takes a clear place beside
   the matter it would cover. */

function pack(items: Item[], gap: number, obstacles: Obstacle[]) {
    let bottom = -Infinity;
    items.forEach((item) => {
        const floor = Math.max(0, bottom + gap);
        const top = clear(Math.max(item.ideal, floor), item.height, obstacles, gap, floor);
        item.top = top;
        item.displaced = Math.abs(top - item.ideal) > 0.75;
        bottom = top + item.height;
    });
}

/* A chosen note.

   That note returns to the nearest clear place beside its line, which is its line unless that would cover
   matter running past the nine cells. Notes that would then cover it move clear. */

function placeSelected(items: Item[], gap: number, obstacles: Obstacle[], n: string) {
    pack(items, gap, obstacles);
    let index = 0;
    items.forEach((item, i) => {
        if (item.n === n) index = i;
    });
    const selected = items[index];
    if (!selected) return;
    selected.top = clear(selected.ideal, selected.height, obstacles, gap, 0);
    selected.displaced = Math.abs(selected.top - selected.ideal) > 0.75;
    let limit = selected.top;
    for (let above = index - 1; above >= 0; above -= 1) {
        const item = items[above];
        if (!item) break;
        if (item.top + item.height + gap <= limit + 0.5) break;
        item.top = rise(limit - gap - item.height, item.height, obstacles, gap);
        item.displaced = Math.abs(item.top - item.ideal) > 0.75;
        limit = item.top;
    }
    let shift = 0;
    items.forEach((item) => {
        if (item.top < shift) shift = item.top;
    });
    if (shift < 0) {
        items.forEach((item) => {
            item.top -= shift;
            item.displaced = Math.abs(item.top - item.ideal) > 0.75;
        });
    }
    let floor = selected.top + selected.height;
    for (let below = index + 1; below < items.length; below += 1) {
        const item = items[below];
        if (!item) break;
        if (item.top >= floor + gap - 0.5) break;
        item.top = clear(floor + gap, item.height, obstacles, gap, floor + gap);
        item.displaced = Math.abs(item.top - item.ideal) > 0.75;
        floor = item.top + item.height;
    }
}

/* The mark of this flow.

   A mark inside a sheet set within the flow belongs to that sheet, and this one does not take it. */

function markInFlow(flow: HTMLElement, n: string): HTMLElement | null {
    return (
        [...flow.querySelectorAll<HTMLElement>(".fn-mark")].find(
            (button) => button.getAttribute("data-n") === n && button.closest("[data-flow]") === flow,
        ) ?? null
    );
}

/* The sheet.

   The fold and the notes are placed again when the sheet changes width, and the notes when the reading changes height. */

export function mountSheet(parts: SheetParts, host: SheetHost): SheetHandle {
    const { root, flow, notes } = parts;
    let alive = true;
    let selected: string | null = null;
    let frame = 0;
    let lastGap = 0;

    const isFolded = () => root.hasAttribute("data-folded");

    /* The chosen note.

       The mark and the note of the chosen index are pressed, and the others are released. */

    function press(items: Item[]) {
        items.forEach((item) => {
            const on = item.n === selected;
            item.fn.classList.toggle("is-selected", on);
            item.mark.classList.toggle("is-selected", on);
            item.mark.setAttribute("aria-pressed", on ? "true" : "false");
            item.fn.querySelector(".fn__index")?.setAttribute("aria-pressed", on ? "true" : "false");
        });
    }

    /* The window.

       A folded note is given to the host once. It is withdrawn when the sheet unfolds, or when none is chosen. */

    let openIndex: string | null = null;

    function publish() {
        if (!isFolded() || !selected) {
            if (openIndex === null) return;
            openIndex = null;
            host.show(null);
            return;
        }
        if (openIndex === selected) return;
        openIndex = selected;
        const text = notes.querySelector<HTMLElement>(`.fn[data-n="${selected}"] .fn__text`);
        host.show({ index: selected, html: text?.innerHTML ?? "" });
    }

    /* The matter the notes keep clear of.

       A block that bleeds into the twelve cells, in the flow or in a section or a part, including one
       that markup holds. */

    function obstacles(notesTop: number): Obstacle[] {
        const bleeding = [
            ':scope > [data-span="bleed"]',
            ':scope > [data-markup] > [data-span="bleed"]',
            ':scope > [data-section] > [data-span="bleed"]',
            ':scope > [data-para] > [data-span="bleed"]',
            ':scope > [data-section] > [data-para] > [data-span="bleed"]',
            ':scope > [data-markup] > [data-section] > [data-span="bleed"]',
            ':scope > [data-markup] > [data-para] > [data-span="bleed"]',
            ':scope > [data-markup] > [data-section] > [data-para] > [data-span="bleed"]',
        ].join(", ");
        return Array.from(flow.querySelectorAll<HTMLElement>(bleeding)).map((element) => {
            const box = element.getBoundingClientRect();
            return { top: box.top - notesTop, bottom: box.bottom - notesTop };
        });
    }

    /* The report.

       The measures of the grid are kept from the last layout, and the places of the notes are added
       each time the notes are placed, so a chosen note is reported as well. */

    let grid: Omit<SheetMeasures, "placed"> | null = null;

    function report(items: Item[], clearOf: Obstacle[]) {
        if (!grid) return;
        const placed = isFolded()
            ? []
            : items.map((item) => ({
                n: item.n,
                shift: item.top - item.ideal,
                clear: clearOf.every((obstacle) => !covers(item.top, item.height, obstacle, 0)),
            }));
        host.measure({ ...grid, placed });
    }

    function place(gap: number) {
        const notesBox = notes.getBoundingClientRect();
        const side = !isFolded();
        const items = Array.from(notes.querySelectorAll<HTMLElement>(".fn")).flatMap((fn) => {
            const n = fn.getAttribute("data-n");
            const mark = n ? markInFlow(flow, n) : null;
            const anchor = mark?.previousElementSibling;
            if (!n || !mark || !anchor) return [];
            return [{
                fn,
                n,
                mark,
                ideal: anchor.getBoundingClientRect().top - notesBox.top,
                height: fn.offsetHeight,
                top: 0,
                displaced: false,
            }];
        });
        items.sort((a, b) => a.ideal - b.ideal);
        press(items);
        const clearOf = side ? obstacles(notesBox.top) : [];
        if (side) {
            if (selected) placeSelected(items, gap, clearOf, selected);
            else pack(items, gap, clearOf);
            let end = 0;
            items.forEach((item) => {
                item.fn.style.top = `${item.top}px`;
                end = Math.max(end, item.top + item.height);
            });
            notes.style.minHeight = `${Math.max(flow.offsetHeight, Math.ceil(end))}px`;
        } else {
            notes.style.minHeight = "";
            items.forEach((item) => {
                item.fn.style.top = "";
            });
        }
        report(items, clearOf);
        publish();
        if (!root.hasAttribute("data-placed")) {
            frame = requestAnimationFrame(() => {
                if (alive) root.setAttribute("data-placed", "");
            });
        }
    }

    /* The width the grid is laid in.

       The content box of the root, inside its inset. */

    function available() {
        const style = getComputedStyle(root);
        return root.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }

    /* The fold.

       The notes fold away when the sheet is narrower than its twelve cells. */

    function fold(full: number) {
        root.toggleAttribute("data-folded", available() < full - 0.5);
    }

    /* The measures.

       The step, the gap, and the widths are read from the root. The scale writes the measure, the column, and
       the twelve cells, and a sheet may derive them from a step other than the body. A custom property keeps
       its calc, so each width is read as the used length of the variable. */

    function used(name: string) {
        const probe = document.createElement("div");
        probe.style.cssText = "position:absolute;visibility:hidden;height:0;pointer-events:none";
        probe.style.width = `var(${name})`;
        root.appendChild(probe);
        const value = probe.getBoundingClientRect().width;
        probe.remove();
        return value;
    }

    function render() {
        if (!alive) return;
        const style = getComputedStyle(root);
        const body = parseFloat(style.getPropertyValue("--scale-body"));
        const step = parseFloat(style.getPropertyValue("--article-step")) || body;
        const gap = parseFloat(style.getPropertyValue("--article-gap")) || step;
        const target = used("--article-width");
        const column = used("--article-col");
        lastGap = gap;
        fold(used("--article-grid"));
        const folded = isFolded();
        const sample = flow.querySelector<HTMLElement>([
            ":scope > p",
            ":scope > [data-markup] p",
            ":scope > [data-section] > p",
            ":scope > [data-para] > p",
            ":scope > [data-section] > [data-para] > p",
            ":scope > [data-markup] > [data-section] > p",
            ":scope > [data-markup] > [data-para] > p",
            ":scope > [data-markup] > [data-section] > [data-para] > p",
        ].join(", "));
        const reading = sample?.closest<HTMLElement>([
            "[data-flow] > *",
            "[data-markup] > *",
            "[data-section] > *",
            "[data-para] > *",
            "[data-section] > [data-para] > *",
            "[data-markup] > [data-section] > *",
            "[data-markup] > [data-para] > *",
            "[data-markup] > [data-section] > [data-para] > *",
        ].join(", ")) ?? sample;
        const computed = sample ? getComputedStyle(sample) : null;
        const notesBox = notes.getBoundingClientRect();
        const readingBox = reading?.getBoundingClientRect();
        grid = {
            body,
            step,
            target,
            nine: readingBox?.width ?? 0,
            column,
            gap,
            three: folded ? null : notesBox.width,
            rest: folded || !readingBox ? null : notesBox.left - readingBox.right,
            textTop: computed ? (parseFloat(computed.lineHeight) - parseFloat(computed.fontSize)) / 2 : null,
            folded,
        };
        place(gap);
    }

    function onRootClick(event: Event) {
        const target = event.target instanceof Element ? event.target : null;
        const hit = target?.closest<HTMLElement>("[data-n]");
        if (hit && flow.contains(hit) && hit.closest("[data-flow]") !== flow) return;
        if (!hit || (!flow.contains(hit) && !notes.contains(hit))) {
            if (!selected) return;
            selected = null;
            place(lastGap);
            return;
        }
        const n = hit.getAttribute("data-n");
        selected = selected === n ? null : n;
        place(lastGap);
    }

    /* Again.

       The measures are taken when the sheet changes width, and when the reading changes height, since matter
       that settles its height after the sheet is mounted, such as a figure fitted to its frame, moves the marks below it. */

    let pending = 0;
    let width = root.getBoundingClientRect().width;
    let height = flow.getBoundingClientRect().height;

    function schedule() {
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(() => {
            pending = 0;
            render();
        });
    }

    const boxObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const box = entry.borderBoxSize?.[0];
        const next = box ? box.inlineSize : entry.contentRect.width;
        if (Math.abs(next - width) < 0.5) return;
        width = next;
        schedule();
    });
    boxObserver.observe(root);

    const flowObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const box = entry.borderBoxSize?.[0];
        const next = box ? box.blockSize : entry.contentRect.height;
        if (Math.abs(next - height) < 0.5) return;
        height = next;
        schedule();
    });
    flowObserver.observe(flow);

    root.addEventListener("click", onRootClick);
    window.addEventListener("resize", render);
    render();
    void document.fonts?.ready.then(render);

    return {
        render: schedule,
        dismiss() {
            if (!selected) return;
            selected = null;
            place(lastGap);
        },
        destroy() {
            alive = false;
            cancelAnimationFrame(frame);
            cancelAnimationFrame(pending);
            boxObserver.disconnect();
            flowObserver.disconnect();
            root.removeEventListener("click", onRootClick);
            window.removeEventListener("resize", render);
            root.removeAttribute("data-folded");
            root.removeAttribute("data-placed");
        },
    };
}
