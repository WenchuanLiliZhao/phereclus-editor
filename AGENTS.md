# `editor/`

This stage adds the elements of the document, beginning with mathematics. A person creates a workspace and edits the nodes that workspace holds. `stage.md` defines the stage. `modules.md` states where a file lives. The lab pages check the document while the shell is built. `doc/` records work that this stage leaves for later.

| Command | Effect |
| --- | --- |
| `npm run dev` | Vite dev server, the harness |
| `npm run app` | Electron product, opening `test-workspace/` |
| `npm run build` | `tsc -b && vite build` |
| `npm test` | Vitest |

## The product

- The shell is Electron. The product creates a workspace through that shell and reopens the last one. When `PHERECLUS_WORKSPACE` names an existing directory, the product opens that directory at launch and does not remember the path. The title shown comes from `.phereclus/workspace.json`, or from the directory name when that file holds no title.
- File → New Workspace… (`CmdOrCtrl+Shift+N`) shows the form "New workspace", and the window shows that form whenever no workspace is open. The directory name follows from the title by `workspaceFolderName` in `src/grammar/folder-name.ts`, the rule pm-all-in-one uses. The main process asks for the parent in a native dialog, so the path stays there. `app/workspace/create.ts` uses an empty directory of that name or refuses a non-empty one. It writes `.phereclus/workspace.json`, the skills registry `AGENTS.md`, the skills Phereclus owns under `.agents/skills/phereclus/`, `.agents/skills/user/AGENTS.md` for the person's own skills, and `.phereclus/presets.json` for the revision of the files it owns, from the templates under `app/workspace/template/`. It writes no notebook.
- File → Open Workspace… (`CmdOrCtrl+O`) asks for a folder and opens it. The button Open Folder… on the form does the same. The path stays in the main process, and the opened folder is remembered. A folder that is itself a notebook is refused. When `.phereclus/workspace.json` or a file Phereclus writes is missing, a dialog lists those paths and, on confirmation, `normalizeWorkspace` in `app/workspace/open.ts` adds them. An existing file is left as it is.
- `.phereclus/presets.json` holds the revision of the files Phereclus owns, which are `AGENTS.md` and the skills under `.agents/skills/phereclus/`. The person's registry is `.agents/skills/user/AGENTS.md`. It is written when it is missing and is never replaced. On open, and when the window gains focus, each owned file is compared with the template and with the SHA-256 of earlier revisions. A warning lists a file that is missing, out of date, or changed. Update calls `refreshPresets` in the main process. A missing or out-of-date file is replaced. A changed file is moved to the system trash after a confirmation, and rows the person added under User skills in an older `AGENTS.md` are copied into the person's registry first. A revision newer than this editor is reported and not written. `npm run presets -- <workspace> [--check]` runs the same comparison. Without `--check` it adds a missing file and replaces an out-of-date file, and it leaves a changed file in place.
- A folder is a collection of notebooks. A notebook is a directory at the root of that folder. The directory name is the notebook id, assigned by the same rule as a node id: an opaque `nanoid(21)` from the alphabet `A-Za-z0-9_-`, drawn once at creation against the grammar-matching names already at the root, and kept. The directory holds `notebook.json`, `intro.json` once the introduction has been edited, `sidebar.json`, and the node directories. Deleting a page or a notebook moves that directory to the system trash. An old `trash.json` is not part of the notebook: opening the notebook moves the directories it names, when they are not in the sidebar, to the system trash and removes the file. `notebook.json` holds the title, the instants, the style, and the numbering. It may also hold statements and notation. This stage does not apply those two keys. Statements, environments, marks, macros, and the labels of lists are the settings of the opened folder, in `settings.json` at its root, and they apply to every notebook. How a notebook would replace them is left open. The only style this stage stores is mathematics; a missing style is read as that. `intro.json` is the introduction, a document of the same shape as a page. `stage.md` states the rule in full.
- A node is a directory inside a notebook directory. The directory name is the node's id, unique within that notebook, assigned as pm-all-in-one assigns a node id in `app/electron/core/identity`: an opaque `nanoid(21)` from the alphabet `A-Za-z0-9_-`, drawn once at creation and kept. Each node holds `meta.json` and `body.json`. The body is a TipTap document, the JSON tree ProseMirror stores. `sidebar.json` in the notebook directory gives the order and the nesting the window shows.
- Do not import from the pm-all-in-one app or extension. Copy a type or constant when it is needed.
- The lab pages load handwritten JSON fixtures and check the document in the editor. The product reaches the disk through the Electron shell.
- Dependency majors follow the pm-all-in-one app (React 19, Vite 5, TypeScript 5.6).

## Where a piece goes

The guide under `design-system/site` is the design guidance. This editor depends on the `phereclus` package for the values and for each component that package exports. `Button`, `Directory`, `Dropdown`, `Icon`, `List`, `ListRow`, `Pane`, `PaneGroup`, `Pop`, `Search`, and `Tags` come from the package, together with the sizes of a control. `Callout` was taken from the guide and is not exported by the package, so it stays in this repository. A flat list of pages that is not carried is `List`, and its row is a `ListRow`. A list the reader reorders or nests is `Directory`, and its rows are `ListRow` as well. A column beside the page is a `Pane`, and its groups are `PaneGroup`. `BackForward` is a component of this editor. `tab-row` is a design component of this editor. It draws the row of pages open in the window. It does not know the folder, a node, the document, the shell, or IPC. The session that owns those tabs stays in `app/renderer`. `shelf` is a design component of this editor. It draws a shelf of covers. A cover may carry an actions menu. It does not know the folder, a node, a notebook, the document, the shell, or IPC.

`modules.md` is the rule. A file has one module, and it imports from a module that does not know it. Nothing under `src/` imports `app/`. The product does not import the lab or a fixture.

| Directory | What lives there |
| --- | --- |
| `src/components/<name>/` | A design component the package does not export: `index.tsx` and its stylesheet, and nothing else. It does not know the folder, a node, the document, the shell, or IPC. |
| `src/document/` | The shape of a stored document, and the check of that shape against the schema. |
| `src/engines/tiptap/` | The TipTap adapter. The window and the lab import `index.ts`. Mentions are an argument the caller passes. |
| `src/blocks/` | A block of the document. The statement kind is registered. A kind keeps a slot for a value the host supplies, and it does not import the lab or a fixture. |
| `src/grammar/` | The grammar of an id, of a mention, and of the folder name of a new workspace. |
| `src/numbering/` | The numbers of a notebook's pages. The core structures a number and does not spell it. A style spells it and offers presets. Mathematics is the only style. |
| `src/notation/` | The statements a workspace adds, the environments it adds, the macros of its formulas, and the labels of its lists. A statement added here can be referenced and has a counter. A macro is a command in a formula. |
| `app/contract.ts` | The seam between the workspace, the shell, and the window. It uses the document shape, the numbering types, and the notation types, and it does not define them. |
| `app/workspace/` | The creation of a workspace, and the reading and writing of the open one. |
| `app/electron/` | The shell. |
| `app/renderer/` | The window. It does not import the workspace. |
| `src/lab/` | The harness. `src/main.tsx`, `src/App.tsx`, and `src/index.scss` are its entry. |

`src/components/AGENTS.md` states the design components. `stage.md` states the product this stage builds.

## Styles

- Styles are SCSS. A component's styles are a module beside it. A component taken from the guide keeps `s.module.scss`. Class names in a module are camelCase.
- The product loads the stylesheet of the `phereclus` package, which sets the values and the voice of the document, and `app/renderer/global.scss`. The harness loads `src/index.scss`. A global sheet holds the root of the document and the focus reset.
- A color takes a name from that stylesheet, and a length follows the sources in `design-system/site/src/style/AGENTS.md`. A declaration that leaves the spec carries the comment the spec rule requires.

## Fixtures

The pm-all-in-one GitHub repository is public. Do not copy bodies from the dogfood library (`new-world`) into this directory. The samples committed here are handwritten JSON: the pages under `fixtures/docs`, and the workspace under `test-workspace`. The root of `test-workspace` carries the files a new workspace receives, and a test keeps them equal to the templates. The workspace under `test-workspace` holds four notebooks. Field notes holds Overview, and Morse-Kelly Set Theory, under which stand Draft and an untitled page. Axiom of Choice stands under Draft. Aaa stands beside Morse-Kelly Set Theory, with an untitled page under it. Overview holds a reference to the theorem on Axiom of Choice. That theorem's id is `_lehy7A8RvBb9-VkIRXVr`, and its alias is `choice`. The theorem carries one comment: an inline formula, a list, a link to the statement on Overview, and an external link. The first paragraph of Elements carries one comment. The untitled page under Aaa holds a reference to the same theorem. The page Overview was Home. Sketchbook holds one page, Margins. Styles holds Elements, which sets out the elements of the reading, and Crowded margins, which crowds the margin with long comments in lorem ipsum, including a block with several comments and parents whose children also carry comments. The last blocks of Crowded margins run the comments past the end of the reading. Figures holds an image of a right angle stored beside the page, and the directory of the particle-path program. Curves and surfaces is numbered in the mathematics style, as a book with parts: Preface is front matter, Curves and Surfaces are parts, Linear algebra is an appendix, and Bibliography is back matter. The page Historical note is unnumbered. Its introduction is `intro.json`. The numbering tests and the Electron tests read this notebook.
