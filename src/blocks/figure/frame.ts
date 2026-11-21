/**
 * The sandboxed frame of a program figure.
 * The parent writes the document. The frame reports its height. A message from
 * any other window is ignored.
 */

export const FIGURE_MESSAGE = "phereclus-figure";

function escapeStyle(css: string): string {
  return css.replace(/<\/style/gi, "<\\/style");
}

function escapeScript(script: string): string {
  return script.replace(/<\/script/gi, "<\\/script");
}

/** The document of the frame. The script and the styles are inlined. */
export function figureSrcdoc(sheet: string, css: string, script: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>${escapeStyle(sheet)}</style>
<style>${escapeStyle(css)}</style>
<style>html,body{margin:0}#plate{width:100%}</style>
</head>
<body>
<div id="plate"></div>
<script>${escapeScript(script)}</script>
</body>
</html>`;
}

/** Applies a height reported by this frame. A message from elsewhere is ignored. */
export function applyFigureHeight(frame: HTMLIFrameElement, event: MessageEvent): boolean {
  if (event.source !== frame.contentWindow) return false;
  const data: unknown = event.data;
  if (typeof data !== "object" || data === null) return false;
  if (!("source" in data) || data.source !== FIGURE_MESSAGE) return false;
  if (!("height" in data) || typeof data.height !== "number") return false;
  if (!Number.isFinite(data.height) || data.height <= 0) return false;
  frame.style.height = `${data.height}px`;
  return true;
}
