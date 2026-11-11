import type { DocRecord, DocStore } from "./types.ts";
import type { SampleRef } from "../harness/types.ts";

const rawModules = import.meta.glob("../../fixtures/md/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

function fileName(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? path : path.slice(slash + 1);
}

export function committedSamples(): SampleRef[] {
  return Object.entries(rawModules)
    .map(([path, text]) => ({
      id: fileName(path),
      text: String(text),
      printable: true,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** In-memory overlay. `save` does not write the repository. */
export function createFixturesStore(): DocStore {
  const overlay = new Map<string, string>();
  return {
    async list(): Promise<DocRecord[]> {
      return committedSamples().map((sample) => ({
        id: sample.id,
        text: overlay.get(sample.id) ?? sample.text,
      }));
    },
    async load(id: string): Promise<string> {
      if (overlay.has(id)) return overlay.get(id) ?? "";
      const sample = committedSamples().find((item) => item.id === id);
      if (!sample) throw new Error(`unknown fixture ${id}`);
      return sample.text;
    },
    async save(id: string, text: string): Promise<void> {
      const known = committedSamples().some((item) => item.id === id);
      if (!known) throw new Error(`unknown fixture ${id}`);
      overlay.set(id, text);
    },
  };
}
