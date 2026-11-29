import { interaction, p, page, proof, theorem } from "./table.ts";

const named = page(p("Above"), theorem("Name", p("Body")), p("Below"));
const unnamed = page(p("Above"), theorem("", p("Body")), p("Below"));
const proved = page(p("Above"), proof(p("Body")), p("Below"));
const later = page(p("Above"), theorem("Name", p("Body"), p("Second")), p("Below"));

interaction({
  name: "Backspace at the start of a body",
  cite: "statements: Backspace at the start of the first body block does nothing, so the name and the body are not joined",
  rows: [
    {
      name: "Backspace at the start of the first statement body does nothing",
      doc: named,
      caret: { text: "Body", at: "start" },
      steps: [
        { press: "Backspace" },
        { doc: named },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement"],
            index: 1,
            offset: 0,
            text: "Body",
          },
        },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], offset: 1, text: "xBody" } },
      ],
    },
    {
      name: "Backspace at the start of the first statement body does nothing when the name is empty",
      doc: unnamed,
      caret: { text: "Body", at: "start" },
      steps: [
        { press: "Backspace" },
        { doc: unnamed },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement"],
            index: 1,
            offset: 0,
            text: "Body",
          },
        },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], offset: 1, text: "xBody" } },
      ],
    },
    {
      name: "Backspace at the start of the first proof body does nothing",
      doc: proved,
      caret: { text: "Body", at: "start" },
      steps: [
        { press: "Backspace" },
        { doc: proved },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["environment"],
            index: 1,
            offset: 0,
            text: "Body",
          },
        },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["environment"], offset: 1, text: "xBody" } },
      ],
    },
    {
      name: "Backspace at the start of a later statement body joins it with the block above",
      doc: later,
      caret: { text: "Second", at: "start" },
      steps: [
        { press: "Backspace" },
        { doc: page(p("Above"), theorem("Name", p("BodySecond")), p("Below")) },
        {
          expect: {
            kind: "text",
            parent: "paragraph",
            within: ["statement"],
            offset: 4,
            text: "BodySecond",
          },
        },
        { type: "x" },
        { expect: { parent: "paragraph", within: ["statement"], offset: 5, text: "BodyxSecond" } },
      ],
    },
  ],
});
