# Comments

A block stores a list of comments, and the editor draws them. The rules are `## Comments` in `stage.md`, and the Add Comment row in `## The slash menu`.

## Left for later

Exporting a page to TeX writes each comment as `% ` lines above the block's environment, and rewrites `@statement-<id>` as the label that export gives that statement.

The source field does not yet open the reference menu at an at sign. A pasted reference is the way a statement link enters the comment.

An author's remark that needs paragraphs of its own, with bars and block formulas, is a block in the document, not a comment. A remark on a stretch of text, rather than on a whole block, is a mark across that stretch. Neither is built. A numbered footnote is a different mark: one index in the line, and the text in the same column as a comment. That footnote is the node `footnote`, and `## Footnotes` in `stage.md` states it.

A comment has no id of its own yet, so nothing can link to one comment, and nothing can keep that comment chosen across an undo that reorders the list.

Comments carry no author, no date, no reply, and no resolved state.
