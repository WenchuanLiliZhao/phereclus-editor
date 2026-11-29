import { interaction, p, page, theorem } from "./table.ts";

interaction({
  name: "A selection that lands in a title moves into the body",
  cite: "src/blocks/title.ts: a selection that lands in the title moves on into the body",
  rows: [
    {
      name: "ArrowRight at the end of the block above a statement passes the name into the body",
      doc: page(p("Above"), theorem("Name", p("Body")), p("Below")),
      caret: { text: "Above", at: "end" },
      steps: [
        { press: "ArrowRight" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], index: 1, offset: 0, text: "Body" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], offset: 1, text: "xBody" } },
      ],
    },
    {
      name: "ArrowRight at the end of the block above a statement with an empty name enters the body",
      doc: page(p("Above"), theorem("", p("Body")), p("Below")),
      caret: { text: "Above", at: "end" },
      steps: [
        { press: "ArrowRight" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], index: 1, offset: 0, text: "Body" } },
      ],
    },
    {
      name: "ArrowDown from the block above a statement reaches its body",
      doc: page(p("Above"), theorem("Name", p("Body"), p("Second")), p("Below")),
      caret: { text: "Above", at: "start" },
      steps: [
        { press: "ArrowDown" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "Body" } },
      ],
    },
  ],
});
