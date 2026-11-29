import { interaction, p, page, proof } from "./table.ts";

interaction({
  name: "Enter in the body of an environment",
  cite: "statements: Enter in the body splits a paragraph, and an environment follows the same rule",
  rows: [
    {
      name: "Enter at the end of a proof puts the caret in the new paragraph",
      doc: page(p("Above"), proof(p("Body")), p("Below")),
      caret: { text: "Body", at: "end" },
      steps: [
        { press: "Enter" },
        { expect: { kind: "text", parent: "paragraph", within: ["environment"], index: 2, offset: 0, text: "" } },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["environment"], index: 2, text: "x" } },
      ],
    },
    {
      name: "after Enter at the end of a proof, the arrows reach the new paragraph again",
      doc: page(p("Above"), proof(p("Body")), p("Below")),
      caret: { text: "Body", at: "end" },
      steps: [
        { press: "Enter" },
        { press: "ArrowUp" },
        { expect: { parent: "paragraph", within: ["environment"], text: "Body" } },
        { press: "ArrowDown" },
        { expect: { kind: "text", parent: "paragraph", within: ["environment"], index: 2, text: "" } },
      ],
    },
  ],
});
