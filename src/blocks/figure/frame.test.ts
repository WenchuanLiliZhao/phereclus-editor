/**
 * The height a sandboxed figure reports.
 * A message from another window is ignored. A finite height from the frame is kept.
 * happy-dom does not load an iframe document, so this test stands in for the
 * frame's window. It does not run the canvas.
 */

import { describe, expect, test } from "vitest";
import { applyFigureHeight } from "./frame.ts";

function message(source: MessageEventSource | null, height: unknown): MessageEvent {
  const event = new MessageEvent("message", {
    data: { source: "phereclus-figure", height },
  });
  Object.defineProperty(event, "source", { configurable: true, value: source });
  return event;
}

describe("figure frame", () => {
  test("a height is taken from the frame that sent it", () => {
    const frame = document.createElement("iframe");
    const own = {} as Window;
    const foreign = {} as Window;
    Object.defineProperty(frame, "contentWindow", { configurable: true, value: own });
    expect(applyFigureHeight(frame, message(own, 320))).toBe(true);
    expect(frame.style.height).toBe("320px");
    expect(applyFigureHeight(frame, message(foreign, 10))).toBe(false);
    expect(frame.style.height).toBe("320px");
    expect(applyFigureHeight(frame, message(own, Number.NaN))).toBe(false);
    expect(frame.style.height).toBe("320px");
  });
});
