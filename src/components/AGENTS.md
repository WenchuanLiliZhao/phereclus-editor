# `src/components/`

This folder holds the design components of the editor. A component here is a control that does not know the folder, a node, the document model, the shell, or IPC.

`Button`, `ButtonGroup`, `Directory`, `Dropdown`, `Icon`, `List`, `ListRow`, `Pop`, `Search`, and `Tags` live in this folder. `Callout`, `BackForward`, `tab-row`, and `shelf` are design components of the editor. Their drawing belongs to the editor. `tab-row` draws the row of pages open in the window. It does not know the folder, a node, the document, the shell, or IPC. The session that owns those tabs stays in `app/renderer`. `shelf` draws a shelf of covers. A cover may carry an actions menu. It does not know the folder, a node, a notebook, the document, the shell, or IPC. A flat list of pages that is not carried is `List`, and its row is a `ListRow`. A list the reader reorders or nests is `Directory`, and its rows are `ListRow` as well. A column beside the page is a `Pane`, and its groups are `PaneGroup`. `Pane` and `PaneGroup` live in `src/combinations/basic-layout`. `CHANGES.md` records a place where the window already parts from a straight use of a component.

A component folder holds `index.tsx`. It may also hold a stylesheet module, a helper, and a subfolder. `figure/subcomponent/` and `readout/length.ts` are such files. A stylesheet module is named `s.module.scss`. A sibling component is imported by its path. A value, such as the size of a control, comes from `src/style/`.

A color takes a name from `src/style/`. A length follows the values in `src/style/`. A focused element draws no outline.
