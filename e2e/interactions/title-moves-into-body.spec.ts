import { bullets, display, grid, interaction, p, page, proof, quote, theorem } from "./table.ts";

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
    {
      name: "Opening a statement whose body starts with a list places the caret in the first item",
      doc: page(theorem("", bullets([p("One")], [p("Two")])), p("After")),
      steps: [
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement", "bulletList", "listItem"],
            index: 0,
            offset: 0,
            text: "One",
            focused: false,
            domAgrees: null,
          },
        },
      ],
    },
    {
      name: "Opening a named statement whose body starts with a list places the caret in the first item",
      doc: page(theorem("Name", bullets([p("One")])), p("After")),
      steps: [
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement", "bulletList", "listItem"],
            index: 0,
            offset: 0,
            text: "One",
            focused: false,
            domAgrees: null,
          },
        },
      ],
    },
    {
      name: "Opening a statement whose first item is empty places the caret in that item",
      doc: page(theorem("", bullets([p("")])), p("After")),
      steps: [
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement", "bulletList", "listItem"],
            index: 0,
            offset: 0,
            text: "",
            focused: false,
            domAgrees: null,
          },
        },
      ],
    },
    {
      name: "Opening a proof whose body starts with a list places the caret in the first item",
      doc: page(proof(bullets([p("One")])), p("After")),
      steps: [
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["environment", "bulletList", "listItem"],
            index: 0,
            offset: 0,
            text: "One",
            focused: false,
            domAgrees: null,
          },
        },
      ],
    },
    {
      name: "Opening a statement whose body starts with a quotation places the caret in that quotation",
      doc: page(theorem("", quote(p("Said"))), p("After")),
      steps: [
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement", "blockquote"],
            index: 0,
            offset: 0,
            text: "Said",
            focused: false,
            domAgrees: null,
          },
        },
      ],
    },
    {
      name: "Opening a statement whose body starts with a table places the caret in the first cell",
      doc: page(theorem("", grid(["A", "B"], ["c", "d"])), p("After")),
      steps: [
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement", "table", "tableRow", "tableHeader"],
            index: 0,
            offset: 0,
            text: "A",
            focused: false,
            domAgrees: null,
          },
        },
      ],
    },
    {
      name: "ArrowRight at the end of the block above a statement whose body is a list enters the first item",
      doc: page(p("Above"), theorem("", bullets([p("One")])), p("Below")),
      caret: { text: "Above", at: "end" },
      steps: [
        { press: "ArrowRight" },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement", "bulletList", "listItem"],
            index: 0,
            offset: 0,
            text: "One",
          },
        },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement", "bulletList", "listItem"], offset: 1, text: "xOne" } },
      ],
    },
    {
      name: "Opening a statement whose body is a formula selects that formula",
      doc: page(theorem("", display("x")), p("After")),
      steps: [{ expect: { kind: "node", node: "blockMath" } }],
    },
  ],
});
