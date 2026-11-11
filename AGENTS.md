# `editor/`

A browser editor for a structured document that is stored as Markdown: the document model, the block components, and the verification harness. It answers those questions apart from the shipped pm-all-in-one app. Decisions and steps remain in that repo's `plan.md`.

| Command | Effect |
| --- | --- |
| `npm run dev` | Vite dev server (browser only) |
| `npm run build` | `tsc -b && vite build` |
| `npm test` | Vitest |

## Isolation

- Do not import from the pm-all-in-one app or extension. Copy a type or constant when it is needed; do not reference it.
- No Electron, no preload, no `PmApi`. Disk access goes through a thin local interface (`load(path)` / `save(path, text)`) backed by fixtures or the File System Access API, so it can later be reimplemented on `PmApi`.
- Dependency majors follow the pm-all-in-one app (React 19, Vite 5, TypeScript 5.6) so code can migrate.

## Fixtures

The pm-all-in-one GitHub repository is public. Do not copy bodies from the dogfood library (`new-world`) into this directory. Real samples are read from a path outside the repo given by an environment variable; only hand-written, non-sensitive samples are committed.
