import { isBuiltin } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const appDir = dirname(fileURLToPath(import.meta.url));
const editorRoot = resolve(appDir, "..");

function external(id: string): boolean {
  return (
    id === "electron" ||
    id.startsWith("electron/") ||
    id === "esbuild" ||
    id === "sass" ||
    id.startsWith("sass/") ||
    isBuiltin(id)
  );
}

export default defineConfig({
  root: editorRoot,
  build: {
    lib: {
      entry: join(appDir, "electron/main.ts"),
      formats: ["es"],
      fileName: () => "main.js",
    },
    outDir: join(appDir, "electron/dist"),
    emptyOutDir: true,
    minify: false,
    target: "node20",
    copyPublicDir: false,
    rollupOptions: {
      external,
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
