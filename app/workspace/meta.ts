/**
 * The metadata of one node, as a value and as the text of its file.
 * A date is a UTC instant written by `Date.prototype.toISOString`.
 */

import type { DeckValue, IsoInstant, MetaPatch, NodeMeta } from "../contract.ts";
import { isDocNode } from "../../src/document/node.ts";

function invalid(): never {
  throw new Error("Invalid metadata.");
}

function instant(now: Date): IsoInstant {
  return now.toISOString();
}

/** The metadata of a node created at `now`, with an empty title, no aliases, and an empty brief and deck. */
export function newMeta(now: Date): NodeMeta {
  const stamp = instant(now);
  return { title: "", aliases: [], brief: "", deck: "", created: stamp, updated: stamp };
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
 * A title, a brief, and a plain deck are trimmed. A deck that is a paragraph is kept,
 * and a paragraph of one unmarked text node is stored as that text. Aliases are trimmed, emptied, and made unique, in the
 * order they were given. A field the patch does not name is left as it is.
 */
export function applyPatch(meta: NodeMeta, patch: MetaPatch, now: Date): NodeMeta {
  return {
    title: patch.title === undefined ? meta.title : patch.title.trim(),
    aliases: patch.aliases === undefined ? [...meta.aliases] : trimmedAliases(patch.aliases),
    brief: patch.brief === undefined ? meta.brief : patch.brief.trim(),
    deck: patch.deck === undefined ? meta.deck : storedDeck(patch.deck),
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

/** A missing deck is empty. A string or a paragraph is kept. Anything else is not metadata. */
function deckOrEmpty(value: unknown): DeckValue {
  if (value === undefined) return "";
  if (!isDeckValue(value)) invalid();
  return value;
}

/** A string is plain text. A paragraph node is a deck that is not plain text. */
export function isDeckValue(value: unknown): value is DeckValue {
  if (typeof value === "string") return true;
  return isDocNode(value) && value.type === "paragraph";
}

/** A plain paragraph is stored as its text. Any other paragraph is stored as the node. */
function storedDeck(value: DeckValue): DeckValue {
  if (typeof value === "string") return value.trim();
  const content = value.content ?? [];
  if (content.length === 0) return "";
  const only = content.length === 1 ? content[0] : undefined;
  if (only?.type === "text" && (only.marks === undefined || only.marks.length === 0)) return (only.text ?? "").trim();
  return { type: "paragraph", content: content.map((child) => ({ ...child })) };
}

/** A missing text field is empty. Any other non-string is not metadata. */
function textOrEmpty(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value !== "string") invalid();
  return value;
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
    brief?: unknown;
    deck?: unknown;
    created?: unknown;
    updated?: unknown;
  };
  if (typeof record.title !== "string" || !isStringList(record.aliases)) invalid();
  if (!isInstant(record.created) || !isInstant(record.updated)) invalid();
  return {
    title: record.title,
    aliases: [...record.aliases],
    brief: textOrEmpty(record.brief),
    deck: deckOrEmpty(record.deck),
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
        brief: meta.brief,
        deck: meta.deck,
        created: meta.created,
        updated: meta.updated,
      },
      null,
      2,
    ) + "\n"
  );
}
