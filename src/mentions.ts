/**
 * Copied from app/electron/core/identity/dir-id.ts and links.ts.
 * Do not import those modules. Shapes are the canonical bare mentions:
 * `@issue-<projectId>::<issueId>`, `@issue-<projectId>`, `@wiki-<id>`,
 * `@member-<id>`, `@handoff-<id>`. Ids are nanoid(21), alphabet A-Za-z0-9_-.
 */

export const ENTITY_ID_LENGTH = 21;

/** The nanoid alphabet. The hyphen stays last so the string is a safe character class. */
export const ENTITY_ID_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

export const ENTITY_ID_SRC = `([${ENTITY_ID_ALPHABET}]{${ENTITY_ID_LENGTH}})`;

/** A whole directory name, and nothing else. */
export const ENTITY_ID_PATTERN = new RegExp(
  `^[${ENTITY_ID_ALPHABET}]{${ENTITY_ID_LENGTH}}$`,
);

export const ISSUE_REF_SEP = "::";

export const ISSUE_LINK_RE = new RegExp(
  `@issue-${ENTITY_ID_SRC}${ISSUE_REF_SEP}${ENTITY_ID_SRC}`,
  "g",
);

export const PROJECT_LINK_RE = new RegExp(`@issue-${ENTITY_ID_SRC}(?!::)`, "g");

export const WIKI_LINK_RE = new RegExp(`@wiki-${ENTITY_ID_SRC}`, "g");

export const MEMBER_LINK_RE = new RegExp(`@member-${ENTITY_ID_SRC}`, "g");

export const HANDOFF_LINK_RE = new RegExp(`@handoff-${ENTITY_ID_SRC}`, "g");
