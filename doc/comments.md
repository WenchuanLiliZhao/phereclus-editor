# Comments

A block stores a comment, and the editor draws it. The rules are `## Comments` in `stage.md`, and the Comment row in `## The slash menu`.

## Left for later

Exporting a page to TeX writes each comment as `% ` lines above the block's environment, and rewrites `@statement-<id>` as the label that export gives that statement.

The header of a Lean file points its back link at the id of the statement, in place of a TeX label.

The source field does not yet open the reference menu at an at sign. A pasted reference is the way a statement link enters the comment.

An author's remark that needs paragraphs of its own, with bars and block formulas, is a block in the document, not a comment. A remark on a stretch of text, rather than on a whole block, is a mark across that stretch. Neither is built.

Cutting a block and pasting it copies the comment, and so copies a `mk-tex:link` line. A later check can find a Lean file named by more than one block.
