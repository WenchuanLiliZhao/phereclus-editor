# Canvas figures

The path of a particle is a program. Its files stand in the page directory, and a sandboxed frame runs the script the shell compiled. The circle remains a built-in drawing: the node stores its parameters, and the editor draws it. An image is still one file beside the page. The temperature field, and the trial block that once held it, stay set aside.

## The node

A figure is a block named `figure`. It carries `form` and `src`, and its one child is the `figcaption`. That caption is edited as a paragraph is edited, and it holds only inline content. An image uses `form` `image`. A program uses `form` `program`. A circle omits `form` when the page is stored, and it carries `params`. The document does not hold the program. The directory `<page>/figures/<src>/` holds it, and `src` is only the name.

## What the shell allows

The shell compiles `index.tsx` in that directory before the frame sees anything. Its default export is a React component that takes no props, and the frame mounts it. A refused import is the same as a figure that cannot be read. The source is not sent to the window.

A relative import is allowed when, after `realpath`, the file is still inside that directory. The names `react`, `react/jsx-runtime`, `react-dom`, and `react-dom/client` are allowed, and they are taken from the editor and bundled, so the frame has its own React. Any other import is refused. That includes `node:`, `fs`, a network address, the editor, and a file outside the directory. An `@use` in the stylesheets is held to the same directory.

## The frame

The window writes the compiled script, the compiled style, and the compiled values of `src/style/index.scss` into the frame. The frame is `sandbox="allow-scripts"`. It does not receive the document, the folder, or `window.workspace`. It reports its height with `postMessage`. The editor accepts that height only when the message comes from the frame itself and the height is a finite positive number.

The frame of this program takes the twelve cells of the sheet when no width is stored. A stored width is a count of cells from six to twelve in steps of one, set by dragging the right edge of the frame. Pointer events inside the frame belong to the figure. The bar beside the block moves the block. The figure is not a drag source.

A slash command that inserts a program, pasting a program directory onto another page, and a figure in an introduction are not built.
