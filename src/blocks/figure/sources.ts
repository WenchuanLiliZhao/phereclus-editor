/**
 * Figures a host may run.
 * The block asks this module for a name and does not load the code itself.
 * The lab registers the handwritten figures. The product registers none until
 * a figure can be read from the node that holds it.
 */

import { lazy, type ComponentType, type LazyExoticComponent } from "react";

type FigureModule = { default: ComponentType };

export type FigureLoader = () => Promise<FigureModule>;

const loaders = new Map<string, FigureLoader>();
const components = new Map<string, LazyExoticComponent<ComponentType>>();

export function registerFigures(next: ReadonlyMap<string, FigureLoader>): void {
  loaders.clear();
  components.clear();
  for (const [name, load] of next) loaders.set(name, load);
}

export function figureNames(): string[] {
  return [...loaders.keys()].sort();
}

export function figureComponent(name: string): LazyExoticComponent<ComponentType> | undefined {
  const load = loaders.get(name);
  if (!load) return undefined;
  let component = components.get(name);
  if (!component) {
    component = lazy(load);
    components.set(name, component);
  }
  return component;
}
