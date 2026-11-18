import { describe, expect, test } from "vitest";
import {
  HOME_ADDRESS,
  SETTINGS_ADDRESS,
  addressOf,
  locationOf,
  notebookAddress,
  notebookOf,
  notebookSettingsAddress,
  pageAddress,
  trashAddress,
  type Location,
} from "./address.ts";

const notebookId = "nb";
const pageId = "page";

describe("address", () => {
  test("round-trips each kind of location", () => {
    const locations: Location[] = [
      { kind: "home" },
      { kind: "settings" },
      { kind: "notebook", notebookId },
      { kind: "notebookSettings", notebookId },
      { kind: "page", notebookId, pageId },
      { kind: "trash", notebookId },
    ];
    for (const location of locations) {
      expect(locationOf(addressOf(location))).toEqual(location);
    }
  });

  test("builds the slug the window stores", () => {
    expect(HOME_ADDRESS).toBe("home");
    expect(SETTINGS_ADDRESS).toBe("settings");
    expect(addressOf({ kind: "home" })).toBe(HOME_ADDRESS);
    expect(addressOf({ kind: "settings" })).toBe(SETTINGS_ADDRESS);
    expect(locationOf(SETTINGS_ADDRESS)).toEqual({ kind: "settings" });
    expect(notebookSettingsAddress(notebookId)).toBe(`${notebookId}/settings`);
    expect(addressOf({ kind: "notebookSettings", notebookId })).toBe(`${notebookId}/settings`);
    expect(locationOf(`${notebookId}/settings`)).toEqual({ kind: "notebookSettings", notebookId });
    expect(notebookAddress(notebookId)).toBe(notebookId);
    expect(addressOf({ kind: "notebook", notebookId })).toBe(notebookId);
    expect(locationOf(notebookId)).toEqual({ kind: "notebook", notebookId });
    expect(locationOf("notebook")).toEqual({ kind: "notebook", notebookId: "notebook" });
    expect(pageAddress(notebookId, pageId)).toBe(`${notebookId}/${pageId}`);
    expect(addressOf({ kind: "page", notebookId, pageId })).toBe(`${notebookId}/${pageId}`);
    expect(trashAddress(notebookId)).toBe(`${notebookId}/trash`);
    expect(addressOf({ kind: "trash", notebookId })).toBe(`${notebookId}/trash`);
  });

  test("reads the notebook a place belongs to", () => {
    expect(notebookOf({ kind: "home" })).toBeNull();
    expect(notebookOf({ kind: "settings" })).toBeNull();
    expect(notebookOf({ kind: "notebook", notebookId })).toBe(notebookId);
    expect(notebookOf({ kind: "notebookSettings", notebookId })).toBe(notebookId);
    expect(notebookOf({ kind: "page", notebookId, pageId })).toBe(notebookId);
    expect(notebookOf({ kind: "trash", notebookId })).toBe(notebookId);
  });

  test("rejects an address with an empty segment or the wrong number of segments", () => {
    expect(locationOf("")).toBeNull();
    expect(locationOf("/")).toBeNull();
    expect(locationOf("/page")).toBeNull();
    expect(locationOf("notebook/")).toBeNull();
    expect(locationOf("notebook//page")).toBeNull();
    expect(locationOf("a/b/c")).toBeNull();
    expect(locationOf(`${notebookId}/${pageId}/extra`)).toBeNull();
  });
});
