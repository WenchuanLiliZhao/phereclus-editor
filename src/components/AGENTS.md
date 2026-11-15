# `src/components/`

This folder holds the components of the editor that the `phereclus` package does not export. A component here is a control that does not know the folder, a node, the document model, the shell, or IPC.

The guide under `design-system/site` is the design guidance. The shared components and the values are the `phereclus` package. `Button`, `Directory`, `Icon`, and `Pop` are imported from that package, and this folder does not keep a copy. `Dropdown` and `Callout` were taken from the guide and are not exported by the package. `BackForward` belongs to the editor. Their drawing may part from the guide. `CHANGES.md` records a place where the window already parts from a straight use of a component.

A component is `<name>/index.tsx` and a stylesheet module beside it, and the folder holds nothing else. One taken from the guide keeps `s.module.scss`. A sibling component is imported by its path. A value, such as the size of a control, comes from the `phereclus` package. `Dropdown` compiles `src/style/concentric.scss`, because the package ships the compiled sheet and not that Sass source.

A color takes a name from the package stylesheet. A length follows the sources in `design-system/site/src/style/AGENTS.md`. A declaration that leaves the spec carries the comment the spec rule requires. A focused element draws no outline.
