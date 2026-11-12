# `editor/`

This stage makes the editor a usable Electron application. A person opens a local folder and edits the nodes that folder holds. `stage.md` defines the stage. The document model, the block components, and the verification harness stay, and they are how the editor is checked while the shell is built.

| Command | Effect |
| --- | --- |
| `npm run dev` | Vite dev server, the harness |
| `npm run build` | `tsc -b && vite build` |
| `npm test` | Vitest |

## The product

- The shell is Electron. The product opens a local folder through that shell.
- A node is a directory. The directory name is the node's id, assigned as pm-all-in-one assigns a node id in `app/electron/core/identity`: an opaque `nanoid(21)` from the alphabet `A-Za-z0-9_-`, drawn once at creation and kept. The body is `body.md`. Opening a folder reads those names. `stage.md` states the rule in full.
- Do not import from the pm-all-in-one app or extension. Copy a type or constant when it is needed.
- The harness reaches the disk through `DocStore` (`load` / `save`), backed by fixtures or the File System Access API. The product reaches the disk through the Electron shell.
- Dependency majors follow the pm-all-in-one app (React 19, Vite 5, TypeScript 5.6).

## Where a piece goes

- When the `phereclus` package can supply the piece, assemble it from that package. Depend on a published version from the npm registry, and import its public exports. Do not copy its source into this repository, and do not record a `file:` path or a link to the design-system working tree.
- A design component the package does not provide, of the kind the package holds, goes in `src/components/`. A later decision determines whether it is added to `design-system/packages`.
- A function, or a design component that belongs only to this editor, is encapsulated as its own module. It stays out of `src/components/` and out of `design-system/packages`.

`stage.md` states the three cases in full.

## Fixtures

The pm-all-in-one GitHub repository is public. Do not copy bodies from the dogfood library (`new-world`) into this directory. Real samples are read from a path outside the repo given by an environment variable; only hand-written, non-sensitive samples are committed.
