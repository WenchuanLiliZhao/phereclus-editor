import { describe, expect, test } from "vitest";
import { isDocNode } from "../../src/document/node.ts";
import { BODY_VERSION } from "../contract.ts";
import { formatBody, newBody, parseBodyFile, readBodyValue } from "./body.ts";

describe("body", () => {
  test("starts as one empty paragraph", () => {
    expect(newBody()).toEqual({
      version: BODY_VERSION,
      doc: { type: "doc", content: [{ type: "paragraph" }] },
    });
  });

  test("reads the text it writes", () => {
    const body = newBody();
    expect(parseBodyFile(formatBody(body))).toEqual(body);
  });

  test("accepts text, marks, and nested content", () => {
    const node = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Home", marks: [{ type: "bold" }] }],
        },
      ],
    };
    expect(isDocNode(node)).toBe(true);
    expect(readBodyValue({ version: BODY_VERSION, doc: node }).doc).toEqual(node);
  });

  test("rejects a document that is not a document", () => {
    expect(() => parseBodyFile("{")).toThrow("Invalid body.");
    expect(() => readBodyValue({ version: "1", doc: { type: "doc" } })).toThrow("Invalid body.");
    expect(() => readBodyValue({ version: BODY_VERSION, doc: { type: "paragraph" } })).toThrow(
      "Invalid body.",
    );
    expect(() => readBodyValue({ version: BODY_VERSION, doc: { type: "doc", attrs: [] } })).toThrow(
      "Invalid body.",
    );
  });

  test("names a version this editor does not write", () => {
    expect(() => readBodyValue({ version: 2, doc: { type: "doc" } })).toThrow(
      "Unsupported body version.",
    );
  });
});
