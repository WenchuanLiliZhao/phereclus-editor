/**
 * Keys of an environment.
 * Enter in an empty paragraph of the body leaves the environment, as an empty
 * list item leaves its list. The title is not edited here. The menu writes it.
 * These run after the formula continuation and before the default keymap, so
 * a continuation takes the first Enter and leaving takes the next.
 */

import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { leaveContainer } from "../empty-enter.ts";

function leaveEnvironment(editor: Editor): boolean {
  return leaveContainer(editor, { name: "environment", bodyStart: 1 });
}

export const environmentKeys = Extension.create({
  name: "environmentKeys",
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      Enter: () => leaveEnvironment(this.editor),
    };
  },
});
