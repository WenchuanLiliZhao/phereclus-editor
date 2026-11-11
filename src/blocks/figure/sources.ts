import { lazy, type ComponentType, type LazyExoticComponent } from "react";

/**
 * Figure code beside a document. In the product this is `<node>/figures/<name>/index.tsx`;
 * here every fixture shares `fixtures/figures/`. The default export is the figure.
 */
type FigureModule = { default: ComponentType };

const modules = import.meta.glob<FigureModule>("../../../fixtures/figures/*/index.tsx");

function figureName(path: string): string {
  return path.split("/").at(-2) ?? "";
}

const loaders = new Map(Object.entries(modules).map(([path, load]) => [figureName(path), load]));
const components = new Map<string, LazyExoticComponent<ComponentType>>();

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
