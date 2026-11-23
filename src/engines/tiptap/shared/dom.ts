/**
 * Measures several views share.
 * None of them knows a document.
 */

export function isImeKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

export function scrollParent(node: HTMLElement): HTMLElement | null {
  let current = node.parentElement;
  while (current) {
    const overflow = getComputedStyle(current).overflowY;
    if (overflow === "auto" || overflow === "scroll") return current;
    current = current.parentElement;
  }
  return null;
}

export function gapOf(node: HTMLElement): number {
  const raw = getComputedStyle(node).getPropertyValue("--sp-1");
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : 4;
}

export function readingWidth(target: HTMLElement): number | null {
  const reading = target.closest(".ProseMirror");
  if (!(reading instanceof HTMLElement) || !reading.isConnected) return null;
  return reading.clientWidth > 0 ? reading.clientWidth : null;
}
