import { interaction, p, page, proof, theorem } from "./table.ts";

interaction({
  name: "A click right of a short line",
  cite: "report: a click past the end of a line shorter than the measure",
  rows: [
    {
      name: "a click right of a short line puts the caret at its end",
      doc: page(p("Short line."), p("Below")),
      caret: { text: "Below", at: "start" },
      steps: [
        { clickAfter: "Short line.", dx: 40 },
        { expect: { kind: "text", parent: "paragraph", within: [], index: 0, atEnd: true, text: "Short line." } },
      ],
    },
    {
      name: "a click right of a short line in a statement puts the caret at its end",
      doc: page(p("Above"), theorem("Name", p("Short line."), p("More")), p("Below")),
      caret: { text: "Below", at: "start" },
      steps: [
        { clickAfter: "Short line.", dx: 40 },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], atEnd: true, text: "Short line." } },
      ],
    },
    {
      name: "a click right of the last line of a proof puts the caret at its end",
      doc: page(p("Above"), proof(p("Short line.")), p("Below")),
      caret: { text: "Below", at: "start" },
      steps: [
        { clickAfter: "Short line.", dx: 40 },
        { expect: { kind: "text", parent: "paragraph", within: ["environment"], atEnd: true, text: "Short line." } },
      ],
    },
  ],
});
