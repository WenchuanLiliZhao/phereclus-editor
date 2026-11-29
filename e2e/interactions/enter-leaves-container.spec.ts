import { interaction, p, page, proof, theorem } from "./table.ts";

interaction({
  name: "Enter in an empty last paragraph leaves the container",
  cite: "statements: Enter in an empty paragraph that is the last block of the body leaves the statement, and an environment follows the same rule",
  rows: [
    {
      name: "Enter in an empty last paragraph of a statement leaves it",
      doc: page(p("Above"), theorem("Name", p("Body"), p("")), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { doc: page(p("Above"), theorem("Name", p("Body")), p(""), p("Below")) },
        { type: "x" },
        { expect: { parent: "paragraph", within: [], text: "x" } },
      ],
    },
    {
      name: "Enter in an empty last paragraph moves into the empty paragraph that already follows",
      doc: page(p("Above"), theorem("Name", p("Body"), p("")), p(""), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { doc: page(p("Above"), theorem("Name", p("Body")), p(""), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: [], text: "x" } },
      ],
    },
    {
      name: "Enter in the only paragraph of a statement body leaves and keeps that paragraph",
      doc: page(p("Above"), theorem("Name", p("")), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { doc: page(p("Above"), theorem("Name", p("")), p(""), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: [], text: "x" } },
      ],
    },
    {
      name: "Enter in an empty paragraph that is not last starts a paragraph inside the statement",
      doc: page(p("Above"), theorem("Name", p("Body"), p(""), p("Last")), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { doc: page(p("Above"), theorem("Name", p("Body"), p(""), p(""), p("Last")), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], text: "x" } },
      ],
    },
    {
      name: "Enter in an empty last paragraph of a proof leaves it",
      doc: page(p("Above"), proof(p("Body"), p("")), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { doc: page(p("Above"), proof(p("Body")), p(""), p("Below")) },
        { type: "x" },
        { expect: { parent: "paragraph", within: [], text: "x" } },
      ],
    },
    {
      name: "One undo restores a statement left by Enter",
      doc: page(p("Above"), theorem("Name", p("Body"), p("")), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "Enter" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { doc: page(p("Above"), theorem("Name", p("Body")), p(""), p("Below")) },
        { press: "ControlOrMeta+z" },
        { doc: page(p("Above"), theorem("Name", p("Body"), p("")), p("Below")) },
      ],
    },
  ],
});
