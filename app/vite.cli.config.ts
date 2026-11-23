import { isBuiltin } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const appDir = dirname(fileURLToPath(import.meta.url));
const editorRoot = resolve(appDir, "..");

export default defineConfig({
  root: editorRoot,
  build: {
    lib: {
      entry: join(appDir, "workspace/presets-cli.ts"),
      formats: ["es"],
      fileName: () => "presets-cli.js",
    },
    outDir: join(appDir, "workspace/dist"),
    emptyOutDir: true,
    minify: false,
    target: "node20",
    copyPublicDir: false,
    rollupOptions: {
      external: (id) => isBuiltin(id),
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
