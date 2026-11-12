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

The dependency is a published version from the npm registry. `editor/` then installs from its own lockfile, and the installed package is the built `dist` that the registry ships. A `file:` path or a link into the design-system working tree is not that dependency. The two directories share one git repository, and the install would still reach outside `editor/` and would rebuild the package from that tree. A local path is only a temporary checkout while an unpublished change is being tried, and it is removed before the dependency is recorded.

A design component that this editor needs, and that the package does not yet provide, is written in this repository's component library, `src/components/`. It is a component of the same kind the package holds: a shared control, or a form of a document, which more than one surface of the editor may use. It is drawn under the Design Guide, `design-system/site/src/page-collections/guide`, and under the names in `design-system/site/src/style`. After it has been used, a later decision determines whether it is added to `design-system/packages`. Placing it in `src/components/` does not itself add it to the package.

A piece that is unfit for that package is encapsulated on its own. A function is of this kind. So is a design component that only this editor should contain, one that knows the folder, the node, the document model, or the shell. The piece has its own module and a small public surface. It stays out of `src/components/`, and it stays out of `design-system/packages`. Opening a folder, assigning a node id, the document model, and the Electron shell are pieces of this kind. Each takes the module of that job. `src/store`, `src/blocks`, `src/syntax`, and the shell, once it exists, are modules of this kind already.

The three cases cover every new piece. A part that the package already exports is assembled from the package. A design component the package lacks, of the kind the package holds, goes into `src/components/`. A function, or a design component that belongs only to this editor, is encapsulated as its own module.

## What stays in use while the shell is built

`npm run dev` starts the Vite harness. `npm test` runs Vitest. The block components and the harness remain the check on the document. Samples committed in this repository stay hand-written. `AGENTS.md` states the commands and the fixture rule.
