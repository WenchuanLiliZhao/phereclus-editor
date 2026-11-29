import { grid, interaction, p, page } from "./table.ts";

const loaded = page(p("Above"), grid(["A", "B"], ["c", "d"]), p("Below"));

interaction({
  name: "Keys in a table",
  cite: "slash menu: Tab in the last cell appends a row; Shift-Tab in the first cell does not insert a row; Enter stays in the cell",
  rows: [
    {
      name: "Tab at the end of the last cell appends a row",
      doc: loaded,
      caret: { text: "d", at: "end" },
      steps: [
        { press: "Tab" },
        { doc: page(p("Above"), grid(["A", "B"], ["c", "d"], ["", ""]), p("Below")) },
        { expect: { kind: "text", parent: "paragraph", within: ["table", "tableRow", "tableCell"], text: "" } },
        { type: "x" },
        { expect: { kind: "text", parent: "paragraph", within: ["table", "tableRow", "tableCell"], text: "x" } },
      ],
    },
    {
      name: "Shift-Tab in the first cell does not insert a row",
      doc: loaded,
      caret: { text: "A", at: "start" },
      steps: [
        { press: "Shift+Tab" },
        { doc: loaded },
        { type: "x" },
        { expect: { kind: "text", within: ["table", "tableRow", "tableHeader"] } },
      ],
    },
    {
      name: "Enter in a cell stays in the cell",
      doc: loaded,
      caret: { text: "c", at: "end" },
      steps: [
        { press: "Enter" },
        { expect: { kind: "text", within: ["table", "tableRow", "tableCell"] } },
        { type: "x" },
        { expect: { kind: "text", within: ["table", "tableRow", "tableCell"] } },
        {
          doc: page(p("Above"), { type: "table", content: [{ type: "tableRow" }, { type: "tableRow" }] }, p("Below")),
        },
      ],
    },
  ],
});
