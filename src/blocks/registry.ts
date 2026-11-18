/**
 * Collects each block kind.
 * A kind is a directory under this folder whose index exports `spec`.
 * The statement kind is registered. Its name is a child node, and the number
 * it shows is a value the host supplies.
 */

import type { AnyExtension } from "@tiptap/core";

export interface BlockSpec {
  name: string;
  extension: AnyExtension;
  editorExtension: AnyExtension;
}

interface BlockModule {
  spec: BlockSpec;
}

const modules = import.meta.glob<BlockModule>("./*/index.ts", { eager: true });

export function blockSpecs(): BlockSpec[] {
  return Object.values(modules)
    .map((mod) => mod.spec)
    .sort((a, b) => b.name.length - a.name.length);
}

export function blockExtensions(nodeViews: boolean): AnyExtension[] {
  return blockSpecs().map((spec) => (nodeViews ? spec.editorExtension : spec.extension));
}
