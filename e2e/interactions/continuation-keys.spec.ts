import { bullets, interaction, p, page, theorem } from "./table.ts";

const continued = {
  type: "paragraph",
  attrs: { continues: true },
  content: [{ type: "text", text: "After" }],
};

interaction({
  name: "Backspace and Enter at the start of a paragraph after a block",
  cite: "mathematics: Backspace at the start of a paragraph after a list sets continues, and Enter at the start of a continuation clears it",
  rows: [
    {
      name: "Backspace at the start of a paragraph after a list sets continues",
      doc: page(bullets([p("Item")]), p("After")),
      caret: { text: "After", at: "start" },
      steps: [
        { press: "Backspace" },
        { doc: page(bullets([p("Item")]), continued) },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: [],
            offset: 0,
            text: "After",
          },
        },
        { type: "x" },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: [],
            offset: 1,
            text: "xAfter",
          },
        },
      ],
    },
    {
      name: "Enter at the start of a continuation clears continues",
      doc: page(bullets([p("Item")]), continued),
      caret: { text: "After", at: "start" },
      steps: [
        { press: "Enter" },
        { doc: page(bullets([p("Item")]), p("After")), exact: true },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: [],
            offset: 0,
            text: "After",
          },
        },
        { type: "x" },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: [],
            offset: 1,
            text: "xAfter",
          },
        },
      ],
    },
    {
      name: "Undo after Backspace at the start of a paragraph after a list clears continues",
      doc: page(bullets([p("Item")]), p("After")),
      caret: { text: "After", at: "start" },
      steps: [
        { press: "Backspace" },
        { doc: page(bullets([p("Item")]), continued) },
        { press: "ControlOrMeta+z" },
        { doc: page(bullets([p("Item")]), p("After")), exact: true },
      ],
    },
    {
      name: "Backspace at the start of a paragraph after a statement sets continues",
      doc: page(theorem("Name", p("Body")), p("After")),
      caret: { text: "After", at: "start" },
      steps: [
        { press: "Backspace" },
        { doc: page(theorem("Name", p("Body")), continued) },
      ],
    },
  ],
});
