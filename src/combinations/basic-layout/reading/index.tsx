/* Reading.

   The column that holds the page, and the footer that closes it. It scrolls when they are longer than the frame,
   unless the frame is given as one that does not scroll.
   The page fills the column above the footer, so on a short page the footer stands at the foot of the column,
   and on a long one it follows the page.
   The measure and the inset belong to the sheet the page is set in, not to this column.
   A page opens at the top of the column. The frame that holds the window keeps the place for the open address,
   and a reload of that address returns to it. Opening another address returns to the top. */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { ReadingView, useViewBand } from "../../../style/view";
import styles from "./s.module.scss";

/* What the column is given.

   The footer is the site's, and the children are the page.
   A column that holds the window keeps its place across a reload of the same address. */

type ReadingProps = {
  unscrollable?: boolean;
  holdsWindow?: boolean;
  footer?: ReactNode;
  children: ReactNode;
};

/* The place of the column.

   The browser keeps the place of the window, and this column is not the window.
   The place is kept for the address that is open. Only a reload of that address returns to it.
   The store may be closed, and then a reload opens at the top. */

const placeKey = "phereclus.reading-place";

function readPlace(pathname: string): number | null {
  try {
    const raw = sessionStorage.getItem(placeKey);
    if (raw === null) return null;
    const place = JSON.parse(raw) as { pathname?: unknown; top?: unknown };
    if (place.pathname !== pathname || typeof place.top !== "number" || !Number.isFinite(place.top) || place.top <= 0) return null;
    return place.top;
  } catch {
    return null;
  }
}

function writePlace(pathname: string, top: number) {
  try {
    if (top <= 0) sessionStorage.removeItem(placeKey);
    else sessionStorage.setItem(placeKey, JSON.stringify({ pathname, top: Math.round(top) }));
  } catch {
    /* The store is closed. The place still holds until the page is left. */
  }
}

/* A reload of this document, and the place it kept for this address. */

function readReloadPlace(pathname: string): number | null {
  const nav = performance.getEntriesByType("navigation").at(0);
  if (!(nav instanceof PerformanceNavigationTiming) || nav.type !== "reload") return null;
  return readPlace(pathname);
}

/* The column.

   A page opens at the top. A reload of the same address, in the frame that holds the window, returns to the place
   the reader left, once the page is tall enough to hold it. Opening another address returns to the top.
   After the place is taken, or once the reader moves the column, a change in the height of the page does not move it. */

export function Reading({ unscrollable = false, holdsWindow = false, footer, children }: ReadingProps) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const reading = useViewBand(node);
  const { pathname } = useLocation();
  const column = useRef<HTMLDivElement | null>(null);
  const initialPath = useRef(pathname);
  const leftInitial = useRef(false);
  const kept = useRef<number | null>(null);
  const assigning = useRef(false);

  function take(next: HTMLDivElement | null) {
    column.current = next;
    setNode(next);
  }

  function move(top: number) {
    const current = column.current;
    if (!current) return;
    assigning.current = true;
    current.scrollTop = top;
    assigning.current = false;
  }

  useLayoutEffect(() => {
    if (!node || unscrollable) return;
    if (pathname !== initialPath.current) leftInitial.current = true;
    const top = !leftInitial.current && holdsWindow ? readReloadPlace(pathname) : null;
    if (top != null) {
      kept.current = top;
      move(top);
      return;
    }
    kept.current = null;
    move(0);
    if (holdsWindow) writePlace(pathname, 0);
  }, [node, pathname, unscrollable, holdsWindow]);

  useLayoutEffect(() => {
    const current = column.current;
    if (!current || unscrollable) return;
    let settled = false;
    const apply = () => {
      if (settled) return;
      const top = kept.current;
      if (top == null) {
        settled = true;
        observer.disconnect();
        return;
      }
      if (current.scrollHeight - current.clientHeight + 1 < top) return;
      move(top);
      kept.current = null;
      settled = true;
      observer.disconnect();
    };
    const observer = new ResizeObserver(apply);
    Array.from(current.children).forEach((child) => observer.observe(child));
    apply();
    let cancelFonts = false;
    document.fonts?.ready.then(() => {
      if (!cancelFonts) apply();
    });
    return () => {
      cancelFonts = true;
      observer.disconnect();
    };
  }, [node, pathname, unscrollable, holdsWindow]);

  useEffect(() => {
    if (!node || unscrollable || !holdsWindow) return;
    let frame = 0;
    const commit = (top: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => writePlace(pathname, top));
    };
    const onScroll = () => {
      if (assigning.current) return;
      const keptTop = kept.current;
      if (keptTop != null) {
        const clamped = Math.min(keptTop, Math.max(0, node.scrollHeight - node.clientHeight));
        if (Math.abs(node.scrollTop - clamped) < 1) return;
        kept.current = null;
      }
      commit(node.scrollTop);
    };
    const flush = () => {
      cancelAnimationFrame(frame);
      writePlace(pathname, kept.current ?? node.scrollTop);
    };
    node.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", flush);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flush);
    };
  }, [node, pathname, unscrollable, holdsWindow]);

  return (
    <ReadingView.Provider value={reading}>
      <div
        ref={take}
        className={styles.scroll}
        data-unscrollable={unscrollable ? "" : undefined}
        data-view={reading.band}
      >
        <div className={styles.page}>{children}</div>
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </ReadingView.Provider>
  );
}
