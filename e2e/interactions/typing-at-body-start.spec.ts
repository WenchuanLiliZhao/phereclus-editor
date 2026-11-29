import { interaction, p, page, proof, theorem } from "./table.ts";

interaction({
  name: "Typing at the start of a body",
  cite: "src/blocks/title.ts: the title is not typed in the text",
  rows: [
    {
      name: "typing at the start of a statement body writes into the body",
      doc: page(p("Above"), theorem("Name", p("Body")), p("Below")),
      caret: { text: "Body", at: "start" },
      steps: [
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], offset: 1, text: "xBody" } },
      ],
    },
    {
      name: "typing at the start of a proof body writes into the body",
      doc: page(p("Above"), proof(p("Body")), p("Below")),
      caret: { text: "Body", at: "start" },
      steps: [
        { type: "x" },
        { expect: { parent: "paragraph", within: ["environment"], offset: 1, text: "xBody" } },
      ],
    },
  ],
});
