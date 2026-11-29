import { interaction, p, page, proof, theorem } from "./table.ts";

interaction({
  name: "ArrowUp and ArrowDown between the paragraphs of a container",
  cite: "report: after Enter at the end of a proof, the caret cannot move back",
  rows: [
    {
      name: "ArrowUp from the second paragraph of a proof reaches the first",
      doc: page(p("Above"), proof(p("Body"), p("Second")), p("Below")),
      caret: { text: "Second", at: "start" },
      steps: [
        { press: "ArrowUp" },
        { expect: { kind: "text", parent: "paragraph", within: ["environment"], text: "Body" } },
      ],
    },
    {
      name: "ArrowUp from the second paragraph of a statement reaches the first",
      doc: page(p("Above"), theorem("Name", p("Body"), p("Second")), p("Below")),
      caret: { text: "Second", at: "start" },
      steps: [
        { press: "ArrowUp" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "Body" } },
      ],
    },
    {
      name: "ArrowUp from the end of a longer second paragraph of a statement reaches the first",
      doc: page(p("Above"), theorem("Name", p("Body"), p("A second paragraph that runs well past the first")), p("Below")),
      caret: { text: "A second paragraph that runs well past the first", at: "end" },
      steps: [
        { press: "ArrowUp" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "Body" } },
      ],
    },
    {
      name: "ArrowUp from an empty second paragraph of a statement reaches the first",
      doc: page(p("Above"), theorem("Name", p("Body"), p("")), p("Below")),
      caret: { text: "", at: "start" },
      steps: [
        { press: "ArrowUp" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "Body" } },
      ],
    },
    {
      name: "ArrowUp from the end of the last paragraph of a proof reaches the first",
      doc: page(p("Above"), proof(p("Body"), p("Last")), p("Below")),
      caret: { text: "Last", at: "end" },
      steps: [
        { press: "ArrowUp" },
        { expect: { kind: "text", parent: "paragraph", within: ["environment"], text: "Body" } },
      ],
    },
    {
      name: "ArrowDown from the first paragraph of a proof reaches the second",
      doc: page(p("Above"), proof(p("Body"), p("Second")), p("Below")),
      caret: { text: "Body", at: "start" },
      steps: [
        { press: "ArrowDown" },
        { expect: { kind: "text", parent: "paragraph", within: ["environment"], text: "Second" } },
      ],
    },
  ],
});
