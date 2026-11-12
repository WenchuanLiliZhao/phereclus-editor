# `editor/`

This stage makes the editor a usable Electron application. A person opens a local folder and edits the nodes that folder holds. `stage.md` defines the stage. The document model, the block components, and the verification harness stay, and they are how the editor is checked while the shell is built.

| Command | Effect |
| --- | --- |
| `npm run dev` | Vite dev server, the harness |
| `npm run app` | Electron product, opening `test-workspace/` |
| `npm run build` | `tsc -b && vite build` |
| `npm test` | Vitest |

## The product

- The shell is Electron. The product opens a local folder through that shell.
- A node is a directory. The directory name is the node's id, assigned as pm-all-in-one assigns a node id in `app/electron/core/identity`: an opaque `nanoid(21)` from the alphabet `A-Za-z0-9_-`, drawn once at creation and kept. The body is `body.md`. Opening a folder reads those names. `stage.md` states the rule in full.
- Do not import from the pm-all-in-one app or extension. Copy a type or constant when it is needed.
- The harness reaches the disk through `DocStore` (`load` / `save`), backed by fixtures or the File System Access API. The product reaches the disk through the Electron shell.
- Dependency majors follow the pm-all-in-one app (React 19, Vite 5, TypeScript 5.6).

## Where a piece goes

- When the `phereclus` package can supply the piece, assemble it from that package. Depend on a published version from the npm registry, and import its public exports. Do not record a `file:` path or a link to the design-system working tree.
- A pre-change goes in `src/components/` and is entered in `src/components/CHANGES.md`. A pre-change is a component the package does not provide, of the kind the package holds; a temporary copy of a component the package exports, changed for this editor; or a value or a name of the style changed ahead of the package. A copy is the only place where the package's source may stand in this repository. Do not publish `phereclus` to try a change. Raise a pre-change into the package only when a developer asks. `src/components/AGENTS.md` states how a change is judged to be a pre-change, and the steps of raising it.
- A function, or a design component that belongs only to this editor, is encapsulated as its own module. It stays out of `src/components/` and out of `design-system/packages`.

`stage.md` states the three cases in full.

## Styles

- Styles are SCSS. A component's styles are `<name>.module.scss` beside it; a copy from the guide keeps `s.module.scss`. Class names in a module are camelCase.
- The global sheets are `app/renderer/global.scss` for the product and `src/index.scss` for the harness. A global sheet holds the root of the document, the focus reset, and a class set by a library on an element React does not render, such as `.drag-handle`.
- A color takes a name from `phereclus/style.css`, and a length follows the sources in `design-system/site/src/style/AGENTS.md`. A declaration that leaves the spec carries the comment the spec rule requires.

## Fixtures

The pm-all-in-one GitHub repository is public. Do not copy bodies from the dogfood library (`new-world`) into this directory. Real samples are read from a path outside the repo given by an environment variable; only hand-written, non-sensitive samples are committed.
