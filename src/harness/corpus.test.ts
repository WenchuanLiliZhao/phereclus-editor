import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { adapters } from "./registry.ts";
import { scoreSample } from "./score.ts";
import { timeLoadAndSerialize, writeScoreboard } from "./scoreboard.ts";
import { committedSamples } from "../store/fixtures.ts";
import type { AdapterReport, SampleRef } from "./types.ts";

const REQUIRED_NAIVE_FAILURES = [
  "emphasis-underscore.md",
  "setext-headings.md",
  "list-plus.md",
];

function externalSamples(): SampleRef[] {
  const root = process.env.PM_DEMO_CORPUS;
  if (!root) return [];
  const found: SampleRef[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      const stat = statSync(path);
      if (stat.isDirectory()) walk(path);
      else if (entry.endsWith(".md")) {
        found.push({
          id: path,
          text: readFileSync(path, "utf8"),
          printable: false,
        });
      }
    }
  };
  walk(root);
  return found;
}

describe("committed fixtures", () => {
  const samples = committedSamples();

  test("the handwritten corpus is present", () => {
    expect(samples.length).toBeGreaterThanOrEqual(35);
    for (const id of ["no-final-newline.md", "setext-headings.md", "list-star.md", "mentions.md"]) {
      expect(samples.some((sample) => sample.id === id)).toBe(true);
    }
  });

  test("identity passes every sample and remark-naive fails the known normalizations", async () => {
    const reports: AdapterReport[] = [];
    for (const adapter of adapters) {
      const scored = [];
      let nativeIdentity: number | null = null;
      for (const sample of samples) {
        scored.push(await scoreSample(adapter, sample));
        if (adapter.nativeSerialize) {
          nativeIdentity = nativeIdentity ?? 0;
          const loaded = await adapter.load(sample.text);
          const native = await adapter.nativeSerialize(loaded);
          if (native === sample.text) nativeIdentity += 1;
          adapter.release?.(loaded);
        }
      }
      reports.push({
        adapter: adapter.name,
        samples: scored,
        perf: await timeLoadAndSerialize(adapter.load, adapter.serialize, adapter.release),
        nativeIdentity,
      });
      if (adapter.name === "identity") {
        const failed = scored.filter(
          (sample) => !sample.identity || !sample.structure || sample.localEdit !== true,
        );
        expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
      }
      if (adapter.name === "remark-naive") {
        for (const id of REQUIRED_NAIVE_FAILURES) {
          const sample = scored.find((item) => item.sampleId === id);
          expect(sample?.identity, id).toBe(false);
        }
        const star = scored.find((item) => item.sampleId === "list-star.md");
        expect(star?.identity).toBe(true);
      }
    }
    writeScoreboard(reports);
  });
});

describe("external corpus", () => {
  const samples = externalSamples();

  test.skipIf(samples.length === 0)("scores files outside the repo without printing bodies", async () => {
    for (const adapter of adapters) {
      for (const sample of samples) {
        const score = await scoreSample(adapter, sample);
        if (score.failures.length > 0) {
          console.log(`${adapter.name} ${sample.id}: ${score.failures.join("; ")}`);
        }
        expect(sample.printable).toBe(false);
      }
    }
  });
});
