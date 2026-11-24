/**
 * Applications that can open a directory, chosen the way OpenCode chooses them.
 * Each system has one ordered table. The file manager is always offered.
 * Another row is offered only when that application is installed.
 * The check does not walk every installed application.
 */

import { execFile, spawn } from "node:child_process";
import { lstat, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** How long one install check may run before that application is left off the menu. */
const CHECK_TIMEOUT_MS = 10_000;

export type OpenPlatform = "darwin" | "win32" | "linux";

/** One application the menu may offer. The file manager has no launch name. */
export type OpenCandidate = {
  id: string;
  label: string;
  openWith?: string;
};

/** The platform the tables use. Any other system uses the Linux table. */
export function openPlatform(platform: NodeJS.Platform): OpenPlatform {
  if (platform === "darwin" || platform === "win32") return platform;
  return "linux";
}

const FILE_MANAGER: Record<OpenPlatform, OpenCandidate> = {
  darwin: { id: "finder", label: "Finder" },
  win32: { id: "finder", label: "File Explorer" },
  linux: { id: "finder", label: "File Manager" },
};

/**
 * The applications each system knows, after the file manager, in menu order.
 * A macOS `openWith` is the name `open -a` receives. The install check looks
 * for that name with `.app` appended, then asks `which` for the same name.
 */
export const OPEN_CANDIDATES: Record<OpenPlatform, readonly OpenCandidate[]> = {
  darwin: [
    { id: "vscode", label: "VS Code", openWith: "Visual Studio Code" },
    { id: "cursor", label: "Cursor", openWith: "Cursor" },
    { id: "zed", label: "Zed", openWith: "Zed" },
    { id: "textmate", label: "TextMate", openWith: "TextMate" },
    { id: "antigravity", label: "Antigravity", openWith: "Antigravity" },
    { id: "terminal", label: "Terminal", openWith: "Terminal" },
    { id: "iterm2", label: "iTerm2", openWith: "iTerm" },
    { id: "ghostty", label: "Ghostty", openWith: "Ghostty" },
    { id: "warp", label: "Warp", openWith: "Warp" },
    { id: "xcode", label: "Xcode", openWith: "Xcode" },
    { id: "android-studio", label: "Android Studio", openWith: "Android Studio" },
    { id: "sublime-text", label: "Sublime Text", openWith: "Sublime Text" },
  ],
  win32: [
    { id: "code", label: "VS Code", openWith: "code" },
    { id: "cursor", label: "Cursor", openWith: "cursor" },
    { id: "zed", label: "Zed", openWith: "zed" },
    { id: "powershell", label: "PowerShell", openWith: "powershell" },
    { id: "wt", label: "Windows Terminal", openWith: "wt" },
    { id: "Sublime Text", label: "Sublime Text", openWith: "Sublime Text" },
  ],
  linux: [
    { id: "code", label: "VS Code", openWith: "code" },
    { id: "cursor", label: "Cursor", openWith: "cursor" },
    { id: "zed", label: "Zed", openWith: "zed" },
    { id: "Sublime Text", label: "Sublime Text", openWith: "Sublime Text" },
  ],
};

const KNOWN_APPS = new Set<string>(["finder"]);
for (const list of Object.values(OPEN_CANDIDATES)) {
  for (const candidate of list) KNOWN_APPS.add(candidate.id);
}

/** Whether `id` is an application the tables name. An unknown id is not stored. */
export function knownOpenApp(id: string): boolean {
  return KNOWN_APPS.has(id);
}

/**
 * The places a macOS check looks, in order.
 * A bundle that lives only under `Utilities`, or in some other nested folder, is not among them.
 * Terminal is the exception: macOS keeps it in Utilities, and the menu offers it so a shell can start in the directory.
 */
export function macosAppPaths(name: string, home: string | undefined): readonly string[] {
  const paths = [`/Applications/${name}.app`, `/System/Applications/${name}.app`];
  if (home !== undefined && home.length > 0) paths.push(`${home}/Applications/${name}.app`);
  if (name === "Terminal") paths.push("/System/Applications/Utilities/Terminal.app");
  return paths;
}

/** The installer locations a Windows check tries after `where`, `%LOCALAPPDATA` before `%ProgramFiles`. */
export function windowsInstallerPaths(
  openWith: string,
  localAppData: string | undefined,
  programFiles: string | undefined,
): readonly string[] {
  const paths: string[] = [];
  const push = (root: string | undefined, ...parts: string[]) => {
    if (root === undefined || root.length === 0) return;
    paths.push(join(root, ...parts));
  };
  switch (openWith) {
    case "code":
      push(localAppData, "Programs", "Microsoft VS Code", "Code.exe");
      push(programFiles, "Microsoft VS Code", "Code.exe");
      break;
    case "cursor":
      push(localAppData, "Programs", "cursor", "Cursor.exe");
      push(programFiles, "Cursor", "Cursor.exe");
      break;
    case "zed":
      push(localAppData, "Programs", "Zed", "Zed.exe");
      push(programFiles, "Zed", "Zed.exe");
      break;
    case "wt":
      push(localAppData, "Microsoft", "WindowsApps", "wt.exe");
      break;
    case "Sublime Text":
      push(programFiles, "Sublime Text", "sublime_text.exe");
      push(programFiles, "Sublime Text 3", "sublime_text.exe");
      break;
    default:
      break;
  }
  return paths;
}

/**
 * The file manager, then each installed candidate, in table order.
 * Linux lists every candidate. The set is ignored there, because that check reports every name as installed.
 */
export function visibleOpenApps(platform: OpenPlatform, installed: ReadonlySet<string>): readonly OpenCandidate[] {
  const rows: OpenCandidate[] = [FILE_MANAGER[platform]];
  for (const candidate of OPEN_CANDIDATES[platform]) {
    if (platform === "linux" || (candidate.openWith !== undefined && installed.has(candidate.openWith))) {
      rows.push(candidate);
    }
  }
  return rows;
}

/**
 * The application the check marks.
 * A stored id that is not on the menu leaves the mark on the file manager.
 */
export function currentOpenApp(apps: readonly { id: string }[], stored: string | null): string {
  if (stored !== null && apps.some((app) => app.id === stored)) return stored;
  return apps[0]?.id ?? "finder";
}

/** The candidate `id` names on this system, or the file manager. An id from another system is none. */
export function candidateById(platform: OpenPlatform, id: string): OpenCandidate | null {
  if (id === "finder") return FILE_MANAGER[platform];
  return OPEN_CANDIDATES[platform].find((candidate) => candidate.id === id) ?? null;
}

type MacosProbe = {
  home: string | undefined;
  exists: (path: string) => Promise<boolean>;
  which: (name: string) => Promise<string | null>;
};

/**
 * The bundle or command of a macOS application, or none when it is not installed.
 * The bundle is preferred. The command is the path `which` prints.
 */
export async function macosAppLocation(name: string, probe: MacosProbe): Promise<string | null> {
  for (const path of macosAppPaths(name, probe.home)) {
    if (await probe.exists(path)) return path;
  }
  return probe.which(name);
}

/** An application the menu will show, together with the file whose icon the system can draw. */
export type LocatedApp = OpenCandidate & { iconPath: string | null };

const installedCache = new Map<string, string | null>();

/** Drops remembered install checks. A settled miss stays remembered until this runs. */
export function resetInstallCache(): void {
  installedCache.clear();
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The install check timed out.")), CHECK_TIMEOUT_MS);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function whichPath(name: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("which", [name]);
    const line = stdout.split("\n").find((item) => item.trim().length > 0);
    return line === undefined ? null : line.trim();
  } catch {
    return null;
  }
}

async function rememberLocation(
  platform: OpenPlatform,
  openWith: string,
  check: () => Promise<string | null>,
): Promise<string | null> {
  const key = `${platform}\0${openWith}`;
  if (installedCache.has(key)) return installedCache.get(key) ?? null;
  try {
    const found = await withTimeout(check());
    installedCache.set(key, found);
    return found;
  } catch {
    return null;
  }
}

async function whereLines(name: string): Promise<readonly string[]> {
  try {
    const { stdout } = await execFileAsync("where", [name], { windowsHide: true });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch {
    return [];
  }
}

/** The executable a Windows script names, including a path written beside the script. */
async function exeFromScript(path: string): Promise<string | null> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    return null;
  }
  const match = /"([^"]+\.exe)"/i.exec(text);
  const token = match?.[1];
  if (token === undefined) return null;
  if (token.toLowerCase().includes("%~dp0")) return token.replace(/%~dp0/gi, `${dirname(path)}\\`);
  return token;
}

async function whereExe(name: string): Promise<string | null> {
  for (const line of await whereLines(name)) {
    const lower = line.toLowerCase();
    if (lower.endsWith(".exe")) return line;
    if (lower.endsWith(".cmd") || lower.endsWith(".bat")) {
      const nested = await exeFromScript(line);
      if (nested !== null) return nested;
    }
  }
  return null;
}

async function resolveWindows(openWith: string): Promise<string | null> {
  if (openWith === "powershell") return (await whereExe("pwsh")) ?? (await whereExe("powershell"));
  const found = await whereExe(openWith);
  if (found !== null) return found;
  for (const path of windowsInstallerPaths(openWith, process.env.LOCALAPPDATA, process.env.ProgramFiles)) {
    if (await pathExists(path)) return path;
  }
  return null;
}

async function darwinLocation(name: string): Promise<string | null> {
  return macosAppLocation(name, { home: process.env.HOME, exists: pathExists, which: whichPath });
}

/** The file whose picture is the file manager. Linux has no single one. */
export function fileManagerIcon(platform: OpenPlatform): string | null {
  if (platform === "darwin") return "/System/Library/CoreServices/Finder.app";
  if (platform === "win32") {
    const root = process.env.SystemRoot;
    return root === undefined || root.length === 0 ? null : join(root, "explorer.exe");
  }
  return null;
}

/** The menu for this system, after the install checks. `iconPath` is the file the system icon is read from. */
export async function detectOpenApps(platform: OpenPlatform): Promise<readonly LocatedApp[]> {
  const located = new Map<string, string>();
  if (platform !== "linux") {
    await Promise.all(
      OPEN_CANDIDATES[platform].map(async (candidate) => {
        const name = candidate.openWith;
        if (name === undefined) return;
        const check = platform === "darwin" ? () => darwinLocation(name) : () => resolveWindows(name);
        const path = await rememberLocation(platform, name, check);
        if (path !== null) located.set(name, path);
      }),
    );
  }
  return visibleOpenApps(platform, new Set(located.keys())).map((candidate) => ({
    ...candidate,
    iconPath:
      candidate.id === "finder" ? fileManagerIcon(platform) : located.get(candidate.openWith ?? "") ?? null,
  }));
}

function spawnDetached(command: string, args: readonly string[], cwd?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, detached: true, stdio: "ignore", windowsHide: true });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

async function launchWindows(openWith: string, target: string, openDefault: (target: string) => Promise<void>): Promise<void> {
  const resolved = await resolveWindows(openWith);
  if (resolved === null) {
    await openDefault(target);
    return;
  }
  if (openWith === "wt") {
    await spawnDetached(resolved, ["-w", "new", "-d", "."], target);
    return;
  }
  if (openWith === "powershell") {
    await spawnDetached("cmd.exe", ["/d", "/c", "start", "", resolved, "-NoExit"], target);
    return;
  }
  await spawnDetached(resolved, [target]);
}

/**
 * Opens `target` in the named application.
 * The file manager uses the host's default opener. On macOS any other row is `open -a`.
 */
export async function openInApp(
  platform: OpenPlatform,
  appId: string,
  target: string,
  openDefault: (target: string) => Promise<void>,
): Promise<void> {
  const app = candidateById(platform, appId);
  if (app === null) throw new Error("Unknown application.");
  if (app.openWith === undefined) {
    await openDefault(target);
    return;
  }
  if (platform === "darwin") {
    await spawnDetached("open", ["-a", app.openWith, target]);
    return;
  }
  if (platform === "win32") {
    await launchWindows(app.openWith, target, openDefault);
    return;
  }
  await spawnDetached(app.openWith, [target]);
}
