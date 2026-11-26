# Tables

The body is a TipTap document. A table is stored as the tree ProseMirror already uses, so the document can keep what a Markdown table could not.

## What the editor does

The slash row Table inserts three columns and three rows where a quotation may stand. The first row is `tableHeader`. Every cell holds one empty paragraph, and the caret stands in the first cell. A cell's content is `block+`, so Enter stays in the cell and adds a block.

Tab moves to the next cell. In the cell that covers the last crossing, Tab appends a row and moves into it. Shift-Tab moves to the previous cell, and in the first cell it changes nothing. A span is one stop, not one stop for each crossing it covers.

While the reading holds the caret in a table, a small button with a downward chevron, named Cell options, stands at the end of the cell's text and at the middle of its first line. For a selection of several cells it stands on the cell at the top and the end of that rectangle. A press of the right button in a cell opens the same menu at the pointer and first moves the caret into that cell when the selection is elsewhere. The context-menu key, and Shift-F10, open it at the button. After a choice the caret returns to the table.

The menu is four groups: Insert row above, Insert row below, and Delete row; Insert column left, Insert column right, and Delete column; Merge cells and Split cell; and Delete table. A row that the selection cannot run stays in its place and is disabled. When an inserted row or column passes through a cell that spans, the span grows and no second cell is added in the covered strip. Delete row removes the rows the selection covers, and for a caret that is its own row. It is disabled when it would remove every row. Delete column is the same for the columns. Backspace on a selection of every cell also deletes the table.

Merge cells requires a rectangular selection of at least two cells, with no cell crossing the rectangle. The top-left cell remains, keeps its type, and takes the rectangle as its span. The content of the other cells is appended in reading order. An empty cell contributes nothing. Split cell turns one spanned cell back into a unit at every crossing it covered. The content stays in the top-left unit, and the new units are empty and of the same type.

## The drawing

The table is the table of the guide's Markup page. It draws no vertical rule and no ground on its rows, and one rule under the head parts the head from the body. The head is the rows at the top whose cells are all `tableHeader`. Its cells are set at the caption step in the sans and in the secondary ink, and a header that ends the head stands on the foot of the head. The body cells are the reading. The words of the first and the last column begin and end where the reading does. The table keeps to the nine cells, because the column of the notes holds the comments beside it.

A header in the head that stands above another row of the head draws a rule under its own words, trimmed to them, so the reader sees which columns it names. The guide draws only the rule at the foot of the head, so this rule departs from it.

While the caret is in a table, the inner edges of that table are drawn as dashed hairlines, so that an empty cell and the reach of a merged cell can be seen. The outer edge is not drawn. Outside the table being edited the same edges are clear, and the cells do not move when the guides appear.

The decorations of the table mark where each cell stands in its grid: its first and its last column, its last row, and for a header its `scope` and its rule. A cell under a span is not the first child of its row, so the drawing reads these marks and not the order of the cells. A header in the head is `scope="col"`, and any other header is `scope="row"`. The document stores none of these marks.

The table plugin normalizes the grid on each transaction, including a paste. The editor does not call `fixTables` as a command. A default `colspan`, `rowspan`, `colwidth`, or `align` is omitted when the editor writes the cell.

## A header down the side

A table whose first column labels several rows is a column of `tableHeader` cells. Where one label covers more than one row, that header cell sets `rowspan` to the number of rows it covers, and the rows beneath it do not repeat the cell. The cells to the right remain `tableCell`. For two rows under one label, the first row holds the header with `rowspan` \(2\) and its data cells, and the second row holds only the data cells.

## What is still to be built

Column width is the `colwidth` attribute already defined on a cell. A drag on the boundary would write that array. This pass does not. A command that marks the first row or the first column as a header, and clears either mark, is not built. The cells would change between `tableCell` and `tableHeader` and would not move.

A header that spans several rows does not receive `scope="rowgroup"`. The document cannot tell a group of rows from the rows beside a label, so the view writes `scope="row"`.

Cell background, sorting, charts, a numbered column, a size picker, and dragging a row or a column to reorder them are not built. A nested table is legal in the schema, because a cell holds blocks, and the slash row offers Table inside a cell. Nothing else is done for nesting.

## Tests

A command test merges a rectangle, checks the stored span and the appended text, and splits the cell again. It also grows a span by inserting a column or a row through it, deletes the row and the column of a caret, refuses to delete every row, and pastes HTML that keeps a span and a header outside the first row. A drawing test reads the marks of a head of two rows and of a cell under a span, and the mark of the table being edited.
