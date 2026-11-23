---
name: phereclus-figures
description: Describes where a figure's files live and how a figure node names an image, a program, or the built-in circle. Use it when adding or changing a figure.
---

# Figures

A figure's files belong to the page that holds the node: `<notebook-id>/<page-id>/figures/<src>/`. `<src>` is an id of the grammar the workspace skill states, unique among that page's figure directories. The node stores that name in `src`. `figures/<src>` is a real directory, not a symbolic link.

An image:

```json
{ "type": "figure", "attrs": { "form": "image", "src": "<src>" }, "content": [{ "type": "figcaption", "content": [{ "type": "text", "text": "A right angle in the plane." }] }] }
```

The directory holds exactly one regular file whose extension is `.svg`, `.png`, `.jpg`, `.jpeg`, `.gif`, or `.webp`. The extension is compared without regard to case. A symbolic link is not that file. Any other count of image files leaves the figure unread, and so does a file larger than 8 MiB (\(8 \times 1024 \times 1024\) bytes).

A program:

```json
{ "type": "figure", "attrs": { "form": "program", "src": "<src>" }, "content": [{ "type": "figcaption", "content": [{ "type": "text", "text": "The path of a charged particle." }] }] }
```

The directory holds `index.tsx`. Its default export is a React component that takes no props. The editor mounts that export. Other `.ts`, `.tsx`, `.js`, `.scss`, `.module.scss`, and `.css` files beside it may be imported by a relative path. An import with no extension resolves to `.tsx`, then `.ts`, then `.js`. A relative import is kept only when the file is still inside that directory. The allowed bare imports are `react`, `react/jsx-runtime`, `react-dom`, and `react-dom/client`. Any other import is refused, including `node:`, `fs`, a network address, and a file outside the directory. An `@use` that leaves the directory is refused. Class names in a `.module.scss` file are kept as written. A page that holds both an image and a program stores them as siblings, the image as one file such as `plate.svg`, and the program as `index.tsx` with the modules it imports:

```text
<page-id>/figures/<image-src>/plate.svg
<page-id>/figures/<program-src>/index.tsx
<page-id>/figures/<program-src>/s.module.scss
```

The frame is a sandboxed iframe with `allow-scripts`. It does not receive the document, the folder, or `window.workspace`. It reports its own height, and the editor accepts that height only from the frame itself and only when the height is a finite positive number. The frame is given the Phereclus stylesheet, so the custom properties of that sheet are available, including the colors, `--article-pad`, `--scale-body`, and the font families. A program with no `width` takes the twelve cells of the sheet. An image and a circle with no `width` take the nine cells of the reading. `width`, when stored, is a count of cells from six to twelve in steps of one. It is omitted when it is absent or when it is the count that form already takes, so a program left at twelve cells and an image left at nine are stored without it. Dragging the right edge of the frame sets the count. While the pointer is down, a dashed line stands at each of those counts. Pointer events inside the frame belong to the figure. The bar beside the block moves the figure.

A circle has no files. When the page is stored, `form` is omitted for the built-in figure, `kind` is omitted when it is `circle` or empty, `src` is omitted when it is empty, `params` is omitted when it has no keys, and `width` is omitted when it is the nine cells a circle already takes. The caption is the child `figcaption`, and an empty caption is `{ "type": "figcaption" }`. A stored circle is therefore:

```json
{ "type": "figure", "attrs": { "params": { "version": 1, "turns": 0.125 } }, "content": [{ "type": "figcaption", "content": [{ "type": "text", "text": "A point on the circle." }] }] }
```

`version`, when present, is `1`. A missing `version` is accepted. A missing `turns` is \(0.125\). Any other version, or a `turns` that is not a finite number, is not drawn. A missing `form` is read as the built-in figure, and a missing `kind` is read as `circle`.

A figure that cannot be drawn, an image whose file is missing, and a program the shell refuses show the words "This figure cannot be read."

The slash menu inserts only the circle. A figure cannot stand in a notebook introduction, because `intro.json` has no directory. Copying a figure to another page means copying its directory under that page's `figures/` as well, and giving the node on that page the same `src`.
