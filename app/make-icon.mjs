/**
 * Paints the square mark into the icon set the macOS build uses.
 * The drawing fills the canvas. macOS masks that square to the rounded rectangle.
 * Run from the repository root: `npx electron app/make-icon.mjs`.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const svgPath = join(here, "electron/assets/red.svg");
const iconset = join(root, "build/icon.iconset");

const sizes = [16, 32, 128, 256, 512];

app.on("window-all-closed", (event) => {
  event.preventDefault();
});

app.whenReady().then(async () => {
  try {
  const svg = (await readFile(svgPath, "utf8")).replace("<svg ", '<svg width="1024" height="1024" ');
  const page = `<!doctype html><html><head><style>html,body{margin:0;width:1024px;height:1024px;overflow:hidden;background:transparent}</style></head><body>${svg}</body></html>`;
  const view = new BrowserWindow({
    show: false,
    width: 1024,
    height: 1024,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true, sandbox: true },
  });
  await view.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
  await view.webContents.executeJavaScript(
    "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
  );
  const image = await view.webContents.capturePage();
  if (image.isEmpty()) {
    throw new Error("The mark was not painted.");
  }
  await mkdir(iconset, { recursive: true });
  for (const size of sizes) {
    const scaled = image.resize({ width: size, height: size, quality: "best" });
    await writeFile(join(iconset, `icon_${size}x${size}.png`), scaled.toPNG());
    const retina = image.resize({ width: size * 2, height: size * 2, quality: "best" });
    await writeFile(join(iconset, `icon_${size}x${size}@2x.png`), retina.toPNG());
  }
  view.destroy();
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  await promisify(execFile)("iconutil", ["-c", "icns", iconset, "-o", join(root, "build/icon.icns")]);
  } catch (error) {
    await writeFile(join(root, "build/icon-error.txt"), error instanceof Error ? error.stack ?? error.message : String(error));
  }
  app.quit();
});
