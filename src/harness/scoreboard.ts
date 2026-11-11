import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AdapterReport, PerfScore, SampleScore } from "./types.ts";

export function reportsDir(): string {
  return join(process.cwd(), "reports");
}

export function summarize(
  adapter: string,
  samples: SampleScore[],
  perf: PerfScore,
  nativeIdentity: number | null,
): AdapterReport {
  return { adapter, samples, perf, nativeIdentity };
}

export function writeScoreboard(reports: AdapterReport[]): void {
  const dir = reportsDir();
  mkdirSync(dir, { recursive: true });
  const jsonPath = join(dir, "scoreboard.json");
  const mdPath = join(dir, "scoreboard.md");
  writeFileSync(jsonPath, JSON.stringify(reports, null, 2));
  writeFileSync(mdPath, renderMarkdown(reports));
}

function count(samples: SampleScore[], pick: (sample: SampleScore) => boolean): number {
  return samples.filter(pick).length;
}

function renderMarkdown(reports: AdapterReport[]): string {
  const lines = [
    "# Scoreboard",
    "",
    "| Adapter | Identity | Structure | Local edit | Skipped edits | Native identity | Perf ms |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const report of reports) {
    const total = report.samples.length;
    const skipped = report.samples.filter((sample) => sample.localEdit == null).length;
    const native =
      report.nativeIdentity == null ? "n/a" : `${report.nativeIdentity}/${total}`;
    lines.push(
      `| ${report.adapter} | ${count(report.samples, (s) => s.identity)}/${total} | ${count(report.samples, (s) => s.structure)}/${total} | ${count(report.samples, (s) => s.localEdit === true)}/${total} | ${skipped} | ${native} | ${report.perf.loadAndSerializeMs.toFixed(1)} |`,
    );
  }
  lines.push("", "## Failures", "");
  for (const report of reports) {
    const failed = report.samples.filter((sample) => sample.failures.length > 0);
    lines.push(`### ${report.adapter}`, "");
    if (failed.length === 0) {
      lines.push("None.", "");
      continue;
    }
    for (const sample of failed) {
      lines.push(`- ${sample.sampleId}: ${sample.failures.join("; ")}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function perfDocument(): string {
  const line = "The drawer holds a spare key and a short note about the lock.";
  return Array.from({ length: 5000 }, (_, index) => (index % 2 === 0 ? line : "")).join("\n");
}

export async function timeLoadAndSerialize<D>(
  load: (markdown: string) => D | Promise<D>,
  serialize: (doc: D) => string | Promise<string>,
  release?: (doc: D) => void,
): Promise<PerfScore> {
  const text = perfDocument();
  const start = performance.now();
  const loaded = await load(text);
  await serialize(loaded);
  release?.(loaded);
  return {
    lines: 5000,
    loadAndSerializeMs: performance.now() - start,
  };
}
