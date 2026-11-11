import type { AnyExtension } from "@tiptap/core";

export interface BlockSpec {
  name: string;
  source: "leafDirective" | "containerDirective" | "fence";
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
