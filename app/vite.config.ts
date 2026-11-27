import react from "@vitejs/plugin-react";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { mathjaxFonts } from "../mathjax-fonts.ts";

const appDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ command }) => ({
  root: appDir,
  // A file URL resolves a relative asset beside index.html. The dev server
  // keeps the root base so the renderer module stays at /renderer/main.tsx.
  base: command === "build" ? "./" : "/",
  plugins: [react(), mathjaxFonts()],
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
  // The formula face is excluded because its metric files patch the class they
  // import, and a prebundle is a second copy of that class.
  optimizeDeps: {
    exclude: ["@mathjax/mathjax-bonum-font"],
  },
  build: {
    outDir: "dist",
  },
}));
