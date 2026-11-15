# Current stage

The aim of this stage is a usable Electron editor. A person opens a local folder in it and edits the nodes that folder holds. The work is carried forward in steps. Until the shell can host the editor, the Vite application and its verification harness remain the place where the document model and the blocks are checked. The lab pages remain that check. The product this stage builds is the application that opens a folder.

## Opening a folder

The product opens one local folder. The Electron shell is what opens it. A node in that folder is a directory at the root. The name of the directory is the node's unique id. The directory holds `meta.json` and `body.json`. The body is a TipTap document, the JSON tree ProseMirror stores. `sidebar.json` at the root records the order and the nesting the window shows. The directories themselves are not nested, and the editor does not read `body.md` from a pm-all-in-one library. The rule for the id is unchanged.

The id is assigned in the way pm-all-in-one assigns the id of a node. The rule is kept in `app/electron/core/identity` of that repository. `dir-id.ts` gives the grammar, and `allocateEntityId` in `ids.ts` draws the token when a node is created. The id is an opaque `nanoid` of length 21, from the alphabet `A-Za-z0-9_-`. The directory receives that name at creation, and the name stays. The draw is checked against the directories already at the root whose names match that grammar, so the name is unique in the folder. The entropy of the draw is what makes a collision rare.

Opening the folder reads each id from the directory name. Creation is the moment an id is assigned. A node counts only when the directory is real, the name matches the grammar, and both `meta.json` and `body.json` are regular files.

This repository keeps the rule in its own code and does not import that module. `src/grammar/mentions.ts` holds the grammar of the token, copied from `dir-id.ts` and from `links.ts`. The draw used at creation lives with the code that creates a node.

The lab pages load handwritten JSON. The product addresses a node by the directory name.

## Where a piece of the interface goes

The guide under `design-system/site` is the design guidance. It states the names, the lengths, and the optical rules. This editor takes those values, and the components the package exports, from the `phereclus` package. The dependency is that package, installed from `design-system/packages/phereclus`. `.npmrc` sets `install-links`, so the install packs that package instead of linking its working tree, and the peers resolve from this editor. `Callout` is not exported by it, and it remains in this repository, as does `BackForward`. A flat list of pages that is not carried is `List`, and its row is a `ListRow`. A list the reader reorders or nests is `Directory`, and its rows are `ListRow` as well. A column beside the page is a `Pane`, and its groups are `PaneGroup`.

`modules.md` states where a file lives. `src/components/AGENTS.md` states the design components. `src/components/CHANGES.md` records a place where the window already parts from a straight use of a component. The values the window reads are the stylesheet of the `phereclus` package. A color takes a name from the package stylesheet. A length follows the sources in `design-system/site/src/style/AGENTS.md`. A declaration that leaves the spec carries the comment the spec rule requires.

## Styles

The editor writes its styles in SCSS. The styles of a component are a CSS module beside it. A component taken from the guide keeps `s.module.scss`. A global sheet holds only the root of the document, the reset of focus, and a class that a library sets on an element this editor does not render. The product loads the stylesheet of the `phereclus` package, which sets the values and the voice, and `app/renderer/global.scss`. The harness loads `src/index.scss`. A color takes a name from that stylesheet, and a length takes one of the sources the guide lists in `design-system/site/src/style/AGENTS.md`. A declaration that leaves the spec carries a comment that says so.

## What stays in use while the shell is built

`npm run dev` starts the Vite lab. `npm test` runs Vitest. The lab pages and the unit tests remain the check on the document. Samples committed in this repository stay handwritten JSON. `AGENTS.md` states the commands and the fixture rule. `doc/` records the canvas figures and the tables that this stage does not build.

## The product window

The product window has two columns. The left column is the tree of pages. The right column is the open page, and the top of that column is the row of pages open in this window. That row is not written into the folder.

The tree is `sidebar.json`. Each entry names a node and the entries it holds, in the order the window shows. A node that is on disk, absent from that file, and absent from the trash is shown at the root, after the recorded entries, in the code-unit order of the id. A repeated id is kept at its first place. An id that names no node is dropped. Listing the tree does not write `sidebar.json`.

The title of a page is `meta.title`. It is edited in a field above the document, and it is not taken from the first line of the body. An empty title is stored as an empty string and shown as `Untitled`. `aliases` is stored and checked, and this stage gives it no field of its own. `created` is the instant the node was made. `updated` changes when the body or the metadata is written. Moving a page rewrites `sidebar.json` only, and it does not change `updated`.

The dates in those files are UTC instants in the form `Date.prototype.toISOString` writes.

## The trash

A page in the trash remains a directory at the root. The directory keeps its name, `meta.json`, and `body.json` until it is permanently deleted. Permanent delete is the removal `deletePage` already performs, and it removes only a page that is already in the trash.

The trash is `trash.json` at the root, beside `sidebar.json`. A missing file is an empty trash. A symbolic link of that name is ignored, as a symbolic link `sidebar.json` is ignored. The text is JSON with `version` 1 and `entries`, written with two-space indentation and a trailing newline. The first entry is the newest move. Each entry holds `id`, `parentId`, and `index`. `parentId` is the parent the page had in the live tree, or null when the page stood at the root. `index` is the place it had among that parent's children before the move. The title is not stored. It is read from `meta.title`. A file whose version is not 1, or whose entries are not this shape, is treated as absence. When a trash file is next written, that invalid file is kept under the name `trash.invalid.json`.

Move to trash takes the named page and every page nested under it. It shows no dialog. One move is one block at the front of `entries`: the named page first, then the nested pages in the order a walk of the tree meets them, a page before its children and siblings in their sidebar order. The move rewrites `sidebar.json` and `trash.json`. It does not write `meta.json` or `body.json`, and the move itself does not change `updated`. Before the rewrite, the window writes any body or title still waiting for those pages. The window then drops the visits of the moved pages. A tab that has no visits left closes. The moved pages can be opened again from the trash list.

Listing the tree drops a trash entry whose id names no node, then an entry whose id `sidebar.json` also contains, then a repeated id after the first that remains. If any entry was dropped, the listing writes `trash.json`. The ids that remain are marked already recorded, so reconcile does not append them at the root. The mark does not strip an id out of the sidebar. An id that is in both files stays in the sidebar, at the first place reconcile already keeps.

Put back returns one page. The sidebar node it writes has an empty child list, so a page that is still in the trash stays there, including a page that was nested under the page being returned. A page that is already in the live tree is left where it stands. The root is the former parent when `parentId` is null. When that parent is still in the live tree, the page is inserted under it at the stored index, among the children the parent has now, and an index past the last child places the page after the last. When the former parent is in the trash, or the former parent is gone, the page is placed at the end of the root. A parent is gone when it is not in the live tree and not in the trash. Put back rewrites `sidebar.json` only, as a move does, and it does not change `updated`. The listing that follows finds the id in both files, keeps it in the sidebar, and drops it from the trash.

Empty trash, and permanent delete of one listed page, each open an informing dialog before anything is removed. Escape, a press on the veil, and the control labelled Close only close the dialog. They do not delete. The confirm control is the only control that deletes. Permanent delete removes the directory of each page it names and leaves `sidebar.json` unchanged. Other trash rows stay. The window discards a body or title still waiting for a page it is about to delete, and it does not write that edit. After the directories are gone, the listing drops those ids from the trash because they name no node.

The bottom of the sidebar is a bar outside the scroll. Its left region is the word Library, and a press on it does nothing. Its right region is the button Trash. A press on Trash opens one tab titled Trash, or activates that tab when it is already open. The tab is not a node, and nothing about it is written into the folder. Closing the tab leaves the trash as it is. The list follows `entries`. A row shows `meta.title`, or Untitled when that title is empty or cannot be read. Each row offers Put back and Delete permanently. The list offers Empty trash. When the trash has no pages, Empty trash does nothing and opens no dialog.

A page opened from the list stays editable. The title field and the body stay writable. While that page is in the trash, the folio draws a warning above the scrolling page. The warning says that the page is in the trash and carries Put back, and that control is the same put back as the row. The warning is the Callout of kind warning taken from the guide, and the dialog is the Pop taken from the guide. In the page tree, the menu item is Move to trash.
