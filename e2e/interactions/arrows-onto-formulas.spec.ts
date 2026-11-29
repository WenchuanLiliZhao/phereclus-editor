import { display, interaction, line, math, p, page, proof, theorem } from "./table.ts";

interaction({
  name: "Arrow keys onto a formula",
  cite: "mathematics: moving onto a formula with the arrow keys only selects it; ArrowDown on a selected block formula moves downward and does not add a block",
  rows: [
    {
      name: "ArrowRight before an inline formula selects it, and Backspace deletes it",
      doc: page(line("ab", math("x"), "cd")),
      caret: { text: "abcd", at: 2 },
      steps: [
        { press: "ArrowRight" },
        { expect: { kind: "node", node: "inlineMath" } },
        { press: "Backspace" },
        { doc: page(p("abcd")) },
        { expect: { kind: "text", parent: "paragraph", within: [], offset: 2, text: "abcd" } },
        { type: "x" },
        { expect: { kind: "text", parent: "paragraph", within: [], offset: 3, text: "abxcd" } },
      ],
    },
    {
      name: "ArrowLeft after an inline formula selects it",
      doc: page(line("ab", math("x"), "cd")),
      caret: { text: "abcd", at: 3 },
      steps: [
        { press: "ArrowLeft" },
        { expect: { kind: "node", node: "inlineMath" } },
      ],
    },
    {
      name: "ArrowDown on a block formula that ends a statement moves into the following block",
      doc: page(p("Above"), theorem("Name", p("Body"), display("y")), p("Below")),
      caret: { text: "Body", at: "end" },
      steps: [
        { press: "ArrowDown" },
        { expect: { kind: "node", node: "blockMath" } },
        { press: "ArrowDown" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "Below" } },
        { doc: page(p("Above"), theorem("Name", p("Body"), display("y")), p("Below")) },
        { type: "x" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "xBelow" } },
      ],
    },
    {
      name: "ArrowDown on a block formula that ends a proof moves into the following block",
      doc: page(p("Above"), proof(p("Body"), display("y")), p("Below")),
      caret: { text: "Body", at: "end" },
      steps: [
        { press: "ArrowDown" },
        { expect: { kind: "node", node: "blockMath" } },
        { press: "ArrowDown" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "Below" } },
        { doc: page(p("Above"), proof(p("Body"), display("y")), p("Below")) },
        { type: "x" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "xBelow" } },
      ],
    },
    {
      name: "ArrowDown on a block formula that ends the page moves into the trailing paragraph",
      doc: page(theorem("Name", p("Body"), display("y")), p("")),
      caret: { text: "Body", at: "end" },
      steps: [
        { press: "ArrowDown" },
        { expect: { kind: "node", node: "blockMath" } },
        { press: "ArrowDown" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "" } },
        { doc: page(theorem("Name", p("Body"), display("y")), p("")) },
        { type: "x" },
        { expect: { kind: "text", parent: "paragraph", within: [], text: "x" } },
      ],
    },
    {
      name: "ArrowDown on a block formula with a following block moves into that block",
      doc: page(p("Above"), theorem("Name", p("Body"), display("y"), p("After")), p("Below")),
      caret: { text: "Body", at: "end" },
      steps: [
        { press: "ArrowDown" },
        { expect: { kind: "node", node: "blockMath" } },
        { press: "ArrowDown" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "After" } },
        { doc: page(p("Above"), theorem("Name", p("Body"), display("y"), p("After")), p("Below")) },
        { type: "x" },
        { expect: { kind: "text", parent: "paragraph", within: ["statement"], text: "xAfter" } },
      ],
    },
  ],
});
