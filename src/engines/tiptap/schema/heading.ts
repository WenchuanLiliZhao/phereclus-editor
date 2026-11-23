/**
 * The heading of the reading.
 * The title of the page stands in the opening, so the reading keeps one heading,
 * the subsection. A line that begins with one hash or with two becomes that heading.
 */

import { Heading } from "@tiptap/extension-heading";
import { textblockTypeInputRule } from "@tiptap/core";

export const Subsection = Heading.extend({
  addInputRules() {
    return [
      ...(this.parent?.() ?? []),
      textblockTypeInputRule({
        find: /^#\s$/,
        type: this.type,
        getAttributes: { level: 2 },
      }),
    ];
  },
}).configure({ levels: [2] });
