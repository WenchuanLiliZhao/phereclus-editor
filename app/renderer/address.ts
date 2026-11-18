/**
 * The address of a place the window can show.
 * A tab stores the address. Home and the window settings name no notebook.
 * A notebook, its settings, a page, and the trash of a notebook do.
 */

export type Location =
  | { kind: "home" }
  | { kind: "settings" }
  | { kind: "notebook"; notebookId: string }
  | { kind: "notebookSettings"; notebookId: string }
  | { kind: "page"; notebookId: string; pageId: string }
  | { kind: "trash"; notebookId: string };

/** The address of the home, which lists the notebooks. */
export const HOME_ADDRESS = "home";

/** The address of the window settings. */
export const SETTINGS_ADDRESS = "settings";

const trashSegment = "trash";

/** The address of a notebook. This is the notebook's id. */
export function notebookAddress(id: string): string {
  return id;
}

/** The address of a page. This is the page's slug. */
export function pageAddress(notebookId: string, pageId: string): string {
  return `${notebookId}/${pageId}`;
}

/** The address of a notebook's trash. */
export function trashAddress(notebookId: string): string {
  return `${notebookId}/${trashSegment}`;
}

/** The address of one notebook's settings. */
export function notebookSettingsAddress(notebookId: string): string {
  return `${notebookId}/${SETTINGS_ADDRESS}`;
}

/** The address stored for a place. */
export function addressOf(location: Location): string {
  switch (location.kind) {
    case "home":
      return HOME_ADDRESS;
    case "settings":
      return SETTINGS_ADDRESS;
    case "notebook":
      return notebookAddress(location.notebookId);
    case "notebookSettings":
      return notebookSettingsAddress(location.notebookId);
    case "page":
      return pageAddress(location.notebookId, location.pageId);
    case "trash":
      return trashAddress(location.notebookId);
  }
}

/**
 * The place an address names.
 * The result is null when a segment is empty, or when the address has
 * any number of segments other than one or two.
 * A second segment of settings names that notebook's settings, and trash names its trash.
 * Each is read before the second segment would be taken as a page id.
 */
export function locationOf(address: string): Location | null {
  const segments = address.split("/");
  if (segments.some((segment) => segment.length === 0)) return null;
  if (segments.length === 1) {
    const segment = segments[0];
    if (segment === HOME_ADDRESS) return { kind: "home" };
    if (segment === SETTINGS_ADDRESS) return { kind: "settings" };
    return { kind: "notebook", notebookId: segment };
  }
  if (segments.length === 2) {
    const notebookId = segments[0];
    const second = segments[1];
    if (second === trashSegment) return { kind: "trash", notebookId };
    if (second === SETTINGS_ADDRESS) return { kind: "notebookSettings", notebookId };
    return { kind: "page", notebookId, pageId: second };
  }
  return null;
}

/** The notebook a place belongs to. Home and the window settings belong to none. */
export function notebookOf(location: Location): string | null {
  switch (location.kind) {
    case "home":
    case "settings":
      return null;
    case "notebook":
    case "notebookSettings":
    case "page":
    case "trash":
      return location.notebookId;
  }
}
