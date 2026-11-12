/**
 * The width of the page tree.
 * The package does not export the drag of the contents pane, so the shell
 * keeps that pane's rule. The width is a count of the body step, and the
 * rule at the end of the pane is the control.
 */

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

const storedWidthKey = "phereclus.editor.sidebar-width";

const slop = 3;

const doublePress = 500;

function bodyStep(): number {
  const step = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--scale-body"));
  return Number.isFinite(step) ? step : 0;
}

function restWidth(pane: HTMLElement): number {
  const steps = parseFloat(getComputedStyle(pane).getPropertyValue("--contents-rest"));
  return (Number.isFinite(steps) ? steps : 0) * bodyStep();
}

function limitsOf(pane: HTMLElement, start: number): { least: number; greatest: number } {
  const style = getComputedStyle(pane);
  const least = parseFloat(style.minWidth);
  const stated = parseFloat(style.maxWidth);
  const floor = Number.isFinite(least) ? least : start;
  const cap = Number.isFinite(stated) ? stated : start;
  const row = pane.parentElement?.getBoundingClientRect().width ?? cap;
  const room = row - restWidth(pane);
  const greatest = Math.min(cap, Math.max(start, room));
  return { least: floor, greatest: Math.max(floor, greatest) };
}

function clampWidth(value: number, limits: { least: number; greatest: number }): number {
  const least = Math.round(limits.least);
  const greatest = Math.round(limits.greatest);
  return Math.min(greatest, Math.max(least, Math.round(value)));
}

function readStoredWidth(): number | null {
  try {
    const raw = localStorage.getItem(storedWidthKey);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeStoredWidth(value: number | null): void {
  try {
    if (value === null) localStorage.removeItem(storedWidthKey);
    else localStorage.setItem(storedWidthKey, String(Math.round(value)));
  } catch {
    /* The store is closed. The width still holds for this visit. */
  }
}

type Span = { now: number; least: number; greatest: number };

export function useSidebarPane(pane: HTMLElement | null): {
  dragging: boolean;
  paneStyle: CSSProperties | undefined;
  separator: {
    "aria-valuemin": number | undefined;
    "aria-valuemax": number | undefined;
    "aria-valuenow": number | undefined;
    "data-dragging": "" | undefined;
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerLeave: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
    onDoubleClick: () => void;
  };
} {
  const [width, setWidth] = useState<number | null>(readStoredWidth);
  const stillAt = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [span, setSpan] = useState<Span | null>(null);

  useLayoutEffect(() => {
    if (!pane) return;
    const read = () => {
      const now = pane.getBoundingClientRect().width;
      const limits = limitsOf(pane, now);
      const next = {
        now: Math.round(now),
        least: Math.round(limits.least),
        greatest: Math.round(limits.greatest),
      };
      setSpan((current) =>
        current && current.now === next.now && current.least === next.least && current.greatest === next.greatest
          ? current
          : next,
      );
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(pane);
    if (pane.parentElement) observer.observe(pane.parentElement);
    return () => observer.disconnect();
  }, [pane]);

  useEffect(() => {
    writeStoredWidth(width);
  }, [width]);

  useEffect(() => {
    const frame = pane?.closest("[data-shell]");
    if (!(frame instanceof HTMLElement)) return;
    if (dragging) frame.dataset.dragging = "";
    else delete frame.dataset.dragging;
    return () => {
      delete frame.dataset.dragging;
    };
  }, [dragging, pane]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const handle = event.currentTarget;
    const column = handle.parentElement;
    if (!column) return;
    const origin = event.clientX;
    const start = column.getBoundingClientRect().width;
    const limits = limitsOf(column, start);
    let moved = false;
    let ended = false;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      /* A press the browser will not capture still follows the pointer through the window. */
    }
    handle.dataset.dragging = "";
    setDragging(true);

    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - origin) < slop) return;
      moved = true;
      setWidth(clampWidth(start + ev.clientX - origin, limits));
    };
    const end = () => {
      if (ended) return;
      ended = true;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      delete handle.dataset.dragging;
      try {
        if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      } catch {
        /* The press has already ended. */
      }
      setDragging(false);
      if (moved) {
        stillAt.current = 0;
        handle.blur();
        if (handle.matches(":hover")) handle.dataset.released = "";
        else delete handle.dataset.released;
        return;
      }
      const now = performance.now();
      if (now - stillAt.current <= doublePress) {
        stillAt.current = 0;
        setWidth(null);
        return;
      }
      stillAt.current = now;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const column = event.currentTarget.parentElement;
    if (!column) return;
    const start = column.getBoundingClientRect().width;
    const limits = limitsOf(column, start);
    const step = bodyStep();
    let next: number | null = null;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = start - step;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = start + step;
    else if (event.key === "Home") next = limits.least;
    else if (event.key === "End") next = limits.greatest;
    else return;
    event.preventDefault();
    setWidth(clampWidth(next, limits));
  }

  function onDoubleClick() {
    setWidth(null);
  }

  function onPointerLeave(event: ReactPointerEvent<HTMLDivElement>) {
    delete event.currentTarget.dataset.released;
  }

  return {
    dragging,
    paneStyle: width === null ? undefined : { width },
    separator: {
      "aria-valuemin": span?.least,
      "aria-valuemax": span?.greatest,
      "aria-valuenow": span?.now,
      "data-dragging": dragging ? ("" as const) : undefined,
      onPointerDown,
      onPointerLeave,
      onKeyDown,
      onDoubleClick,
    },
  };
}
