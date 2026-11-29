import { interaction, p, page, proof, quote, theorem } from "./table.ts";

interaction({
  name: "Enter in an empty last paragraph leaves a quotation",
  cite: "statements: a quotation follows the rule one level at a time, and a quotation inside a statement or an environment stays inside that block",
  rows: [
    {
      name: "Enter in the empty last paragraph of a quotation leaves it",
      doc: page(p("Above"), quote(p("Quoted"), p("")), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { doc: page(p("Above"), quote(p("Quoted")), p(""), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: [], text: "x" } },
      ],
    },
    {
      name: "Enter in the empty last paragraph of a quotation inside a statement leaves the quotation only",
      doc: page(p("Above"), theorem("Name", p("Body"), quote(p("Quoted"), p(""))), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { doc: page(p("Above"), theorem("Name", p("Body"), quote(p("Quoted")), p("")), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], text: "x" } },
      ],
    },
    {
      name: "Enter in the empty last paragraph of a quotation inside a proof leaves the quotation only",
      doc: page(p("Above"), proof(p("Body"), quote(p("Quoted"), p(""))), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { doc: page(p("Above"), proof(p("Body"), quote(p("Quoted")), p("")), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: ["environment"], text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["environment"], text: "x" } },
      ],
    },
    {
      name: "A second Enter in the paragraph after the quotation leaves the statement",
      doc: page(p("Above"), theorem("Name", p("Body"), quote(p("Quoted"), p(""))), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { press: "Enter" },
        { doc: page(p("Above"), theorem("Name", p("Body"), quote(p("Quoted"))), p(""), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: [], text: "x" } },
      ],
    },
  ],
});
