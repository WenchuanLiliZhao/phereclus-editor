---
name: phereclus-page
description: Describes one page directory, its metadata, and the document the editor accepts. Use it to read or change a page, including its statements, lists, formulas, and comments.
---

# Page

A page is the directory `<notebook-id>/<page-id>/`. The notebook skill states how the directory is listed and how a page is added. The directory holds `meta.json` and `body.json`.

## meta.json

```json
{
  "title": "Figures",
  "aliases": [],
  "brief": "",
  "deck": "An image kept with the page, and a path drawn on a canvas across the twelve cells.",
  "created": "2026-11-21T12:00:00.000Z",
  "updated": "2026-11-21T12:28:14.183Z"
}
```

`title` and `aliases` are required. `aliases` is an array of strings. A missing `brief` or `deck` is empty. A deck is plain text, or one paragraph of inline content when it holds a mark or an inline node. An empty deck is `""`. `created` and `updated` are UTC instants with millisecond digits, ending in `Z`. An empty `title` is shown as Untitled. When the body changes, set `updated` to the current instant in that form.

## body.json

`version` is the number `1`. Any other value is refused. `doc.type` is `doc`, and `content` is one or more blocks. A new page is one empty paragraph. A stored node omits an attribute whose value is the empty default named below.

```json
{
  "version": 1,
  "doc": {
    "type": "doc",
    "content": [
      {
        "type": "blockMath",
        "attrs": {
          "latex": "\\int_a^b f(x)\\,dx"
        }
      }
    ]
  }
}
```

The node names and attributes the schema accepts:

| Node | Content and attributes |
| --- | --- |
| `paragraph` | Inline content. `opens` is stored only when true, and then the paragraph is indented. `continues` is stored only when true, in force only after a preceding block, and then the paragraph is not indented. `comments`. |
| `heading` | Text. `level` is `2`. `comments`. |
| `text` | `text`, and marks. |
| `bulletList` | One or more `listItem`. `comments`. |
| `orderedList` | One or more `listItem`. `start` (integer, default `1`), `type` (null unless set), `label` (a template, omitted when unset), `font` (`upright`, `bold`, or `italic`, omitted when unset), `resume` (stored only when true). `comments`. |
| `listItem` | A paragraph, then further blocks. `label` replaces that item's mark and is omitted when unset. `comments`. |
| `taskList` | One or more `taskItem`. `comments`. |
| `taskItem` | A paragraph, then further blocks. `checked` (boolean, default false). `comments`. |
| `blockquote` | Blocks. `comments`. |
| `horizontalRule` | No content. `comments`. |
| `hardBreak` | Inline, no attributes. |
| `blockMath` | No content. `latex` is the TeX source. `comments`. |
| `inlineMath` | Inline, no content. `latex` is the TeX source. |
| `statement` | `statementName`, then one or more of `paragraph`, `blockMath`, `figure`, `bulletList`, `orderedList`, `taskList`, `table`, `codeBlock`, `blockquote`. `kind` (`theorem`, `definition`, `axiom`, `notation`, `proposition`, `corollary`, `lemma`, `problem`, `example`, `note`, `remark`, `postulation`, `solution`, or an added statement), `id`, `aliases` (omitted when empty). A direct child of `doc`. `comments`. |
| `statementName` | `text` and `inlineMath`, and no marks. |
| `statementRef` | Inline, no content. `target` is a statement id. `form` is `full`, `number`, or `name`; `full` is the default and may be omitted. |
| `pageRef` | Inline, no content. `target` is the id of a page of the same notebook. `form` is `full`, `number`, or `name`; `full` is the default and may be omitted. The full form of a numbered page reads as its level and its number, such as Chapter 3, and the full form of any other page is its title. The number and the title are not stored. |
| `environment` | `environmentHead`, then the same blocks as a statement body. `kind` is `proof`, `paragraph`, or an added form. A direct child of `doc`. `comments`. A proof draws an open square at the end of its last paragraph, or on a line of its own when that block is not a paragraph. The square is not stored. |
| `environmentHead` | `text` and `inlineMath`, and no marks. |
| `footnote` | Inline, no content. `text` is the note. The number is not stored. It may stand where an inline formula may stand, except in a statement name and an environment head. |
| `figure` | No content. The figures skill states `form`, `src`, `caption`, `kind`, `params`, and `width`. `comments`. |
| `table` | One or more `tableRow`. `comments`. |
| `tableRow` | `tableCell` or `tableHeader`. |
| `tableCell`, `tableHeader` | Blocks. `colspan` and `rowspan` default to `1`, and a default is omitted. `colwidth` is an array of pixel widths, omitted when null. `align` is `left`, `center`, or `right`, and it is omitted when unset. |
| `codeBlock` | Text. `language` is a string or null. `comments`. |
| `mention` | Inline, no content. `id` is the whole token. |

The slash row Table inserts three columns and three rows where a quotation may stand. The first row is `tableHeader`, and every cell holds one empty paragraph. The menu on a cell inserts a row above or below, inserts a column to the left or the right, deletes the rows or the columns of the selection, merges a rectangular selection, splits a cell that spans, or deletes the table. Tab in the last cell appends a row. A header in the rows at the top whose cells are all `tableHeader` is a column header, and the reading draws one rule under those rows.

`comments` is an array of strings, in the order written, and an empty list is omitted. It may stand on `statement`, `environment`, `paragraph`, `heading`, `blockMath`, `figure`, `bulletList`, `orderedList`, `taskList`, `listItem`, `taskItem`, `table`, `codeBlock`, `blockquote`, and `horizontalRule`. Put the comments of a paragraph that is the whole of a list item on that `listItem`.

Marks, with no attributes unless named: `bold`, `italic`, `strike`, `code`, `underline`, and `link`. A link stores `href`, `target`, `rel`, `class`, and `title`.

```json
{ "type": "link", "attrs": { "href": "https://example.com", "target": "_blank", "rel": "noopener noreferrer nofollow", "class": null, "title": null } }
```

An ordered-list `label` is a template. The depth defaults live in `settings.json`. The workspace skill states that file. `resume` continues the previous ordered list of the same depth and the same template.

Keep the document valid for this schema. A statement `id` is unique among the statements of the notebook. Draw it with the id grammar the workspace skill states. An empty `id` is left empty.

The editor watches the disk. A change to an open page is shown. A write that has not reached the disk is dropped when that file has changed. The workspace skill states the same for the rest of the folder.
