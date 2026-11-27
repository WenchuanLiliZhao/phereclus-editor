---
name: phereclus-notebook
description: Describes one notebook directory, its metadata, its sidebar, its introduction, and its pages. Use it to read the table of contents, find a page, or add a page by hand.
---

# Notebook

A notebook directory is named by its id. The workspace skill states which directories count and how an id is drawn. The directory holds `notebook.json`, `sidebar.json`, `intro.json` once the introduction has been edited, and the page directories.

## notebook.json

A new notebook is written in this shape. `created` and `updated` are UTC instants. `style` is `mathematics`; a missing style, or any other style, is read as that. A missing or ill-formed `numbering` is the default below, which does not number pages.

```json
{
  "title": "",
  "created": "2026-11-21T12:00:00.000Z",
  "updated": "2026-11-21T12:00:00.000Z",
  "style": "mathematics",
  "numbering": {
    "enabled": false,
    "scheme": "book",
    "mainFrom": null,
    "appendixFrom": null,
    "backFrom": null,
    "join": ".",
    "main": [
      { "format": "arabic", "shownBelow": true, "restarts": false },
      { "format": "arabic", "shownBelow": true, "restarts": true }
    ],
    "appendix": [
      { "format": "Alph", "shownBelow": true, "restarts": false },
      { "format": "arabic", "shownBelow": true, "restarts": true }
    ],
    "unnumbered": []
  },
  "statements": {
    "theorem": { "relation": "page" },
    "definition": { "relation": "share", "with": "theorem" },
    "axiom": { "relation": "book" },
    "notation": { "relation": "share", "with": "theorem" },
    "proposition": { "relation": "share", "with": "theorem" },
    "corollary": { "relation": "share", "with": "theorem" },
    "lemma": { "relation": "share", "with": "theorem" },
    "problem": { "relation": "share", "with": "theorem" },
    "example": { "relation": "sub" },
    "note": { "relation": "sub" },
    "remark": { "relation": "sub" },
    "postulation": { "relation": "share", "with": "theorem" },
    "solution": { "relation": "book" }
  },
  "notation": {
    "words": {
      "theorem": "Theorem",
      "definition": "Definition",
      "axiom": "Axiom",
      "notation": "Notation",
      "proposition": "Proposition",
      "corollary": "Corollary",
      "lemma": "Lemma",
      "problem": "Problem",
      "example": "Example",
      "note": "Note",
      "remark": "Remark",
      "postulation": "Postulation",
      "solution": "Solution"
    },
    "voices": {
      "theorem": "normal",
      "definition": "normal",
      "axiom": "normal",
      "notation": "normal",
      "proposition": "normal",
      "corollary": "normal",
      "lemma": "normal",
      "problem": "normal",
      "example": "normal",
      "note": "normal",
      "remark": "normal",
      "postulation": "normal",
      "solution": "normal"
    },
    "faces": {
      "proof": { "titleItalic": true, "titleBold": false, "body": "normal" },
      "paragraph": { "titleItalic": false, "titleBold": true, "body": "normal" }
    },
    "environments": [],
    "forms": [],
    "macros": [],
    "lists": { "enumerate": [{ "label": "1." }, { "label": "(a)" }, { "label": "i." }, { "label": "A." }] }
  }
}
```

`scheme` is `parts`, `book`, or `article`. Book with parts numbers a part, a chapter, and a section. A book numbers a chapter and a section. An article numbers a section. The appendix of a book with parts, and of a book, numbers a chapter and a section. The appendix of an article numbers a section. The depth is that list, and a page deeper than the list has no number. A missing `scheme`, or any other value, is read from the length of `main`: one level is an article, two is a book, and three or more is parts. Extra levels are dropped, and a missing level is the default for that name. `format` is `arabic`, `roman`, `Roman`, `alph`, or `Alph`. `mainFrom`, `appendixFrom`, and `backFrom` are a root page id, or null when main matter starts at the first root and when the appendix or the back matter is absent. `unnumbered` lists page ids that, with every page under them, have no number. `join` stands between the parts of a number. Leave `statements` and `notation` on the file. The editor does not apply them when it numbers a statement, draws a head, or expands a macro. The workspace skill states `settings.json`, which does apply. An empty `title` is shown as Untitled.

## sidebar.json

The sidebar is the table of contents. `version` is `1`. Each entry is `{ "id", "children" }`, and `children` is the same list nested under that page.

```json
{
  "version": 1,
  "items": [
    { "id": "aaaaaaaaaaaaaaaaaaaaa", "children": [
      { "id": "bbbbbbbbbbbbbbbbbbbbb", "children": [] }
    ] }
  ]
}
```

Walk `items` in order, and walk each `children` before the next sibling. The title of a page is `title` in its `meta.json`; an empty title is shown as Untitled. To find a page by title or by alias, walk the same tree and read each `meta.json`. The page skill states that file.

A page is a real directory in the notebook, not a symbolic link, whose name is an id and which holds regular `meta.json` and `body.json`. An entry that is not such a directory is left out of the tree. A page the sidebar does not name is still shown: it is read at the root, after the named pages, in the order of its id, unless a legacy `trash.json` names that id. That reading does not rewrite `sidebar.json`. A sidebar that is missing, that is not version `1`, or whose entries are not of this shape is read as an empty list, and every page is then read at the root. Write the file as JSON with a trailing newline.

## Introduction, trash, and a new page

`intro.json` is present only once the introduction has been edited. It has the same document shape as a page body. The page skill states that shape. A missing file is an empty document and is not created by reading it. The introduction has no page directory. Writing it sets `updated` on `notebook.json`. The figures skill states that a figure cannot stand in the introduction.

Deleting a page or a notebook moves that directory to the system trash, so the directory is absent here. Opening the notebook moves every directory that `trash.json` names and the sidebar does not, when it is still present, to the system trash, and then removes `trash.json`.

To add a page, draw an id as the workspace skill describes, create `<id>/` with `meta.json` and `body.json` as the page skill describes, and insert `{ "id": "<id>", "children": [] }` into `items` or into a parent's `children` at the chosen index. An index past the end appends.
