import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { parseDocument, serializeDocument } from "./index.ts";
import type { Block } from "./index.ts";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures/md");

function fixture(name: string): string {
  return readFileSync(join(fixtureDir, name), "utf8");
}

function roundTrip(source: string): Block[] {
  const blocks = parseDocument(source);
  expect(serializeDocument(blocks)).toBe(source);
  for (const block of blocks) expect(block.source.length).toBeGreaterThan(0);
  return blocks;
}

describe("fixtures", () => {
  test("callout container round-trips with tone note", () => {
    const source = fixture("syntax-callout.md");
    expect(source.endsWith("\n")).toBe(true);
    expect(source.includes("\r")).toBe(false);
    const blocks = roundTrip(source);
    expect(blocks).toEqual([
      {
        type: "container",
        name: "callout",
        attrs: { tone: "note" },
        body: "The varnish needs a full day before anyone slides the drawer shut.\n",
        source,
      },
    ]);
  });

  test("leaf issue round-trips and keeps the mention label", () => {
    const source = fixture("syntax-leaf-issue.md");
    expect(source.endsWith("\n")).toBe(true);
    expect(source.includes("\r")).toBe(false);
    const blocks = roundTrip(source);
    expect(blocks).toEqual([
      {
        type: "leaf",
        name: "issue",
        label: "@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a",
        attrs: { status: "todo" },
        source,
      },
    ]);
  });

  test("paragraph anchor round-trips with id note-1", () => {
    const source = fixture("syntax-anchor.md");
    expect(source.endsWith("\n")).toBe(true);
    expect(source.includes("\r")).toBe(false);
    const blocks = roundTrip(source);
    expect(blocks).toEqual([
      {
        type: "anchor",
        id: "note-1",
        text: "The margin carries a short reminder.",
        source,
      },
    ]);
  });

  test("a container without a closing fence round-trips as raw", () => {
    const source = fixture("syntax-broken.md");
    expect(source.endsWith("\n")).toBe(true);
    expect(source.includes("\r")).toBe(false);
    expect(roundTrip(source)).toEqual([{ type: "raw", source }]);
  });

  test("an unknown directive round-trips as raw", () => {
    const source = fixture("syntax-unknown.md");
    expect(source.endsWith("\n")).toBe(true);
    expect(source.includes("\r")).toBe(false);
    expect(roundTrip(source)).toEqual([{ type: "raw", source }]);
  });
});

describe("containers", () => {
  test("a nested container keeps the inner fence in the outer body", () => {
    const source = ":::callout{tone=note}\n::::toggle\nFolded detail.\n::::\n:::\n";
    const blocks = roundTrip(source);
    expect(blocks).toEqual([
      {
        type: "container",
        name: "callout",
        attrs: { tone: "note" },
        body: "::::toggle\nFolded detail.\n::::\n",
        source,
      },
    ]);
  });

  test("a quoted attribute keeps its spaces", () => {
    const source = ':::callout{tone=note title="a b"}\nBody\n:::\n';
    const [block] = roundTrip(source);
    expect(block).toMatchObject({
      type: "container",
      name: "callout",
      attrs: { tone: "note", title: "a b" },
      body: "Body\n",
    });
  });

  test("issue-query and toggle are containers, and an empty body stays empty", () => {
    const query = ":::issue-query{status=todo}\n\n:::\n";
    expect(roundTrip(query)[0]).toMatchObject({
      type: "container",
      name: "issue-query",
      attrs: { status: "todo" },
      body: "\n",
    });
    const toggle = ":::toggle\n:::\n";
    expect(roundTrip(toggle)[0]).toEqual({
      type: "container",
      name: "toggle",
      attrs: {},
      body: "",
      source: toggle,
    });
  });

  test("a longer closing run closes a shorter opening run", () => {
    const source = ":::toggle\nInner\n:::::\n";
    expect(roundTrip(source)[0]).toMatchObject({
      type: "container",
      name: "toggle",
      body: "Inner\n",
    });
  });

  test("a shorter closing run does not close the container", () => {
    const source = "::::toggle\nInner\n:::\n";
    expect(roundTrip(source)).toEqual([{ type: "raw", source }]);
  });

  test("an unclosed inner opener does not swallow the outer close", () => {
    const source = ":::callout{tone=note}\n::::toggle\nNo inner close\n:::\n";
    expect(roundTrip(source)).toEqual([
      {
        type: "container",
        name: "callout",
        attrs: { tone: "note" },
        body: "::::toggle\nNo inner close\n",
        source,
      },
    ]);
  });

  test("the body is not reparsed", () => {
    const leafInside = ":::callout{tone=note}\n::issue{status=todo}\n:::\n";
    expect(roundTrip(leafInside)).toEqual([
      {
        type: "container",
        name: "callout",
        attrs: { tone: "note" },
        body: "::issue{status=todo}\n",
        source: leafInside,
      },
    ]);
    const anchorInside = ":::callout{tone=note}\nHello ^note-1\n:::\n";
    expect(roundTrip(anchorInside)[0]).toMatchObject({
      type: "container",
      body: "Hello ^note-1\n",
    });
  });

  test("a colon run inside a code fence does not end the container", () => {
    const source = ":::callout{tone=note}\n```\n:::\n```\nAfter the sample.\n:::\n";
    expect(roundTrip(source)).toEqual([
      {
        type: "container",
        name: "callout",
        attrs: { tone: "note" },
        body: "```\n:::\n```\nAfter the sample.\n",
        source,
      },
    ]);
  });

  test("three spaces of indent still open a container; four do not", () => {
    const indented = "   :::callout{tone=note}\nBody\n   :::\n";
    expect(roundTrip(indented)[0]).toMatchObject({
      type: "container",
      name: "callout",
      attrs: { tone: "note" },
      body: "Body\n",
    });
    const code = "    :::callout{tone=note}\nBody\n    :::\n";
    expect(roundTrip(code)).toEqual([{ type: "raw", source: code }]);
  });

  test("serialization keeps the original bytes when fields are edited", () => {
    const source = ":::callout{tone=note}\nBody\n:::\n";
    const blocks = parseDocument(source);
    const block = blocks[0];
    if (block?.type !== "container") throw new Error("expected a container");
    block.name = "toggle";
    block.attrs.tone = "warning";
    block.body = "changed";
    expect(serializeDocument(blocks)).toBe(source);
  });

  test("carriage returns stay in the source and the body", () => {
    const source = ":::callout{tone=note}\r\nBody\r\n:::\r\n";
    expect(roundTrip(source)[0]).toMatchObject({
      type: "container",
      body: "Body\r\n",
      source,
    });
  });
});

describe("leaves", () => {
  test("the four leaf forms round-trip", () => {
    const mention = "@issue-V1StGXR8_Z5jdHi6B-myT::Abcdefghij0123456789a";
    const withBoth = `::issue[${mention}]{status=todo}`;
    expect(roundTrip(withBoth)).toEqual([
      {
        type: "leaf",
        name: "issue",
        label: mention,
        attrs: { status: "todo" },
        source: withBoth,
      },
    ]);
    expect(roundTrip("::issue{status=todo}\n")[0]).toEqual({
      type: "leaf",
      name: "issue",
      attrs: { status: "todo" },
      source: "::issue{status=todo}\n",
    });
    expect(roundTrip("::callout[Note]\n")[0]).toEqual({
      type: "leaf",
      name: "callout",
      label: "Note",
      attrs: {},
      source: "::callout[Note]\n",
    });
    expect(roundTrip("::toggle\n")[0]).toEqual({
      type: "leaf",
      name: "toggle",
      attrs: {},
      source: "::toggle\n",
    });
  });

  test("a leaf does not consume the following line", () => {
    const source = "::issue{status=todo}\nNext\n";
    expect(roundTrip(source)).toEqual([
      {
        type: "leaf",
        name: "issue",
        attrs: { status: "todo" },
        source: "::issue{status=todo}\n",
      },
      { type: "raw", source: "Next\n" },
    ]);
  });

  test("an unknown or malformed leaf is its own raw block", () => {
    expect(roundTrip("::nope\n")).toEqual([{ type: "raw", source: "::nope\n" }]);
    expect(roundTrip("::issue{tone}\n")).toEqual([{ type: "raw", source: "::issue{tone}\n" }]);
    expect(roundTrip(":::Callout\n:::\n")).toEqual([{ type: "raw", source: ":::Callout\n:::\n" }]);
  });

  test("a directive inside a code fence stays raw", () => {
    const source = "```\n::issue{status=todo}\n```\n";
    expect(roundTrip(source)).toEqual([{ type: "raw", source }]);
  });
});

describe("anchors", () => {
  test("a paragraph, heading, and list item can carry an anchor", () => {
    expect(roundTrip("Hello ^note-1\n")[0]).toEqual({
      type: "anchor",
      id: "note-1",
      text: "Hello",
      source: "Hello ^note-1\n",
    });
    expect(roundTrip("# Shelf ^shelf\n")[0]).toMatchObject({
      type: "anchor",
      id: "shelf",
      text: "# Shelf",
    });
    expect(roundTrip("- Hinge ^hinge\n")[0]).toMatchObject({
      type: "anchor",
      id: "hinge",
      text: "- Hinge",
    });
    expect(roundTrip("Title ^note-1\n====\n")[0]).toEqual({
      type: "anchor",
      id: "note-1",
      text: "Title",
      source: "Title ^note-1\n====\n",
    });
  });

  test("a multi-line paragraph uses the anchor on its last line", () => {
    const source = "First line\nSecond line ^note-1\n";
    expect(roundTrip(source)).toEqual([
      {
        type: "anchor",
        id: "note-1",
        text: "First line\nSecond line",
        source,
      },
    ]);
  });

  test("a caret that is not at the end of the paragraph is left raw", () => {
    const source = "First line ^note-1\nSecond line\n";
    expect(roundTrip(source)).toEqual([{ type: "raw", source }]);
    expect(roundTrip("Plain paragraph.\n")).toEqual([
      { type: "raw", source: "Plain paragraph.\n" },
    ]);
    expect(roundTrip("hello^note-1\n")).toEqual([{ type: "raw", source: "hello^note-1\n" }]);
    expect(roundTrip(`Hello ^${"a".repeat(33)}\n`)[0]?.type).toBe("raw");
    expect(roundTrip(`Hello ^${"a".repeat(32)}\n`)[0]).toMatchObject({
      type: "anchor",
      id: "a".repeat(32),
    });
    expect(roundTrip("Hello ^note_1\n")[0]?.type).toBe("raw");
    expect(roundTrip("    code ^note-1\n")).toEqual([{ type: "raw", source: "    code ^note-1\n" }]);
  });
});

describe("malformed input", () => {
  test("does not throw and round-trips every sample", () => {
    const samples = [
      "",
      "\n",
      "\r\n",
      "plain",
      "a\rb\r",
      "a\n\nb\n",
      ":::",
      "::",
      ":",
      "::issue[",
      ":::callout{",
      "hello ^",
      "^^^",
      "\0\n",
      "   \n\t\n",
      ":::callout {tone=note}\nBody\n:::\n",
      ':::callout{title="a b"}\n\n:::\n',
      "Before\n\n:::unknown\nHello ^note-1\n:::\n\nAfter\n",
      ":::unknown\n::::callout{tone=note}\nInner\n::::\n:::\n",
      "Hello ^note-1\n\n:::callout{tone=note}\nBody\n:::\n\n::issue{status=todo}\n",
    ];
    for (const source of samples) {
      expect(() => parseDocument(source)).not.toThrow();
      expect(serializeDocument(parseDocument(source))).toBe(source);
    }
  });

  test("an unknown directive is one raw block and does not yield an inner anchor", () => {
    const directive = ":::unknown\nHello ^note-1\n:::\n";
    const source = `Before\n\n${directive}\nAfter\n`;
    expect(roundTrip(source)).toEqual([
      { type: "raw", source: "Before\n\n" },
      { type: "raw", source: directive },
      { type: "raw", source: "\nAfter\n" },
    ]);
  });
});
