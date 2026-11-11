import { describe, expect, test } from "vitest";
import { committedSamples } from "../store/fixtures.ts";
import { topLevelRanges } from "../harness/judge.ts";
import { bindSource, serializeBound, type EqNode } from "./bind.ts";

class Fake implements EqNode {
  constructor(readonly label: string) {}
  eq(other: Fake): boolean {
    return other.label === this.label;
  }
}

function nodesFor(markdown: string): Fake[] {
  return topLevelRanges(markdown).map((_range, index) => new Fake(`block-${index}`));
}

describe("source binding", () => {
  test("every committed fixture round-trips when blocks are unchanged", () => {
    for (const sample of committedSamples()) {
      const nodes = nodesFor(sample.text);
      const binding = bindSource(sample.text, nodes, () => false);
      expect(binding.aligned, sample.id).toBe(true);
      const out = serializeBound(binding, nodes, {
        isPadding: () => false,
        serializeFresh: () => {
          throw new Error(`fresh serializer used for ${sample.id}`);
        },
      });
      expect(out, sample.id).toBe(sample.text);
    }
  });

  test("equal copies in the same order still round-trip", () => {
    const source = "Alpha\n\nBeta\n";
    const original = nodesFor(source);
    const binding = bindSource(source, original, () => false);
    const copies = original.map((node) => new Fake(node.label));
    const out = serializeBound(binding, copies, {
      isPadding: () => false,
      serializeFresh: () => {
        throw new Error("fresh");
      },
    });
    expect(out).toBe(source);
  });

  test("a trailing empty paragraph does not disturb alignment", () => {
    const source = "Alpha\n";
    const nodes = [...nodesFor(source), new Fake("pad")];
    const binding = bindSource(source, nodes, (node) => node.label === "pad");
    expect(binding.aligned).toBe(true);
    const out = serializeBound(binding, nodes, {
      isPadding: (node) => node.label === "pad",
      serializeFresh: () => {
        throw new Error("fresh");
      },
    });
    expect(out).toBe(source);
  });

  test("an inserted middle block keeps the other blocks' bytes", () => {
    const source = "Alpha\n\nBeta\n";
    const nodes = nodesFor(source);
    const binding = bindSource(source, nodes, () => false);
    const inserted = [nodes[0]!, new Fake("gamma"), nodes[1]!];
    const out = serializeBound(binding, inserted, {
      isPadding: () => false,
      serializeFresh: (node) => (node.label === "gamma" ? "Gamma" : "REWRITE"),
    });
    expect(out).toBe("Alpha\n\nGamma\n\nBeta\n");
  });

  test("a rewritten first block does not rewrite the second", () => {
    const source = "Alpha\n\nBeta\n";
    const nodes = nodesFor(source);
    const binding = bindSource(source, nodes, () => false);
    const edited = [new Fake("edited"), nodes[1]!];
    const out = serializeBound(binding, edited, {
      isPadding: () => false,
      serializeFresh: () => "Alpha changed",
    });
    expect(out.startsWith("Alpha changed\n\n")).toBe(true);
    expect(out.endsWith("Beta\n")).toBe(true);
  });
});
