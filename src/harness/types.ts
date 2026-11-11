/**
 * Engine-agnostic contract for the round-trip harness.
 * An adapter never parses markdown itself for scoring; the judge does that.
 */

/** One top-level markdown block, located in the original source. Lines are 1-based and inclusive. */
export interface BlockRange {
  index: number;
  startLine: number;
  endLine: number;
  startOffset: number;
  endOffset: number;
}

export interface EngineAdapter<D = unknown> {
  name: string;
  load(markdown: string): D | Promise<D>;
  serialize(doc: D): string | Promise<string>;
  /**
   * Insert `text` at the start of top-level block `index` (the block's first
   * source offset). `text` must not contain a newline. Must not mutate `doc`.
   */
  insertAtBlock(doc: D, index: number, text: string): D | Promise<D>;
  topLevelCount(doc: D): number;
  /** Serializer without the fidelity layer. Comparison only; not part of the score. */
  nativeSerialize?(doc: D): string | Promise<string>;
  /** Drop editor instances created for this value. */
  release?(doc: D): void;
}

export interface SampleRef {
  /** Fixture file name, or an absolute path for an external corpus file. */
  id: string;
  text: string;
  /** When false, runners must not print `text` or write it into reports. */
  printable: boolean;
}

export interface SampleScore {
  sampleId: string;
  identity: boolean;
  /** False when the adapter's block count differs from the judge. */
  structure: boolean;
  /** Null when structure mismatched and the edit check was skipped. */
  localEdit: boolean | null;
  /** Human-readable reasons. Line numbers only; never include source text. */
  failures: string[];
}

export interface PerfScore {
  lines: number;
  loadAndSerializeMs: number;
}

export interface AdapterReport {
  adapter: string;
  samples: SampleScore[];
  perf: PerfScore;
  /** Samples whose engine-native serializer reproduced the source. Null if the adapter has none. */
  nativeIdentity: number | null;
}
