/* View.

   The thresholds a view is tested against, and the function that names the bands it is in.
   The width is the view's own box on the screen. */

import { createContext, useContext, useLayoutEffect, useState } from "react";

/* The thresholds.

   A view meets a threshold when its width is within that threshold.
   The order runs from the closest view to the loosest. */

export const breakpoints = [
  { name: "tight", at: 560 },
  { name: "narrow", at: 720 },
] as const;

/* A reading of one view. */

export type ViewSize = {
  width: number;
  band: string;
};

/* The band.

   The names of the thresholds the width meets.
   A width beyond every threshold is wide. */

export function viewBand(width: number): string {
  if (!Number.isFinite(width)) return "wide";
  const names = breakpoints.filter((point) => width <= point.at).map((point) => point.name);
  return names.length > 0 ? names.join(" ") : "wide";
}

/* The measure.

   The width is taken from the border box, and it is read again whenever that box changes. */

export function useViewBand(element: HTMLElement | null): ViewSize {
  const [width, setWidth] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!element) return;

    const read = (next: number) => {
      setWidth((current) => (current !== null && Math.abs(current - next) < 0.5 ? current : next));
    };

    read(element.getBoundingClientRect().width);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const box = entry.borderBoxSize?.[0];
      read(box ? box.inlineSize : element.getBoundingClientRect().width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return {
    width: width ?? 0,
    band: width === null ? "wide" : viewBand(width),
  };
}

/* The two views.

   The frame and the reading are measured apart, and each publishes its own band. */

const unread: ViewSize = { width: 0, band: "wide" };

export const FrameView = createContext<ViewSize>(unread);
export const ReadingView = createContext<ViewSize>(unread);

export function useFrameView(): ViewSize {
  return useContext(FrameView);
}

export function useReadingView(): ViewSize {
  return useContext(ReadingView);
}
