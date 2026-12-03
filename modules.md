# Modules

This file is the rule for where a file in this editor lives. `AGENTS.md` names the directories and points here. A file has one module. A new piece takes the module of its job. `src/modules.test.ts` checks the directions below. A test may import the module it checks.

## Design components

`src/components/<name>/` holds a design component. A design component draws a control. It does not know the folder, a node, the document, the shell, or IPC.

A component folder holds `index.tsx`. It may also hold a stylesheet module, a helper, and a subfolder. `figure/subcomponent/` and `readout/length.ts` are such files. A stylesheet module is named `s.module.scss`. A value, such as the size of a control, comes from `src/style/`.

A design component may import another design component, `src/style/`, `src/combinations/`, and a library that draws the control. It does not import `app/`, the document, the blocks, the engine, the grammar, the numbering, the notation, the lab, or a fixture.

`Button`, `ButtonGroup`, `Directory`, `Dropdown`, `Icon`, `List`, `ListRow`, `Pop`, `Search`, and `Tags` live in this folder. `Pane` and `PaneGroup` live in `src/combinations/basic-layout`. `Callout`, `BackForward`, `tab-row`, and `shelf` are design components of this editor. Their drawing belongs to this editor. `tab-row` draws the row of pages open in the window. It does not know the folder, a node, the document, the shell, or IPC. The session that owns those tabs stays in `app/renderer`. `shelf` draws a shelf of covers. A cover may carry an actions menu. It does not know the folder, a node, a notebook, the document, the shell, or IPC. A flat list of pages that is not carried is `List`, and its row is a `ListRow`. A list the reader reorders or nests is `Directory`, and its rows are `ListRow` as well. A column beside the page is a `Pane`, and its groups are `PaneGroup`. `src/components/AGENTS.md` states the folder. `CHANGES.md` records a place where the window already parts from a straight use of a component.

## Style

`src/style/` holds the values. `index.scss` gathers the stylesheet: the reset, the colors, the faces, the scale, and the voice of the document. `control.ts` names the sizes of a control. `view.ts` names the bands of a frame and of a reading. `read.ts` reads a compiled sheet. `type.ts` names the steps of running text. The module imports no other editor module.

A sheet of a component stays beside the component. A sheet of the window stays beside the window.

## Combinations

`src/combinations/` holds a form of a page. `basic-layout/` is the frame: the panes, the contents, and the reading. `sheet/` is the sheet of a document: the opening, the reading, and the notes. A combination may import `src/style/` and `src/components/`. It does not import `app/`, the engine, the document, the blocks, the grammar, the numbering, the notation, the lab, or a fixture.

## The document

The document is three modules.

`src/document/` holds the shape of a stored document and the check of that shape against the schema. `DocNode` and the structural check live in `node.ts`. That file loads no editor. `check.ts` loads the schema. The main process may import the shape. It does not import the schema check.

`src/engines/tiptap/` is the TipTap adapter: the extensions, the keys, and the React view. It knows a document. It does not know the folder, the shell, or IPC. It does not import the lab or a fixture. Mentions are an argument the caller passes. When the caller passes none, the view inserts none. The root holds only `index.ts`, which the window and the lab import. The schema check imports `schema/index.ts`. `shared` holds the small helpers, and it imports no other directory here. `inline` is the table of a place that holds only inline content. `math` draws a formula and writes its source. `insert` is the slash menu and the marks that open a menu. `reference` is the reference menu. `statement`, `environment`, `list`, `figure`, and `table` are those blocks. `table` is the grid and the menu that changes its rows, its columns, and its spans. `block` is a run of blocks and the bars beside them. `comment` is the notes beside the reading. `schema` assembles the extensions. `deck` is the deck under the title. `editor` is the page. A directory does not import a directory that imports it.

`src/blocks/` holds one kind of block. A block knows its node. It does not know the folder, the shell, or IPC, and it does not import the engine, the lab, or a fixture. When a block needs a value the host has, the block keeps a slot and the host fills it. The statement kind is registered. Its name is a child node, and its head is a decoration. The number it shows is a value the host supplies. The block does not import the engine.

## Grammar

`src/grammar/` holds the grammar of an id and of a mention, copied from the rule this repository does not import, and the folder name of a new workspace. The workspace, the shell, and the window may import it. It does not import them, and it does not draw.

## Numbering

`src/numbering/` assigns a number to each page of a notebook. It is pure: it does not draw, and it does not read the disk. It does not import `app/`, the engine, the document, or the schema check.

The core walks the page tree, divides the root pages into front matter, main matter, the appendix, and back matter, and keeps the counters. It returns a structured number, not a string, and it does not assume the parts of that number are joined. A style spells the number and offers the structures and their default rules. The mathematics style is the only style this stage has. `styles/index.ts` finds a style by its id. A later style is registered there. Statement numbering lives in the core. The core returns a structured number, and the mathematics style spells it. It does not require the pages to be numbered.

The contract, the workspace, and the window may import this module. The engine may import this module. The numbering module does not import the document. A design component does not import it.

## Notation

`src/notation/` holds the statements a workspace adds, the environments it adds, the macros of its formulas, the labels of its lists, and the ink of a reference. It is pure: it does not draw, and it does not read the disk. A built-in statement has a fixed account. A statement added here can be referenced, and it has a counter. An environment is unnumbered. A macro is a command a formula may use. The module may import the numbering. It does not import `app/`, the engine, the document, a block, or the schema check.

The contract, the workspace, the window, the engine, and a block may import this module. A design component does not import it.

## The product

`app/contract.ts` is the seam between the workspace, the shell, and the window. It names the files, the messages, and the types those messages carry. It uses `DocNode` from `src/document`, the numbering types from `src/numbering`, and the notation types from `src/notation`. It does not define those shapes. It does not read the disk, and it does not draw.

`app/workspace/` creates a workspace and reads and writes the open one. It watches that folder and reports a change it did not write. It does not draw, and it does not import a design component, the renderer, the engine, or the schema check. The structural check is the one in `src/document/node.ts`. `notebook-store.ts` and `notebook.ts` read and write notebooks. `node-store.ts` takes a notebook directory as its root. `disk.ts` remembers the text last read or written, refuses a write when the file has changed, and watches the folder.

`app/electron/` is the shell. It opens the workspace and answers the contract by calling the workspace, and creating a workspace is one of those calls. It keeps the last workspace, and up to eight opened before it, in `shell.json`, in Electron's `userData` directory. The page last read, the tabs open in that folder and their order, and the rows closed in each notebook, stand in `reading.json` in that same directory, not in the workspace. When `PHERECLUS_WORKSPACE` names an existing directory, that directory is opened at launch and is not remembered, and `reading.json` is not read or written. When the variable names no existing directory, the last workspace is opened if the path is still a directory. A path that is no longer a directory is left out of the recent list. It does not draw, and it does not import a design component or the renderer.

`app/renderer/` is the window. It composes the design components, the values, the combinations, the document view, the numbering, the notation, the grammar, and the contract. The views of the window are `home.tsx`, `notebook.tsx`, `notebook-settings.tsx`, `settings.tsx`, and `create-workspace.tsx`, beside `page.tsx`. The folder settings are the pages named in `folder-settings.tsx`, and `settings-nav.tsx` is the column those pages share. The address grammar lives in `address.ts`. The open tabs live here. A later launch reads that row from the reading record. They are not written into the folder. The timing of a write lives here. The diff that turns one page tree into one move lives here, because that diff does not touch the disk. The window does not import the workspace, the lab, or a fixture.

## The harness

`src/main.tsx`, `src/App.tsx`, and `src/index.scss` are the harness entry. `src/lab/` is the rest of the harness. The lab may pass mentions into the editor, and it may load `fixtures/`. Nothing under `src/` imports `app/`. The product does not import the lab or `fixtures/`.

`fixtures/` holds the handwritten samples. `test-workspace/` holds the notes for tests connected on this machine. A block does not load either.

## Direction

A module imports from a module that does not know it.

- The window imports a design component, the values, a combination, the document view, the numbering, the notation, and the grammar. A design component may import the values and a combination. A design component does not import the window.
- The numbering module imports nothing of this program. The contract, the workspace, the window, and the engine may import it.
- The notation module may import the numbering. The contract, the workspace, the window, the engine, and a block may import it. It does not import them. A statement the workspace adds is stored there, with its counter. The labels of a list are stored there.
- The schema check imports the engine. The engine imports the blocks. A block does not import the engine.
- The shell imports the workspace. The workspace does not import the shell or the window.
- The lab imports the document and the engine. Those two do not import the lab.
