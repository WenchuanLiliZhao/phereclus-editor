/**
 * Builds the main process and the preload, starts the renderer dev server,
 * and launches Electron against that server.
 */

import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer } from "vite";

const require = createRequire(import.meta.url);
const appDir = dirname(fileURLToPath(import.meta.url));
const editorRoot = resolve(appDir, "..");

await build({ configFile: join(appDir, "vite.main.config.ts") });
await build({ configFile: join(appDir, "vite.preload.config.ts") });

const server = await createServer({
  configFile: join(appDir, "vite.config.ts"),
});

try {
  await server.listen();
} catch (error) {
  await server.close();
  throw error;
}

const rendererUrl = server.resolvedUrls?.local[0];
if (rendererUrl === undefined) {
  await server.close();
  throw new Error("The renderer dev server did not report a local URL.");
}

const electronPath = require("electron");
const mainFile = join(appDir, "electron/dist/main.js");
const child = spawn(electronPath, [mainFile], {
  cwd: editorRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    ELECTRON_RENDERER_URL: rendererUrl,
    PHERECLUS_WORKSPACE: resolve(editorRoot, "../../../mklib/repo/mk-library/phereclus-ws"),
  },
});

let closed = false;

function finish(code) {
  if (closed) {
    return;
  }
  closed = true;
  server.close().finally(() => {
    process.exit(code);
  });
}

child.on("exit", (code) => {
  finish(code ?? 1);
});

child.on("error", () => {
  finish(1);
});

process.on("SIGINT", () => {
  child.kill("SIGINT");
});

process.on("SIGTERM", () => {
  child.kill("SIGTERM");
});
