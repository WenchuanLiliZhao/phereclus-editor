/**
 * Builds the presets command and runs it.
 * The templates are imported with Vite's `?raw` query, so the command is built before it runs.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const appDir = dirname(fileURLToPath(import.meta.url));

await build({ configFile: join(appDir, "vite.cli.config.ts") });

const { presetsCommand } = await import("./workspace/dist/presets-cli.js");
const code = await presetsCommand(process.argv.slice(2));
process.exit(code);
