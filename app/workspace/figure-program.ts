/**
 * Compiles the program stored with a page.
 * The directory is `<page>/figures/<src>/`, and the entry is `index.tsx`.
 * A link is not followed. An import the figure is not allowed is refused,
 * and the source is not returned.
 */

import { createRequire } from "node:module";
import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import * as sass from "sass";
import { figureDirectory } from "./figure-file.ts";

const require = createRequire(import.meta.url);

/** Names a figure may import. Anything else the figure names is refused. */
const FIGURE_IMPORTS = new Set(["react", "react/jsx-runtime", "react-dom", "react-dom/client"]);

/** Packages the allowed runtime itself imports. A figure may not name these. */
const RUNTIME = new Set(["react", "react-dom", "scheduler"]);

const HOST = `
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import Figure from "./index.tsx";

const plate = document.getElementById("plate");
if (plate) {
  createRoot(plate).render(createElement(Figure));
  const report = () => {
    const height = Math.ceil(plate.getBoundingClientRect().height);
    parent.postMessage({ source: "phereclus-figure", height }, "*");
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(report).observe(plate);
  report();
}
`;

export type CompiledFigure = { script: string; css: string };

function refused(): never {
  throw new Error("Refused import.");
}

function inside(root: string, target: string): boolean {
  const fromRoot = relative(root, target);
  return fromRoot === "" || (!fromRoot.startsWith("..") && !isAbsolute(fromRoot));
}

function packageRoot(file: string): string | null {
  const parts = file.split(sep);
  const index = parts.lastIndexOf("node_modules");
  if (index < 0 || index + 1 >= parts.length) return null;
  const scoped = parts[index + 1].startsWith("@");
  const end = scoped ? index + 3 : index + 2;
  if (parts.length < end) return null;
  return parts.slice(0, end).join(sep);
}

function packageName(file: string): string | null {
  const root = packageRoot(file);
  if (root === null) return null;
  const parts = root.split(sep);
  const name = parts[parts.length - 1];
  if (name.startsWith("@")) return null;
  const scope = parts[parts.length - 2];
  return scope.startsWith("@") ? `${scope}/${name}` : name;
}

async function fileInside(dir: string, candidate: string): Promise<string> {
  const stat = await lstat(candidate);
  if (stat.isSymbolicLink() || !stat.isFile()) refused();
  const real = await realpath(candidate);
  if (!inside(dir, real)) refused();
  return real;
}

async function resolveFigureFile(dir: string, base: string, spec: string): Promise<string> {
  const raw = resolve(base, spec);
  const suffixed = /\.(tsx|ts|js|scss|css)$/.test(spec);
  const candidates = suffixed ? [raw] : [`${raw}.tsx`, `${raw}.ts`, `${raw}.js`];
  for (const candidate of candidates) {
    try {
      return await fileInside(dir, candidate);
    } catch (error) {
      if (error instanceof Error && error.message === "Refused import.") throw error;
    }
  }
  refused();
}

function resolvePackage(spec: string): string {
  const resolved = require.resolve(spec);
  return resolved;
}

function localNames(source: string): Record<string, string> {
  const names: Record<string, string> = {};
  for (const match of source.matchAll(/\.([A-Za-z_][\w-]*)/g)) names[match[1]] = match[1];
  return names;
}

function compileSheet(file: string, dir: string): string {
  const result = sass.compile(file, { style: "expanded" });
  for (const url of result.loadedUrls) {
    if (!inside(dir, fileURLToPath(url))) refused();
  }
  return result.css;
}

function fromFigure(dir: string, importer: string, resolveDir: string): boolean {
  if (resolveDir !== "" && inside(dir, resolveDir)) return true;
  return importer !== "" && inside(dir, importer);
}

/** The compiled script and style of the program. A refused import throws. */
export async function compileFigureProgram(root: string, pageId: string, src: string): Promise<CompiledFigure> {
  const dir = await figureDirectory(root, pageId, src);
  const entry = join(dir, "index.tsx");
  try {
    await fileInside(dir, entry);
  } catch {
    throw new Error("Missing figure.");
  }
  const cssParts: string[] = [];

  const result = await esbuild.build({
    absWorkingDir: dir,
    stdin: {
      contents: HOST,
      loader: "tsx",
      resolveDir: dir,
      sourcefile: "figure-host.tsx",
    },
    bundle: true,
    format: "iife",
    platform: "browser",
    write: false,
    jsx: "automatic",
    target: "es2022",
    logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "figure-allow",
        setup(build) {
          build.onResolve({ filter: /.*/ }, async (args) => {
            if (args.kind === "entry-point") return undefined;
            const importer = args.importer === "" ? "" : args.importer;
            const resolveDir = args.resolveDir;
            if (fromFigure(dir, importer, resolveDir)) {
              if (args.path.startsWith(".")) {
                const base = resolveDir !== "" ? resolveDir : dirname(importer);
                const path = await resolveFigureFile(dir, base, args.path);
                if (path.endsWith(".module.scss") || path.endsWith(".scss") || path.endsWith(".css")) {
                  return { path, namespace: "figure-style" };
                }
                return { path };
              }
              if (!FIGURE_IMPORTS.has(args.path)) refused();
              return { path: resolvePackage(args.path) };
            }
            const owner = packageName(importer);
            if (owner === null || !RUNTIME.has(owner)) refused();
            if (args.path.startsWith(".")) {
              const path = resolve(dirname(importer), args.path);
              const rootOf = packageRoot(importer);
              if (rootOf === null || !inside(rootOf, path)) refused();
              return { path };
            }
            if (!RUNTIME.has(args.path) && !FIGURE_IMPORTS.has(args.path)) refused();
            return { path: resolvePackage(args.path) };
          });

          build.onLoad({ filter: /.*/, namespace: "figure-style" }, async (args) => {
            if (!inside(dir, args.path)) refused();
            const source = await readFile(args.path, "utf8");
            cssParts.push(compileSheet(args.path, dir));
            const names = args.path.endsWith(".module.scss") ? localNames(source) : {};
            return { contents: `export default ${JSON.stringify(names)};`, loader: "js" };
          });
        },
      },
    ],
  });

  const output = result.outputFiles[0];
  if (!output) refused();
  return { script: output.text, css: cssParts.join("\n") };
}
