# `src/components/`

This folder holds the pre-changes of the design system. A pre-change is a change that the `phereclus` package should carry, made here first so that it can be tried in the editor without a release. Every pre-change has an entry in `CHANGES.md`. When a developer asks for a pre-change to be raised, the entry is the brief: the change is written into the guide, the package is published, the editor is pinned to the new version, and the copy and its entry are removed.

## Judging a change

A change is a pre-change when, once raised, it would live in `design-system/site/src` and ship in `phereclus`. Judge it by what the change touches, in this order.

1. It changes a component, a form of a document, a value, or a name that `phereclus` exports. This is a pre-change. A component is changed in a copy, of kind `fork`. A value or a name is changed in `style/` here, of kind `value`.
2. It adds a component of the kind the package holds, a shared control or a form of a document, and the component knows nothing of the folder, a node, the document model, the shell, or IPC. This is a pre-change of kind `new`.
3. It arranges package parts into the editor's window, such as the shell's columns, the rows of the page tree, the tabs, or the page, or it knows the folder, a node, the document model, the shell, or IPC. This is not a pre-change. It stays in its own module, `app/renderer`, `app/workspace`, `src/blocks`, `src/store`, and so on, and it has no entry.
4. Code outside this folder works around a behaviour of a package component: it stops an event the component listens to, overrides one of its classes, or rebuilds a part the package keeps unexported. The workaround is not a pre-change, but it is evidence of one. Enter it as kind `note`, so that the question is decided when the next change is raised.
5. The harness, `src/lab`, `src/harness`, `src/index.scss`, and the TipTap block handle, is never a pre-change.

When the order leaves the case open, ask whether a page of the guide would draw the part in the same way. If it would, the change is a pre-change. If the part would have to know the editor, it is not. Where doubt remains, ask the developer, and do not decide by where the code is easier to write.

A departure from the spec is a separate question. A declaration that leaves the spec carries the comment the spec rule requires, whether or not it is a pre-change.

## Making a copy

1. Copy `design-system/site/src/components/<name>/` as it stands, without its `AGENTS.md` and `.DS_Store`, to `src/components/<name>/`. The guide is the source. Do not copy from `design-system/packages/phereclus/src`, which the build overwrites, or from `node_modules/phereclus/dist`.
2. Write the entry in `CHANGES.md` before the first edit, with the base filled in. The base is the version of `phereclus` pinned in `package.json`, the commit from `git rev-parse --short HEAD`, and a statement of whether `git status` showed the source directory as changed.
3. Rewrite the imports that leave the folder. A sibling component, such as `Icon`, and a helper the package exports, such as `defaultControlSize`, come from `phereclus`. A helper or a Sass partial that the package does not export, such as `style/concentric.scss`, is copied to `src/components/style/`, and the entry names it.
4. Keep the guide's file names, `index.tsx` and `s.module.scss`, so that a diff against the source shows only the change.
5. Open `index.tsx` of the copy with one comment: `Temporary copy of phereclus <Name>. The changes and their reasons are the entry <name> in ../CHANGES.md.`
6. Switch every import of that component in the editor to the copy in the same change. No file imports the name from `phereclus` while a copy exists, because one name has one source.

A `new` component is written here in the same form, `<name>/index.tsx` and `<name>/s.module.scss`, under the guide and the names, as if it stood in `design-system/site/src/components`.

## Keeping the record

`CHANGES.md` is the one record. An entry states the intent and the reason. It does not restate the diff, because the diff is computed from the copy and the source when the change is raised. The fields and their order are given at the head of `CHANGES.md`. An entry is updated in the same change that alters its copy.

No more than three entries of kind `fork`, `new`, or `value` are open at once. An entry of kind `note` does not count. When a fourth would open, tell the developer, and ask whether to raise the earlier ones first.

## Raising a change

Raise only when a developer asks, and only the entries named.

1. Read the entry. Run `git log <base>..HEAD -- <source>` and `git diff -- <source>` to see what the guide did after the base, and `diff -ru <source> src/components/<name>` to see what the copy changed.
2. Write the change into the source, `design-system/site/src/components/<name>` or the sheet in `design-system/site/src/style`, and restore the guide's relative imports. Where the guide changed the same lines after the base, merge by the entry's reason. Where the two cannot both hold, stop and ask the developer.
3. For a `new` component, add its name to `design-system/packages/phereclus/scripts/sync-source.mjs`, export it from `design-system/packages/phereclus/src/index.ts`, and add it to the component list of the publish skill. Where the behaviour or the drawing changed, update the review page under `design-system/site/src/page-collections/components/pages` and the section in `design-system/site/src/components/AGENTS.md`. The design spec governs that work.
4. Publish once, by `design-system/.cursor/skills/publish-phereclus/SKILL.md`.
5. In `editor/`, run `npm install phereclus@<version> --save-exact`. Switch the imports back to `phereclus`, and delete the copy, any partial copied for it, and its entry. Git keeps the history of the entry.
6. Run `npx tsc -b --noEmit`, `npm test`, `npx playwright test -c playwright.app.config.ts`, and the check the entry names. Report the version published and the entries closed.
