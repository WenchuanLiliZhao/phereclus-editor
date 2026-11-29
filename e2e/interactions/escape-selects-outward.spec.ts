import { bullets, interaction, p, page, theorem } from "./table.ts";

interaction({
  name: "Escape selects outward",
  cite: "statements: Escape selects the block that holds the caret, then the block that holds that one; at the top it lets go and returns the caret to its start",
  rows: [
    {
      name: "Escape in a paragraph selects it, and Escape again returns the caret to its start",
      doc: page(p("Above"), p("Middle"), p("Below")),
      caret: { text: "Middle", at: 3 },
      steps: [
        { press: "Escape" },
        { expect: { kind: "node", node: "paragraph" } },
        { press: "Escape" },
        { expect: { kind: "text", parent: "paragraph", within: [], offset: 0, text: "Middle" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: [], text: "xMiddle" } },
      ],
    },
    {
      name: "a third Escape in a paragraph selects it again",
      doc: page(p("Above"), p("Middle"), p("Below")),
      caret: { text: "Middle", at: 3 },
      steps: [
        { press: "Escape" },
        { press: "Escape" },
        { press: "Escape" },
        { expect: { kind: "node", node: "paragraph" } },
      ],
    },
    {
      name: "Escape in a statement selects the paragraph, then the statement, then the start of the body",
      doc: page(p("Above"), theorem("Name", p("Body"), p("Second")), p("Below")),
      caret: { text: "Second", at: 2 },
      steps: [
        { press: "Escape" },
        { expect: { kind: "node", node: "paragraph" } },
        { press: "Escape" },
        { expect: { kind: "node", node: "statement" } },
        { press: "Escape" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], index: 1, offset: 0, text: "Body" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], index: 1, text: "xBody" } },
      ],
    },
    {
      name: "Escape in a list item selects the item, then the list",
      doc: page(p("Above"), bullets([p("One")], [p("Two")]), p("Below")),
      caret: { text: "Two", at: 1 },
      steps: [
        { press: "Escape" },
        { expect: { kind: "node", node: "listItem" } },
        { press: "Escape" },
        { expect: { kind: "node", node: "bulletList" } },
      ],
    },
  ],
});
