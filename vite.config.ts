import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { mathjaxFonts } from "./mathjax-fonts.ts";

export default defineConfig({
  plugins: [react(), mathjaxFonts()],
  // The metric files patch the face class they import. A prebundle is a
  // second copy of that class, and a letter such as a calligraphic A never
  // receives its metrics.
  optimizeDeps: {
    exclude: ["@mathjax/mathjax-bonum-font"],
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: "modern-compiler",
      },
    },
  },
  test: {
    environment: "happy-dom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.ts", "app/**/*.test.ts"],
    // The package entry imports its stylesheet. A test that mounts a menu
    // has to transform that import, or Node refuses the css file.
    server: {
      deps: {
        inline: ["phereclus"],
      },
    },
  },
});
