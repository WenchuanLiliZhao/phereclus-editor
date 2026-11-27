---
name: phereclus-workspace
description: Describes the files at a Phereclus workspace root, how a notebook is recognized, and how an id is drawn. Use it before reading or changing the root, the settings, or a notebook directory.
---

# Workspace

The workspace root holds `AGENTS.md`, `.phereclus/workspace.json`, `.phereclus/presets.json`, `.agents/skills/`, `.agents/rules/`, `settings.json` when the settings are not the default, and the notebook directories.

`AGENTS.md` names where the skills and the rules stand. It does not list them. The editor owns that file and may replace it. Leave `.phereclus/workspace.json` unchanged. The editor owns it.

```json
{ "version": 1, "title": "Geometry", "created": "2026-11-21T12:00:00.000Z" }
```

`version` is `1`. `title` is a string. `created` is a UTC instant with millisecond precision, ending in `Z`. A record that cannot be read leaves the workspace titled by its directory name.

`.phereclus/presets.json` records the revision of the files Phereclus owns. The editor owns it and may replace it.

```json
{ "rev": 6 }
```

`rev` is an integer. A missing file, or a file that is not this record, leaves the revision unknown.

The editor owns `.agents/skills/phereclus/` and `.agents/rules/phereclus/`, and may replace them. Each directory holds an `AGENTS.md`, and the editor owns that file. Leave those directories unchanged. A skill of the user is `.agents/skills/user/<name>/SKILL.md`, registered in `.agents/skills/user/AGENTS.md`. A rule of the user is `.agents/rules/user/<name>.md`, registered in `.agents/rules/user/AGENTS.md`. The editor writes each of those two files when it is missing and does not replace it.

## Settings

`settings.json` applies to every notebook. A missing file, a file that is not JSON, and a file that is not settings are the default, and the default is not written back. The preset marks `qed` and `qedstep` are not keys of this file. The page skill states the `qed` node.

```json
{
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

A counter is `{ "relation": "book" }`, `{ "relation": "page" }`, `{ "relation": "sub" }`, or `{ "relation": "share", "with": "<kind>" }`. `notation.words` is the word of each preset statement. `notation.voices` is the body of each preset statement, `normal` or `italic`. A missing voice is normal. A statement the workspace adds carries `body`, and a missing body is normal. `notation.environments` lists those statements, each `{ "id", "label", "description", "counter", "body" }`, and `id` is the `kind` stored on the statement. `notation.faces` is the face of Proof and of Paragraph. Each face is `titleItalic`, `titleBold`, and `body`. Proof starts with an italic title, a title that is not bold, and a normal body. Paragraph starts with a bold title in the voice of the sheet, and a normal body. A missing face is that start. `notation.forms` lists unnumbered environments added beside Proof and Paragraph, each `{ "id", "label", "description", "titleItalic", "titleBold", "body" }`. A missing face key on one of those is Proof's start. `notation.macros` lists formula commands, each `{ "name", "arguments", "definition", "description" }`: `name` is letters with no backslash, and `arguments` is an integer from 0 to 9. `notation.lists.enumerate` is the label of each ordered-list depth, and `font` (`upright`, `bold`, or `italic`) is present only when one is set. `notation.reference` is the ink of a reference: `inherit`, `red`, `orange`, `yellow`, `green`, `cyan`, `blue`, or `purple`. `inherit` takes the color of the surrounding text. A missing value, and any other value, is `blue`, and `blue` is not written. A notebook file may carry `statements` and `notation`. The notebook skill states that those keys are not applied.

## Notebooks and ids

A notebook is a real directory at this root, not a symbolic link, whose name matches the id grammar and which holds a regular `notebook.json`. Read each such file's `title` to find a notebook. An empty title is shown as Untitled. The notebook skill states the rest of the directory.

An id is 21 characters from `A-Za-z0-9_-`. Draw each character from that alphabet. Keep the draw only when it matches that grammar and no sibling directory already has that name. A notebook id is unique among the directories at this root. A page id is unique among the directories of its notebook.

The editor does not watch the disk. A change made while the editor has the notebook open is not shown until that notebook is reopened, and an open page may overwrite a file changed on disk the next time the editor saves. Before changing a file the editor has open, ask the user to close the tabs that show that notebook. After the change, the user reopens the notebook to see it.
