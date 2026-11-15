/**
 * The metadata of one node, as a value and as the text of its file.
 * A date is a UTC instant written by `Date.prototype.toISOString`.
 */

import type { IsoInstant, MetaPatch, NodeMeta } from "../contract.ts";

function invalid(): never {
  throw new Error("Invalid metadata.");
}

function instant(now: Date): IsoInstant {
  return now.toISOString();
}

/** The metadata of a node created at `now`, with no title and no aliases. */
export function newMeta(now: Date): NodeMeta {
  const stamp = instant(now);
  return { title: "", aliases: [], created: stamp, updated: stamp };
}

/** The same metadata, with `updated` set to `now`. */
export function touch(meta: NodeMeta, now: Date): NodeMeta {
  return { ...meta, aliases: [...meta.aliases], updated: instant(now) };
}

function trimmedAliases(aliases: readonly string[]): string[] {
  const next: string[] = [];
  const seen = new Set<string>();
  for (const alias of aliases) {
    const trimmed = alias.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    next.push(trimmed);
  }
  return next;
}

/**
 * Apply a patch and set `updated` to `now`.
 * A title is trimmed. Aliases are trimmed, emptied, and made unique, in the
 * order they were given.
 */
export function applyPatch(meta: NodeMeta, patch: MetaPatch, now: Date): NodeMeta {
  return {
    title: patch.title === undefined ? meta.title : patch.title.trim(),
    aliases: patch.aliases === undefined ? [...meta.aliases] : trimmedAliases(patch.aliases),
    created: meta.created,
    updated: instant(now),
  };
}

function isInstant(value: unknown): value is IsoInstant {
  if (typeof value !== "string") return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === value;
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** Read metadata, or throw `Invalid metadata.` when the text is not metadata. */
export function parseMeta(text: string): NodeMeta {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    invalid();
  }
  if (typeof parsed !== "object" || parsed === null) invalid();
  const record = parsed as {
    title?: unknown;
    aliases?: unknown;
    created?: unknown;
    updated?: unknown;
  };
  if (typeof record.title !== "string" || !isStringList(record.aliases)) invalid();
  if (!isInstant(record.created) || !isInstant(record.updated)) invalid();
  return {
    title: record.title,
    aliases: [...record.aliases],
    created: record.created,
    updated: record.updated,
  };
}

/** The text of a metadata file, with a trailing newline. */
export function formatMeta(meta: NodeMeta): string {
  return (
    JSON.stringify(
      {
        title: meta.title,
        aliases: [...meta.aliases],
        created: meta.created,
        updated: meta.updated,
      },
      null,
      2,
    ) + "\n"
  );
}
