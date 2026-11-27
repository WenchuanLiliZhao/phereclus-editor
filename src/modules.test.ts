/**
 * The import directions in modules.md.
 * A relative import is resolved from the file that writes it.
 * An import of a library is left out.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function posix(path: string): string {
  return path.split("\\").join("/");
}

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === ".git") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, acc);
    else acc.push(path);
  }
  return acc;
}

function sourceFiles(): string[] {
  return [...walk(join(root, "src")), ...walk(join(root, "app"))].filter((path) =>
    /\.(ts|tsx)$/.test(path),
  );
}

function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function specifiers(path: string): string[] {
  const text = code(readFileSync(path, "utf8"));
  const found = new Set<string>();
  for (const pattern of [/from\s+["']([^"']+)["']/g, /import\s+["']([^"']+)["']/g, /import\(\s*["']([^"']+)["']\s*\)/g]) {
    for (const match of text.matchAll(pattern)) {
      if (match[1].startsWith(".")) found.add(match[1]);
    }
  }
  return [...found];
}

function targetOf(file: string, spec: string): string {
  const abs = normalize(join(dirname(file), spec));
  return posix(relative(root, abs)).replace(/\.(tsx|ts)$/, "");
}

function starts(target: string, prefix: string): boolean {
  return target === prefix || target.startsWith(`${prefix}/`);
}

function under(target: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => starts(target, prefix));
}

function forbidden(rel: string, target: string): string | null {
  if (starts(target, "src/data")) return "a sample module";
  if (rel.startsWith("src/") && starts(target, "app")) return "app";
  if (
    rel.startsWith("src/") &&
    !rel.startsWith("src/lab/") &&
    rel !== "src/main.tsx" &&
    rel !== "src/App.tsx" &&
    (starts(target, "src/lab") || starts(target, "fixtures"))
  ) {
    return "the harness or a fixture";
  }
  if (starts(rel, "src/style") && !starts(target, "src/style")) {
    return "another editor module";
  }
  if (starts(rel, "src/components") && !under(target, ["src/components", "src/style", "src/combinations"])) {
    return "outside the design components, the values, and the combinations";
  }
  if (starts(rel, "src/combinations") && !under(target, ["src/combinations", "src/style", "src/components"])) {
    return "outside the combinations, the values, and the design components";
  }
  if (
    rel.startsWith("src/blocks/") &&
    !rel.endsWith(".test.ts") &&
    under(target, ["src/engines", "src/lab", "fixtures", "app"])
  ) {
    return "the engine, the harness, a fixture, or app";
  }
  if (
    rel.startsWith("src/engines/") &&
    (under(target, ["src/lab", "fixtures", "app"]) || starts(target, "src/document/check"))
  ) {
    return "the harness, a fixture, app, or the schema check";
  }
  if (rel.startsWith("src/document/") && under(target, ["app", "src/lab", "fixtures"])) {
    return "app, the harness, or a fixture";
  }
  if (rel.startsWith("src/grammar/") && (starts(target, "app") || (starts(target, "src") && !starts(target, "src/grammar")))) {
    return "a module other than the grammar";
  }
  if (
    rel.startsWith("src/numbering/") &&
    under(target, ["app", "src/engines", "src/document", "src/components", "src/style", "src/combinations", "src/blocks", "src/lab", "fixtures", "src/grammar", "src/notation"])
  ) {
    return "app, the engine, the document, a design component, the values, a combination, a block, the harness, a fixture, the grammar, or the notation";
  }
  if (
    rel.startsWith("src/notation/") &&
    under(target, ["app", "src/engines", "src/document", "src/components", "src/style", "src/combinations", "src/blocks", "src/lab", "fixtures", "src/grammar"])
  ) {
    return "app, the engine, the document, a design component, the values, a combination, a block, the harness, a fixture, or the grammar";
  }
  if (rel === "app/contract.ts" && target !== "src/document/node" && !starts(target, "src/numbering") && !starts(target, "src/notation")) {
    return "anything other than the document shape, the numbering, or the notation";
  }
  if (
    rel.startsWith("app/renderer/") &&
    !under(target, [
      "app/contract",
      "app/renderer",
      "src/components",
      "src/style",
      "src/combinations",
      "src/document",
      "src/engines",
      "src/numbering",
      "src/notation",
      "src/grammar",
    ])
  ) {
    return "outside the window, the contract, the design components, the values, the combinations, the document, the engine, the numbering, the notation, and the grammar";
  }
  if (
    rel.startsWith("app/workspace/") &&
    under(target, [
      "app/renderer",
      "app/electron",
      "src/components",
      "src/style",
      "src/combinations",
      "src/engines",
      "src/blocks",
      "src/lab",
      "src/document/check",
      "fixtures",
    ])
  ) {
    return "the window, the shell, a design component, the values, a combination, the engine, a block, the harness, or the schema check";
  }
  if (
    rel.startsWith("app/electron/") &&
    under(target, ["app/renderer", "src/components", "src/style", "src/combinations", "src/engines", "src/blocks", "src/lab", "src/document/check", "fixtures"])
  ) {
    return "the window, a design component, the values, a combination, the engine, a block, the harness, or the schema check";
  }
  return null;
}

describe("modules", () => {
  test("keeps each kind of file in its directory", () => {
    const srcEntries = readdirSync(join(root, "src"));
    expect(srcEntries.filter((name) => statSync(join(root, "src", name)).isFile()).sort()).toEqual([
      "App.tsx",
      "index.scss",
      "main.tsx",
      "modules.test.ts",
    ]);
    expect(srcEntries.filter((name) => statSync(join(root, "src", name)).isDirectory()).sort()).toEqual([
      "blocks",
      "combinations",
      "components",
      "document",
      "engines",
      "grammar",
      "lab",
      "notation",
      "numbering",
      "style",
    ]);

    const componentRoot = join(root, "src/components");
    for (const name of readdirSync(componentRoot)) {
      const path = join(componentRoot, name);
      if (statSync(path).isDirectory()) {
        const entries = readdirSync(path);
        expect(entries, name).toContain("index.tsx");
        for (const entry of entries) {
          const child = join(path, entry);
          if (statSync(child).isDirectory()) continue;
          expect(entry, name).toMatch(/\.(tsx|ts|scss)$/);
        }
      } else {
        expect(["AGENTS.md", "CHANGES.md"]).toContain(name);
      }
    }

    expect(existsSync(join(root, "src/grammar/mentions.ts"))).toBe(true);
    expect(existsSync(join(root, "src/document/node.ts"))).toBe(true);
    expect(existsSync(join(root, "src/lab/fake-pm.ts"))).toBe(true);
    expect(existsSync(join(root, "app/renderer/tree.ts"))).toBe(true);
    expect(existsSync(join(root, "app/renderer/sidebar-pane.ts"))).toBe(false);
    expect(existsSync(join(root, "src/util"))).toBe(false);
    expect(existsSync(join(root, "src/mentions.ts"))).toBe(false);
    expect(existsSync(join(root, "src/data/fake-pm.ts"))).toBe(false);
    expect(existsSync(join(root, "app/workspace/tree.ts"))).toBe(false);
  });

  test("imports point toward a module that does not know the importer", () => {
    const violations: string[] = [];
    for (const file of sourceFiles()) {
      const rel = posix(relative(root, file));
      for (const spec of specifiers(file)) {
        const target = targetOf(file, spec);
        const reason = forbidden(rel, target);
        if (reason) violations.push(`${rel} imports ${spec} (${reason})`);
      }
      if (fixtureGlob(file) && !rel.startsWith("src/lab/")) {
        violations.push(`${rel} loads a fixture`);
      }
    }
    expect(violations).toEqual([]);
  });

  test("keeps the tiptap directories one way", () => {
    const dir = join(root, "src/engines/tiptap");
    const files = readdirSync(dir).filter((name) => statSync(join(dir, name)).isFile());
    expect(files).toEqual(["index.ts"]);

    const outside: string[] = [];
    const shared: string[] = [];
    const edges = new Map<string, Set<string>>();
    for (const file of sourceFiles()) {
      const rel = posix(relative(root, file));
      // testing.ts is the harness the formula tests share, so it counts with the tests.
      const testFile = rel.endsWith(".test.ts") || rel.endsWith(".test.tsx") || rel.endsWith("/testing.ts");
      for (const spec of specifiers(file)) {
        const target = targetOf(file, spec);
        if (!starts(target, "src/engines/tiptap")) continue;
        if (!rel.startsWith("src/engines/tiptap/")) {
          if (target !== "src/engines/tiptap/index" && target !== "src/engines/tiptap/schema/index") {
            outside.push(`${rel} imports ${target}`);
          }
          continue;
        }
        if (testFile) continue;
        const from = tiptapDir(rel);
        const to = tiptapDir(target);
        if (from === "shared" && to !== null && to !== "shared") shared.push(`${rel} imports ${target}`);
        if (from && to && from !== to) {
          const next = edges.get(from) ?? new Set<string>();
          next.add(to);
          edges.set(from, next);
        }
      }
    }
    expect(outside).toEqual([]);
    expect(shared).toEqual([]);
    expect(cyclesOf(edges)).toEqual([]);
  });
});

function tiptapDir(target: string): string | null {
  const prefix = "src/engines/tiptap/";
  if (!target.startsWith(prefix)) return null;
  const rest = target.slice(prefix.length);
  const slash = rest.indexOf("/");
  return slash < 0 ? null : rest.slice(0, slash);
}

function cyclesOf(edges: ReadonlyMap<string, ReadonlySet<string>>): string[] {
  const found: string[] = [];
  const state = new Map<string, "open" | "done">();
  const walk = (name: string, stack: string[]) => {
    state.set(name, "open");
    for (const next of edges.get(name) ?? []) {
      const mark = state.get(next);
      if (mark === "open") {
        const at = stack.indexOf(next);
        found.push([...stack.slice(at), next].join(" -> "));
        continue;
      }
      if (mark !== "done") walk(next, [...stack, next]);
    }
    state.set(name, "done");
  };
  for (const name of edges.keys()) {
    if (!state.has(name)) walk(name, [name]);
  }
  return found;
}

function fixtureGlob(path: string): boolean {
  const text = code(readFileSync(path, "utf8"));
  return /import\.meta\.glob(?:<[^>]+>)?\(\s*["'][^"']*fixtures\//.test(text);
}
