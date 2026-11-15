# Tables

The body is a TipTap document. A table is stored as the tree ProseMirror already uses, so the document can keep what a Markdown table could not.

## What the JSON already keeps

A cell may set `colspan` and `rowspan`. A header cell, `tableHeader`, may stand in any column and in any row, including a body row. A cell's content is `block+`, so a cell may hold more than one paragraph, a list, or a block of mathematics such as \(a_{ij}\). The earlier Markdown serializer dropped a span, moved a header back to the first row, and flattened a cell to a single line. Those limits ended when the body stopped being Markdown. The editor does not yet offer the commands that create those shapes. It only keeps them once they are in the tree.

## What is still to be built

The selection of cells is the first piece. From that selection the editor can merge the chosen rectangle into one cell, or split a cell that already spans. The same selection is how a person adds or removes a row or a column.

A command should be able to mark the first row as a header row, and the first column as a header column, and to clear either mark. The cells change between `tableCell` and `tableHeader`. They do not move.

Column width is the `colwidth` attribute already defined on a cell. A drag on the boundary writes that array. The stored value is a list of pixel widths, one for each column the cell covers.

`fixTables` is the normalization ProseMirror provides. The editor should run it when a table is created, when a span changes, and when HTML is pasted, so a missing cell is filled and a span that runs past the row is cut back. Pasted HTML should come back out as the same tree: a round trip through the clipboard must not drop `colspan`, `rowspan`, or a header that is not in the first row.

## A header down the side

A table whose first column labels several rows is a column of `tableHeader` cells. Where one label covers more than one row, that header cell sets `rowspan` to the number of rows it covers, and the rows beneath it do not repeat the cell. The cells to the right remain `tableCell`. For two rows under one label, the first row holds the header with `rowspan` \(2\) and its data cells, and the second row holds only the data cells.

## Accessibility

A header cell should say which direction it labels. `scope="col"` marks a header for the column, and `scope="row"` marks a header for the row. A header that spans several rows uses `scope="rowgroup"` when the cells it covers are a group, and `scope="row"` when they are simply the rows beside it. The attribute is written on the element the view renders. It is derived from the cell's type and its span, so the document does not have to store a second copy of the same fact.

## Edges

Adjacent cells share one edge. The guide's rule for edges is that two neighbors draw the line once, rather than each drawing a line of its own. A table follows that rule: the line between two cells is one stroke, and the outer boundary is the table's own. A cell does not add a second stroke on the side it shares.

## Tests

A fixture table should round-trip through `getJSON()` with its spans, its header cells, and a cell that holds two blocks. A paste of HTML with `colspan`, `rowspan`, and a header in the first column should produce that same tree. A command test should merge two cells, split them again, add a row, and remove it, and the document after each command should satisfy the schema. The shared edge can be checked by reading the computed border of two neighboring cells and confirming that the shared side is drawn on only one of them.
