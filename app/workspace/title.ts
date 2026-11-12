/**
 * The visible name of a page, read from its markdown.
 * Take the first line that is not blank. When that trimmed line begins with
 * `#`, remove that run and the spaces or tabs that follow it. An empty result
 * is `Untitled`. A line that does not begin with `#` is returned trimmed.
 */

import { UNTITLED_TITLE } from "../contract.ts";

export function pageTitle(markdown: string): string {
  for (const line of markdown.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (!trimmed.startsWith("#")) {
      return trimmed;
    }
    const text = trimmed.replace(/^#+[ \t]*/, "");
    if (text.length === 0) {
      return UNTITLED_TITLE;
    }
    return text;
  }
  return UNTITLED_TITLE;
}
