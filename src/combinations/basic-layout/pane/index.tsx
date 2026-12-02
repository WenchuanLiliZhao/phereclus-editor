/* Pane.

   The column beside the reading: its width, its scroll, the rule that drags it, and the foot under the scroll.
   The widths are counts of the body step. The pane opens at the middle one.
   The reading keeps the opening width, so a drag stops short of the greatest when the row cannot give that width as well.
   A key keeps the width the reader left. When no key is given, the pane keeps the width under its own key. A null key keeps none.
   A double press returns the pane to the width it opened at.
   The line's inset is the inset of the medium control. The scroll subtracts that inset from the frame inset.
   A group stacks the matter of the pane. It opens with its caption, or, when a heading is given, with that heading in place of the caption and with tools at the end of the heading. */

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { inkEdges, writeLabelGap } from "../contents/ink";
import styles from "./s.module.scss";

/* The widths.

   Counts of the body step. The pane opens at the middle one. */

export const contentsPane = { least: 12, rest: 16, greatest: 28 } as const;

/* The counts, written where the pane and the aside read one source. */

export const contentsPaneStyle = {
  "--contents-least": contentsPane.least,
  "--contents-rest": contentsPane.rest,
  "--contents-greatest": contentsPane.greatest,
} as CSSProperties;

/* The body step, as the document has it. */

function bodyStep() {
  const step = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--scale-body"));
  return Number.isFinite(step) ? step : 0;
}

/* The width the pane opens at, in pixels. */

function restWidth(pane: HTMLElement) {
  const steps = parseFloat(getComputedStyle(pane).getPropertyValue("--contents-rest"));
  return (Number.isFinite(steps) ? steps : contentsPane.rest) * bodyStep();
}

/* The bounds of one drag.

   The least and the greatest are the pane's own. The greatest draws in when the row
   cannot keep the reading at the opening width beside an aside, and it does not draw
   in past the width the pane already has, so a drag never snaps the pane shut. */

function limitsOf(pane: HTMLElement, start: number) {
  const style = getComputedStyle(pane);
  const least = parseFloat(style.minWidth);
  const stated = parseFloat(style.maxWidth);
  const floor = Number.isFinite(least) ? least : start;
  const cap = Number.isFinite(stated) ? stated : start;
  const row = pane.parentElement?.getBoundingClientRect().width ?? cap;
  const aside = pane.nextElementSibling?.querySelector<HTMLElement>(":scope > aside[data-placed='pane']");
  const room = row - (aside?.getBoundingClientRect().width ?? 0) - restWidth(pane);
  const greatest = Math.min(cap, Math.max(start, room));
  return { least: floor, greatest: Math.max(floor, greatest) };
}

/* A width inside the bounds, on a whole pixel. */

function clampWidth(value: number, limits: { least: number; greatest: number }) {
  const least = Math.round(limits.least);
  const greatest = Math.round(limits.greatest);
  return Math.min(greatest, Math.max(least, Math.round(value)));
}

/* How far a press may wander before it is a drag. */

const slop = 3;

/* How long a still press stays fresh.

   A second still press within this time is the double press. */

const doublePress = 500;

/* The stored width.

   The store may be closed, and then the pane simply opens at its own width. */

function readStoredWidth(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeStoredWidth(key: string, value: number | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(Math.round(value)));
  } catch {
    /* The store is closed. The width still holds for this visit. */
  }
}

/* The drag.

   The rule is the control. A press that moves sets the width. Two still presses return the pane
   to the width it opened at. A key keeps the width for the next visit, and a null key keeps none.
   The arrow keys take one body step, and Home and End take the bounds the row allows.
   A drag marks the frame that holds the pane, so the pointer keeps the resize cursor over that frame. */

function usePaneDrag(pane: HTMLElement | null, storageKey: string | null) {
  const [width, setWidth] = useState<number | null>(() => (storageKey === null ? null : readStoredWidth(storageKey)));
  const stillAt = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [span, setSpan] = useState<{ now: number; least: number; greatest: number } | null>(null);
  const [seen, setSeen] = useState(pane);
  if (pane !== seen) {
    setSeen(pane);
    if (pane === null) setDragging(false);
  }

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
        current && current.now === next.now && current.least === next.least && current.greatest === next.greatest ? current : next,
      );
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(pane);
    if (pane.parentElement) observer.observe(pane.parentElement);
    return () => observer.disconnect();
  }, [pane]);

  useEffect(() => {
    if (storageKey === null) return;
    writeStoredWidth(storageKey, width);
  }, [storageKey, width]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const handle = event.currentTarget;
    const column = handle.parentElement;
    if (!column) return;
    const origin = event.clientX;
    const start = column.getBoundingClientRect().width;
    const limits = limitsOf(column, start);
    const frame = column.closest<HTMLElement>("[data-frame]");
    let moved = false;
    let ended = false;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      /* A press the browser will not capture still follows the pointer while it is over the rule. */
    }
    handle.dataset.dragging = "";
    if (frame) frame.dataset.dragging = "";
    setDragging(true);

    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - origin) < slop) return;
      moved = true;
      setWidth(clampWidth(start + ev.clientX - origin, limits));
    };
    const end = () => {
      if (ended) return;
      ended = true;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      handle.removeEventListener("lostpointercapture", end);
      delete handle.dataset.dragging;
      if (frame) delete frame.dataset.dragging;
      try {
        if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      } catch {
        /* The press has already ended. */
      }
      setDragging(false);
      if (moved) {
        stillAt.current = 0;
        const dropFocus = () => handle.blur();
        handle.addEventListener("focus", dropFocus);
        handle.addEventListener("click", dropFocus, { once: true });
        handle.blur();
        window.setTimeout(() => handle.removeEventListener("focus", dropFocus), 0);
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
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    handle.addEventListener("lostpointercapture", end);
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
    paneStyle: width === null ? undefined : ({ width } as CSSProperties),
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

/* The room under the foot.

   The edge above the foot is the one edge. The room is read from that edge to the ink,
   and the room below the ink is set to the same room. A foot whose ink cannot be read keeps the padding it is given. */

function fitFoot(node: HTMLElement) {
  const box = node.getBoundingClientRect();
  if (box.height < 1) return;
  const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
  const ink = text ? inkEdges(node) : null;
  if (!ink || (ink.top === box.top && ink.bottom === box.bottom)) {
    node.style.removeProperty("padding-bottom");
    return;
  }
  const borderTop = parseFloat(getComputedStyle(node).borderTopWidth);
  const edge = Number.isFinite(borderTop) ? borderTop : 0;
  const above = ink.top - box.top - edge;
  const below = box.bottom - ink.bottom;
  const pad = parseFloat(getComputedStyle(node).paddingBottom);
  if (!Number.isFinite(above) || !Number.isFinite(below) || !Number.isFinite(pad)) {
    node.style.removeProperty("padding-bottom");
    return;
  }
  const next = Math.max(0, Math.round((pad + above - below) * 100) / 100);
  const current = parseFloat(node.style.paddingBottom);
  if (!Number.isFinite(current) || Math.abs(current - next) > 0.05) {
    node.style.paddingBottom = `${next}px`;
  }
}

/* A reading taken again.

   The box is read when it changes size, when its text changes, and when a face loads.
   The reading may touch the text it measures, so the watch is lifted while the reading runs. */

function watchBox(node: HTMLElement, read: () => void) {
  let alive = true;
  const mutate = new MutationObserver(() => run());
  const resize = new ResizeObserver(() => run());
  function run() {
    if (!alive) return;
    mutate.disconnect();
    try {
      read();
    } finally {
      if (alive) mutate.observe(node, { subtree: true, childList: true, characterData: true });
    }
  }
  resize.observe(node);
  run();
  void document.fonts?.ready.then(run);
  return () => {
    alive = false;
    resize.disconnect();
    mutate.disconnect();
  };
}

/* What the pane is given.

   The id is the pane's own, and it is the one the rule controls.
   The label names the pane. The rule may carry a name of its own.
   A named key keeps the width the reader left. A null key keeps none. When the caller does not pass a key, the pane uses its own.
   The foot, when given, stands under the scroll. The overlay, when given, is drawn over the pane and is not part of the scroll. */

export type PaneProps = {
  id: string;
  label: string;
  ruleLabel?: string;
  storageKey?: string | null;
  unscrollable?: boolean;
  foot?: ReactNode;
  overlay?: ReactNode;
  children: ReactNode;
};

/* The pane.

   The scroll holds the matter. The foot, when one is given, stands under the scroll.
   The rule stands at the end and drags the width. The overlay, when one is given, is drawn over the pane. */

export function Pane({
  id,
  label,
  ruleLabel = "Contents width",
  storageKey = "phereclus.contents-width",
  unscrollable = false,
  foot,
  overlay,
  children,
}: PaneProps) {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [footNode, setFootNode] = useState<HTMLDivElement | null>(null);
  const drag = usePaneDrag(node, storageKey);

  useLayoutEffect(() => {
    if (!footNode) return;
    return watchBox(footNode, () => fitFoot(footNode));
  }, [footNode, foot]);

  return (
    <aside
      ref={setNode}
      id={id}
      className={styles.pane}
      style={{ ...contentsPaneStyle, ...drag.paneStyle }}
      aria-label={label}
      data-unscrollable={unscrollable ? "" : undefined}
    >
      <div className={styles.scroll}>{children}</div>
      {foot ? (
        <div ref={setFootNode} className={styles.foot}>
          {foot}
        </div>
      ) : null}
      <div
        className={styles.rule}
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={ruleLabel}
        aria-controls={id}
        {...drag.separator}
      />
      {overlay}
    </aside>
  );
}

/* Whether a computed gap is a length.

   The keyword that means no gap is not a length. */

function gapIsLength(value: string) {
  return value !== "normal" && Number.isFinite(Number.parseFloat(value));
}

/* The list a line belongs to.

   A line may part its own matter with a gap, and a row inside the list may do the same.
   The outer element whose gap is a length is the list the label stands over, and the room under the label is written on it. */

function listOf(line: HTMLElement, group: HTMLElement): HTMLElement | null {
  let found: HTMLElement | null = null;
  let node: HTMLElement | null = line;
  while (node && node !== group) {
    if (gapIsLength(getComputedStyle(node).rowGap)) found = node;
    node = node.parentElement;
  }
  return found;
}

/* The gap under a label.

   The label is set so the distance from its ink to the first line's ink is the distance from one line's ink to the next.
   A heading is that paragraph as well, inside the head when the head wraps it, and it is read the same way.
   The reading is taken again when the group changes size, when its text changes, or when a face loads. */

function useGroupGap(group: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!group) return;
    return watchBox(group, () => {
      const label = group.querySelector<HTMLElement>(`:scope > p, :scope > .${CSS.escape(styles.head)} > p`);
      const line = group.querySelector<HTMLElement>("[data-line]");
      if (!label || !line) return;
      const list = listOf(line, group);
      if (!list) return;
      writeLabelGap(label, list, line);
    });
  }, [group]);
}

/* The heading of a group.

   When it is given, it stands in place of the caption. A press, when one is given, is taken by the word. */

export type PaneGroupHeading = {
  text: string;
  onPress?: (event: MouseEvent<HTMLElement>) => void;
};

/* What a group is given.

   A group opens with its caption, or, when a heading is given, with that heading in place of the caption and with tools at the end of the heading.
   The children are the matter under it. */

export type PaneGroupProps = {
  label?: string;
  heading?: PaneGroupHeading;
  tools?: ReactNode;
  children: ReactNode;
};

/* A group.

   It opens with its caption, or, when a heading is given, with that heading in place of the caption and with tools at the end of the heading.
   A tool marked data-reveal is drawn under the pointer and under keyboard focus, as the menu of a row is.
   The heading is a paragraph, and the group is named from it. The caption is that paragraph when no heading is given. */

export function PaneGroup({ label, heading, tools, children }: PaneGroupProps) {
  const labelId = useId();
  const [node, setNode] = useState<HTMLElement | null>(null);
  useGroupGap(node);
  const named = Boolean(heading || label);
  return (
    <section ref={setNode} className={styles.group} aria-labelledby={named ? labelId : undefined}>
      {heading ? (
        <div className={styles.head}>
          <p className={styles.heading} id={labelId}>
            {heading.onPress ? (
              <button type="button" className={styles.headingPress} onClick={heading.onPress}>
                {heading.text}
              </button>
            ) : (
              <span className={styles.headingText}>{heading.text}</span>
            )}
          </p>
          {tools ? <div className={styles.tools}>{tools}</div> : null}
        </div>
      ) : label ? (
        <p className={styles.label} id={labelId}>
          {label}
        </p>
      ) : null}
      {children}
    </section>
  );
}
