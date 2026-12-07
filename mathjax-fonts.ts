/**
 * The formula face.
 *
 * MathJax writes the face addresses itself, and the file names stay put, so
 * the directory is served under one prefix. A build copies the same files
 * beside the page, and the page's base makes the address relative there.
 */

import { createReadStream, existsSync, readdirSync, readFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Connect, Plugin } from "vite";

const here = dirname(fileURLToPath(import.meta.url));

const fontDir = join(here, "node_modules/@mathjax/mathjax-bonum-font/chtml/woff2");

/* Italic alpha.

   TeX Gyre Bonum draws italic alpha as the same single-story form as italic a.
   This one file holds the New Computer Modern alphas, fitted to Bonum's x-height.
   The other faces stay the published ones. */

const alphaFace = join(here, "src/engines/tiptap/math/bonum/mjx-gb-n.woff2");

function faceFile(name: string): string {
  if (name === "mjx-gb-n.woff2") return alphaFace;
  return join(fontDir, name);
}

const mount = "/mathjax-bonum";

function fileName(url: string | undefined): string | null {
  if (!url) return null;
  const path = decodeURIComponent(url.split("?")[0] ?? "");
  const name = path.startsWith(mount) ? path.slice(mount.length) : path;
  const base = name.replace(/^\/+/, "");
  if (base === "" || base.includes("/") || base.includes("..") || !base.endsWith(".woff2")) return null;
  return base;
}

function serve(req: Connect.IncomingMessage, res: ServerResponse, next: Connect.NextFunction) {
  const name = fileName(req.url);
  if (!name) {
    next();
    return;
  }
  const file = faceFile(name);
  if (!existsSync(file)) {
    next();
    return;
  }
  res.setHeader("Content-Type", "font/woff2");
  createReadStream(file).pipe(res);
}

export function mathjaxFonts(): Plugin {
  return {
    name: "mathjax-bonum-fonts",
    configureServer(server) {
      server.middlewares.use(mount, serve);
    },
    generateBundle() {
      if (!existsSync(fontDir)) return;
      for (const name of readdirSync(fontDir)) {
        if (!name.endsWith(".woff2")) continue;
        this.emitFile({
          type: "asset",
          fileName: `mathjax-bonum/${name}`,
          source: readFileSync(faceFile(name)),
        });
      }
    },
  };
}
