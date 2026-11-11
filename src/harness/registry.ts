import type { EngineAdapter } from "./types.ts";
import { identityAdapter } from "./adapters/identity.ts";
import { remarkNaiveAdapter } from "./adapters/remark-naive.ts";
import { tiptapAdapter } from "../engines/tiptap/adapter.ts";

export const adapters: EngineAdapter[] = [identityAdapter, remarkNaiveAdapter, tiptapAdapter];

export function adapterByName(name: string): EngineAdapter | undefined {
  return adapters.find((adapter) => adapter.name === name);
}
