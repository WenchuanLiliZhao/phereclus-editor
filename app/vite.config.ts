import react from "@vitejs/plugin-react";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const appDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ command }) => ({
  root: appDir,
  // A file URL resolves a relative asset beside index.html. The dev server
  // keeps the root base so the renderer module stays at /renderer/main.tsx.
  base: command === "build" ? "./" : "/",
  plugins: [react()],
  css: {
    preprocessorOptions: {
      scss: {
        api: "modern-compiler",
      },
    },
  },
  server: {
    port: 5176,
    strictPort: true,
  },
  // The package writes its class names into the script and ships the sheet beside it.
  // A prebundle keeps the script from the last launch, so a rebuilt package leaves the
  // rows with names the sheet no longer has, and the buttons draw in the browser's own style.
  optimizeDeps: {
    exclude: ["phereclus"],
  },
  build: {
    outDir: "dist",
  },
}));
