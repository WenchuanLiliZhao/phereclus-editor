# Current stage

The aim of this stage is a usable Electron editor. A person opens a local folder in it and edits the nodes that folder holds. The work is carried forward in steps. Until the shell can host the editor, the Vite application and its verification harness remain the place where the document model and the blocks are checked. The lab pages remain that check. The product this stage builds is the application that opens a folder.

## Opening a folder

The product opens one local folder. The Electron shell is what opens it. A node in that folder is a directory. The name of the directory is the node's unique id, and the Markdown of the node is `body.md` in that directory.

The id is assigned in the way pm-all-in-one assigns the id of a node. The rule is kept in `app/electron/core/identity` of that repository. `dir-id.ts` gives the grammar, and `allocateEntityId` in `ids.ts` draws the token when a node is created. The id is an opaque `nanoid` of length 21, from the alphabet `A-Za-z0-9_-`. The directory receives that name at creation, and the name stays. The draw is checked against the directories already beside it, so the name is unique among its siblings. The entropy of the draw is what makes a collision rare.

Opening the folder reads each id from the directory name. Creation is the moment an id is assigned.

This repository keeps the rule in its own code and does not import that module. `src/mentions.ts` already holds the grammar of the token, copied from `dir-id.ts` and from `links.ts`. The draw used at creation lives with the code that creates a node.

In the harness, `DocStore` still addresses a sample by the id that store already uses, a file name or a path. The product addresses a node by the directory name.

## Where a piece of the interface goes

The package in `design-system/packages` is `phereclus`. It holds the values, the forms of a document, and the components more than one page uses. Where a part of this editor can be assembled from that package, it is assembled from the public exports. The editor imports `phereclus`, and it supplies the peers the package declares when a screen uses them. The source of the package stays in the design-system repository.

The dependency is a published version from the npm registry. `editor/` then installs from its own lockfile, and the installed package is the built `dist` that the registry ships. A `file:` path or a link into the design-system working tree is not that dependency. The two directories share one git repository, and the install would still reach outside `editor/` and would rebuild the package from that tree.

A change that the package should carry is not published while it is being tried. It is made first in this repository's component library, `src/components/`, which holds the changes made in advance of the design system. Such a change is a pre-change. It is one of three kinds: a component the package does not yet provide, of the kind the package holds; a temporary copy of a component the package already exports, changed for this editor; or a value or a name of the style, changed ahead of the package. Every pre-change is entered in `src/components/CHANGES.md`, with the version it starts from, the reason, what differs, and the check that proves it. A copy is the one place where the source of the package appears in this repository, and it is removed when the change is raised. A pre-change is drawn under the Design Guide, `design-system/site/src/page-collections/guide`, and under the names in `design-system/site/src/style`. Placing it in `src/components/` does not add it to the package.

The change is raised when a developer asks for it, and not before. The pre-change is then written into the guide, which is the source of the package, the package is published once, the editor is pinned to the new version, and the copy and its entry are removed. `src/components/AGENTS.md` states how a change is judged to be a pre-change, how a copy is made, the form of an entry, and the steps of raising.

A piece that is unfit for that package is encapsulated on its own. A function is of this kind. So is a design component that only this editor should contain, one that knows the folder, the node, the document model, or the shell. The piece has its own module and a small public surface. It stays out of `src/components/`, and it stays out of `design-system/packages`. Opening a folder, assigning a node id, the document model, and the Electron shell are pieces of this kind. Each takes the module of that job. `src/store`, `src/blocks`, `src/syntax`, and the shell, once it exists, are modules of this kind already.

The three cases cover every new piece. A part that the package already exports is assembled from the package. A pre-change, whether a component the package lacks, a changed copy of one it exports, or a changed value, goes into `src/components/` and into its record. A function, or a design component that belongs only to this editor, is encapsulated as its own module.

## Styles

The editor writes its styles in SCSS, as the design system does. The styles of a component are a CSS module beside it, `<name>.module.scss`, and a copy taken from the guide keeps the guide's `s.module.scss`, so that its difference from the source stays readable. A global sheet holds only the root of the document, the reset of focus, and a class that a library sets on an element this editor does not render. A color takes a name, and a length takes one of the sources the design system lists in `design-system/site/src/style/AGENTS.md`. A declaration that leaves the spec carries a comment that says so.

## What stays in use while the shell is built

`npm run dev` starts the Vite harness. `npm test` runs Vitest. The block components and the harness remain the check on the document. Samples committed in this repository stay hand-written. `AGENTS.md` states the commands and the fixture rule.

## The product window

The product window has two columns. The left column is the tree of pages. The right column is the open page, and the top of that column is the row of pages open in this window. That row is not written into the folder.

A child page is a directory inside its parent. `order.json` in a directory, and in the opened folder, lists the ids of those children in the order they are shown. It does not record a parent. A child that is on disk and absent from the list is shown after the listed ids, in the code-unit order of the id.
