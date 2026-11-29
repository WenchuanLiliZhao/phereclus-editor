import { interaction, p, page, theorem } from "./table.ts";

interaction({
  name: "ArrowLeft at the start of a body",
  cite: "statements: ArrowLeft at the start of the body leaves the statement",
  rows: [
    {
      name: "ArrowLeft at the start of a statement body leaves for the block above",
      doc: page(p("Above"), theorem("Name", p("Body")), p("Below")),
      caret: { text: "Body", at: "start" },
      steps: [
        { press: "ArrowLeft" },
        { expect: { kind: "text", parent: "paragraph", within: [], atEnd: true, text: "Above" } },
      ],
    },
    {
      name: "ArrowLeft before the second character of a statement stays at the start",
      doc: page(p("Above"), theorem("Name", p("Body")), p("Below")),
      caret: { text: "Body", at: 1 },
      steps: [
        { press: "ArrowLeft" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], index: 1, offset: 0, text: "Body" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], offset: 1, text: "xBody" } },
      ],
    },
    {
      name: "ArrowLeft before the second character of a statement stays at the start when the name is empty",
      doc: page(p("Above"), theorem("", p("Body")), p("Below")),
      caret: { text: "Body", at: 1 },
      steps: [
        { press: "ArrowLeft" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], index: 1, offset: 0, text: "Body" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], offset: 1, text: "xBody" } },
      ],
    },
  ],
});
