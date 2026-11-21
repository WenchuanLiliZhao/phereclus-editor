/**
 * The directory name of a new workspace.
 * The title is kept as typed. The directory takes lowercase ASCII letters,
 * digits, dots, underscores, and hyphens; any other run becomes one hyphen.
 * A title that leaves nothing, or leaves a name Windows reserves, becomes `workspace`.
 * The rule is copied from pm-all-in-one, which names a new workspace the same way.
 */

export const FALLBACK_FOLDER_NAME = "workspace";

const FOLDER_NAME_LIMIT = 100;

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function workspaceFolderName(title: string): string {
  let name = title
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "");
  if (name.length > FOLDER_NAME_LIMIT) {
    name = name.slice(0, FOLDER_NAME_LIMIT).replace(/[.-]+$/g, "");
  }
  if (name === "" || name === "." || name === ".." || WINDOWS_RESERVED.test(name)) {
    return FALLBACK_FOLDER_NAME;
  }
  return name;
}
