/**
 * The styles a notebook may name.
 * An id this editor knows yields that style. Adding a style registers it here.
 */

import type { BookStyle, Style } from "../settings.ts";
import { mathematics } from "./mathematics.ts";

const byId: Record<BookStyle, Style> = {
  mathematics,
};

/** The style named by `id`. */
export function styleOf(id: BookStyle): Style {
  return byId[id];
}
