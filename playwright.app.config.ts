import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  testMatch: "app-shell.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 300000,
});
