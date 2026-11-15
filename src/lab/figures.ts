/**
 * The handwritten figures the lab registers.
 * The product does not import this module.
 */

import type { ComponentType } from "react";
import { registerFigures, type FigureLoader } from "../blocks/figure/sources.ts";

type FigureModule = { default: ComponentType };

const modules = import.meta.glob<FigureModule>("../../fixtures/figures/*/index.tsx");

function figureName(path: string): string {
  return path.split("/").at(-2) ?? "";
}

export function registerFixtureFigures(): void {
  const entries = new Map<string, FigureLoader>();
  for (const [path, load] of Object.entries(modules)) entries.set(figureName(path), load);
  registerFigures(entries);
}
