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

const fontDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "node_modules/@mathjax/mathjax-bonum-font/chtml/woff2",
);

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
  const file = join(fontDir, name);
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
          source: readFileSync(join(fontDir, name)),
        });
      }
    },
  };
}
