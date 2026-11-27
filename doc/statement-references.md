# Statement references

A reference points at a statement by its id. The number, the kind, and the name are drawn from the notebook, and they are not stored on the reference.

## What was built

The rules are the aliases paragraph, the head-panel paragraph, and the id paragraph at the end of `## Statements` in `stage.md`, the Reference row in `## The slash menu`, and the whole of `## References`.

A statement stores `aliases`, a list of strings. An empty list is omitted by `storedJSON` in `src/engines/tiptap/schema/stored.ts` and by the HTML of the node in `src/blocks/statement/index.ts`. `upgradeStatements` in `src/engines/tiptap/statement/index.ts` keeps a list that is not empty.

The head panel is `src/engines/tiptap/statement/panel.tsx`. A click on the head, and Enter on a selected statement, open it. The click does not move the caret into the name. The aliases are the `Tags` field from the `phereclus` package. A comma commits the word being typed, and pressing a committed word removes it. Leaving the field commits a word that has not yet been committed, trims each alias, drops an empty one, and keeps the first of a repeated one. That write is one undo step, and an unchanged field writes nothing. Enter while an input method is composing does not leave the field, and a comma while it is composing does not commit. Copy reference places a `statementRef` in the full form on the clipboard, as HTML and as the text of that form.

A move keeps the id. A paste whose id is still held by the open document, or by the published index, draws a new id. The rule is `transformPasted` in `src/blocks/statement/guard.ts`. A drag that sets `view.dragging.move` keeps every id.

A reference is the inline node `statementRef`, defined in `src/blocks/statement/reference.ts`. It stores `target` and `form`. The form is `full`, `number`, or `name`. The full form is the kind word and the spelled number, as the head draws them. The number form is the spelled number, and an empty numeral falls back to the full form. The name form is the name, and an empty name falls back to the full form. A missing target is drawn as `??` in `--color-text-negative`. The drawing follows the published index. A node decoration carries the label, so a new numeral repaints the reference without editing the document.

A click calls `onOpenStatement`. Command-click passes `new-tab`. The window's decision is `statementDestination` in `app/renderer/open-statement.ts`, and `openStatement` in `app/renderer/shell.tsx` shows the page when the current tab does not already show it. The editor then selects the statement and scrolls it into the reading. `reveal` is kept only while the address is that page.

Enter on a selected reference opens a menu of the three forms. Choosing a form closes the history group first, so the change is its own undo step. Backspace on that selection deletes the reference.

An `@` typed in a text block, at the start of the block or after a space, opens the reference menu, wherever the caret stands in the block. It does not open in code, or in a statement name, or after an inline atom. The mark is the character just before the caret, in `atRange` in `src/engines/tiptap/insert/triggers.ts`, and the range is that character alone, so the text after the caret, and the qed mark at the end of a proof, are kept. The editor calls `sync` with `typed` true only for a change that `typedChange` accepts: a change of the document that is not a paste, a drop, or an undo. A selection update cannot open a closed menu, so a caret moved after an `@` or a `/` already in the text opens nothing; it can still close an open one. The slash row Reference deletes the slash and opens the same menu. Escape leaves the `@` in the text, and leaves nothing where the slash was. The rows are filtered in `src/engines/tiptap/reference/menu.ts`. The open page comes first, the menu shows at most thirty rows, and a search that leaves nothing to choose shows one disabled row, No statements. The lab's mentions are a Mentions group of that menu. The product passes none.

A page reference is the inline node `pageRef`, defined in `src/blocks/page-ref/index.ts`. It stores `target`, a page id, and `form`, with the same three values. The ink is `notation.reference` in `settings.json`: `inherit`, which takes the color of the surrounding text, or one pigment of the scale. The folder starts on `blue`, which is not written. The editor names that pigment on its root, and `src/blocks/reference-ink.scss` paints the reference from it. A missing target keeps the negative text and the text pointer. Any other reference takes the pointer of a link. The window publishes a page index, built by `notebookPageTargets` in `app/renderer/targets.ts` from the sidebar tree and the notebook's numbering. A numbered page carries the word of its level and its spelled number. The level is `pageLevel` in `src/numbering/core.ts`, read from `schemeLevels` or `appendixLevels` at the depth of the page, and the word is `pageWord` of the style, which names the root of an appendix Appendix. Any other page carries its title alone. The index needs no body, so it is published as soon as the tree is drawn. A click calls `onOpenPage`, and `openPage` in `app/renderer/shell.tsx` shows the page. The menu adds the group Pages after Statements, filtered by `orderedPages` in `src/engines/tiptap/reference/menu.ts`. An empty group is omitted, and the disabled row No statements stands only when neither group has a row.

The preview is `ReferencePreviewHost` in `src/engines/tiptap/reference/preview.tsx`, mounted by `TiptapEditor`. A `pointerover` on a reference that has no `data-missing` starts a timer of `PREVIEW_DELAY`, 500 ms. When it fires, the host reads the target from `data-statement-ref` or `data-page-ref` and asks `previewOf`, a prop of the editor, for the document and the statement numbers. The editor reads no other page itself. `previewOf` in `app/renderer/shell.tsx` answers from the bodies the window already holds: `statementDoc` in `src/engines/tiptap/statement/index.ts` lifts the statement out of its page, and a page reference takes the whole body. The numbers are those of the book, so a preview opened from the introduction spells the same heads as the page. The lab answers for the statements of its own document. The reading inside is a second TipTap editor with `editable: false`, built by `tiptapExtensions({ nodeViews: true, caret: false })`. `caret: false` leaves out the trailing node of StarterKit, which would add an empty paragraph after the statement. That editor takes the statement index, the page index, and the ink of the editor it stands in. The panel stands inside the editor's subtree with `position: fixed`, so it keeps the voice of `[data-live-reading]`. Its width is that of a paragraph of the host reading, measured on the first `:scope > p` of the editor, with the inset and the edge of the panel; a reading with no paragraph gives thirty body steps. A narrower width would break a displayed formula where the page does not. Its height is at most twenty-four body steps or the room on the chosen side. Leaving the reference waits 200 ms before closing, so the pointer can cross into the panel. A click on a reference inside the preview opens that target and closes the preview.

The reference menu previews its lit row through `MenuPreview` in the same file, mounted by `useReferencePicker` in `src/engines/tiptap/reference/picker.tsx`. The package's `Dropdown` takes `onActiveChange`, which reports the key of the row the keys or the pointer are on, or `null` when no enabled row is lit or the menu is closed; the menu draws nothing for it. `aimOfRow` turns a key into a statement or a page, and a mention row, the disabled row, and `null` into no preview. The aim settles for `MENU_SETTLE`, 120 ms, before the reading is built, so a run of the keys does not build one reading per row. The panel finds the menu through the search field in its head: the head is a `span` with `display: contents`, and `closest("[role='menu']")` from it is the panel. The preview stands to the right of that panel, or to the left when the right is narrower than the preview and the left is wider than the right, with its top level with the panel's top. It carries `pointer-events: none`, since the dropdown closes on a press outside its own panel. A `ResizeObserver` on the panel and the preview, and scroll and resize on the window, place it again. When the room is narrower than twelve body steps it is hidden. `previewOf` is the same function the hover preview uses.

## Automated tests

`npx tsc -b --pretty false` typechecks the project.

`npm test` runs Vitest. The reference cases are:

| File | What it covers |
| --- | --- |
| `src/engines/tiptap/statement/index.test.ts` | Occurrences, aliases, the paste id rule |
| `src/engines/tiptap/reference/host.test.ts` | The three forms, `??`, the form menu and its undo, click, reveal |
| `src/engines/tiptap/reference/menu.test.ts` | The search words, the order, the cap of thirty |
| `src/engines/tiptap/insert/triggers.test.ts` | `atRange` and `slashRange`, including a formula before the mark, a mark in the middle of a block, and a mark before a qed; `typedChange` |
| `src/engines/tiptap/statement/panel.test.ts` | The alias field and the clipboard HTML |
| `app/renderer/targets.test.ts` | Book order of the index |
| `app/renderer/open-statement.test.ts` | Same page, another page, and a new tab |

`npm run test:e2e` runs the lab in Playwright. `e2e/references.spec.ts` covers the preview on hover, the forms, the menu, the `@` menu, Escape, and the slash row. The preview case rests a real pointer on a reference, checks that nothing opens after 200 ms, that the statement opens afterwards and cannot be edited, that the preview stays while the pointer is on it, and that leaving, a missing target, and Escape behave as the stage says. The trigger case types `@` and `/` before the qed of a proof and in the middle of its text, checks that choosing a row keeps the text after the caret and the qed, and that a caret moved after a slash opens nothing. The menu case types `@`, checks that the statement on the lit row is previewed beside the panel and not over it, that a lit row whose statement the lab cannot read shows no preview, and that Escape removes it. `e2e/editor.spec.ts` covers the mention row. `e2e/statements.spec.ts` covers the head panel.

`npx playwright test -c playwright.app.config.ts --grep reference` runs the Electron case "a reference follows its statement through a move, a click, a paste, and a delete". It uses a copy of `test-workspace`.

These rules have no automated test, or only a partial one. The preview of a page reference, a page row of the menu, and either preview in the Electron window have no automated test. The input method's Enter on the alias field is guarded in the component and covered for `aliasesFromField` and the key predicate, not by a composing input in the browser. A cross-page copy, as distinct from a cut, is covered in Vitest by publishing the index, not in Electron. The introduction can hold a reference, and the window passes it the page index, but no Electron test opens the introduction and clicks one.

## A manual script

`npm run app` opens `test-workspace` by itself.

1. Open Field notes, then Overview. The reference reads the same words as the head of the theorem on Axiom of Choice, a kind word and a spelled number. Rest the pointer on it. After half a second the theorem opens under it, with its head and its body. Moving the pointer into the preview keeps it open, and moving away from both closes it.
2. Select the reference with the arrow keys. Enter opens a menu of three forms, and the current form is marked. Choose the number. The reference shows the spelled number alone. One undo restores the full form.
3. Click the reference. Axiom of Choice opens in the current tab, and the theorem is selected. Back returns to Overview.
4. Command-click the reference. Axiom of Choice opens in a new tab. Back is available on that tab's history.
5. In the sidebar, drag Axiom of Choice onto Morse-Kelly Set Theory, or out of Draft. Return to Overview. The reference shows the theorem's new head.
6. On Axiom of Choice, cut the theorem and paste it onto Draft. The stored id is still `_lehy7A8RvBb9-VkIRXVr`. Copying it instead, while the original remains, draws a new id. Wait until the source page no longer shows the theorem before a cut is pasted, so the index has dropped the id.
7. Delete Draft. The window asks first and says that the page moves to the system trash. On Overview the reference reads `??`. There is no command in the window to put the page back.
8. Click the head of a theorem. The panel shows Aliases. The theorem on Axiom of Choice shows the word `choice` as its own button. Type `mean value` and a comma. That word becomes a second button, and the comma is not stored. Press Enter, then type `@mean` in a paragraph. The menu offers that theorem. Enter while a candidate is being composed does not close the field, and a comma while a candidate is being composed does not commit a word.
9. Type `@` at the start of a paragraph, or after a space, at the end of the text or in its middle, and in a proof before its square. The menu opens, and the statement or the page on the lit row stands beside it. ArrowDown changes the preview to the next row. Escape leaves the `@`. Choose Reference from the slash menu, then Escape. The slash is gone and no reference was inserted.

## Found, and not changed

While any page of the sidebar has not yet been read, `app/renderer/shell.tsx` publishes an empty index and an empty number map. Every reference then draws `??`, including a reference whose own page has been read. The stage names `??` for a statement whose page has not been read. A partial book would spell numbers the finished book does not have, so the window waits until every body has arrived. The empty index lasts only for that load.

`npm test` fails two fixture tests that read Field notes as it was first committed. `app/workspace/node-store.test.ts` expects Overview, Draft, and Notes. `app/workspace/notebook-store.test.ts` expects numbering to be off and the notebook's `updated` instant to be the committed one. On disk, Morse-Kelly Set Theory has replaced Notes, numbering is on, and `updated` has moved. The sidebar was not rewritten to satisfy those tests. `openFieldNotes` in `e2e/app-shell.spec.ts` still expects the labels `Overview`, `Draft`, and `Notes`, so those Electron tests fail for the same reason. The reference test does not use that helper.

`handleEditorKey` in `src/engines/tiptap/block/keys.ts` can still insert the first mention on Enter. The editor passes `mention: false`, so the branch does not run.

## Left for later

A figure in the preview, which needs the figures of the target page to be read. A preview opened from the keyboard. A statement of the introduction as a target. A reference across notebooks. A control in the head panel that changes the kind. A reference to a numbered formula.

For page references: a link to a page inside a comment, as a comment links a statement. A copy of a page reference from the sidebar. The introduction of the notebook as a target. Words of the levels that the settings could change, as they change the words of the statements.
