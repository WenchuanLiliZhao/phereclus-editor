# Canvas figures

This note records how a canvas figure should live in the document. The editor does not yet store a figure node. The trial block and the handwritten temperature field are set aside until the frame and the drawing are taken from the `phereclus` package, or written there and then imported.

## The node

A figure is an atom named `figure`. It carries `src`, the name of the figure, and `caption`, a plain string. A later revision may replace the string with child nodes, so the caption can hold the same inline content as a paragraph. Parameters belong on the node as a nested value, not as a string of code. A parameter object can name a version, so an older figure can still be read after its inputs change.

The document does not hold the program that draws the figure. Putting that program in an attribute would make every copy of the page carry executable text, and it would make a paste into another workspace run code the reader did not choose.

## Three ways to supply the drawing

A built-in kind is a figure the editor already knows. The node stores the kind and its parameters. The editor draws it with code that ships in the application. This is the right place for a drawing that many pages share and that has a stable set of inputs.

A page-specific figure keeps its code beside the node, at `<node>/figures/<name>/`. The editor runs that code in a sandboxed iframe. The node still stores only `src` and the parameters. The workspace can hold the source under version control, and the document stays a tree of values.

Storing the source in an attribute is the remaining option, and it is the one to avoid. The document would then be both the page and a program, and a copy of the page would be a copy of the program.

## Running the page-specific figure

The iframe receives the figure's source and compiles TSX and SCSS at runtime. The compiled module is the only program the frame evaluates. It does not receive the editor's document, and it does not receive a general import of the workspace.

The frame loads the stylesheet of the `phereclus` package again, so the drawing uses the same names for color, type, and length as the page around it. The frame reports its height with a `ResizeObserver` and `postMessage`. The editor sets the height of the frame from that message, and it ignores a message whose origin is not the frame.

Pointer events inside the frame belong to the figure, so the node view stops them before they reach ProseMirror. Drag and drop are the exception: those events stay with the editor, so the drag handle can still move the block. A click inside the figure selects the node. It does not place a text selection in the caption until the caption is itself editable content.

## What the figure may import

The frame allows a short list of modules. A figure may import the style names, and it may import the paths of the MathJax glyphs when a label has to be set in the same mathematics as the page. It may not import the editor, the workspace, or a module that reads the network. A new import is an addition to that list, reviewed with the figure, rather than an open resolver.

## Safety, versions, and tests

The frame has no access to the parent origin's storage, and its scripts come only from the compiled figure. Parameters are data. A parameter that does not match the version the figure declares is shown as an error, and the previous drawing is left in place.

A test for a built-in kind loads the node, draws it, and reads a value back from the canvas. A test for a page-specific figure loads the directory, checks that the frame reports a height, and checks that a pointer event does not become a text selection in the editor. Both tests use a handwritten figure. They do not copy a drawing from another repository.
