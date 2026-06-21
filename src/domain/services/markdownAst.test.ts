/**
 * Unit tests for `extractText` (markdown AST helper).
 *
 * This output feeds `slugify` to derive heading anchor ids, so its behavior
 * must stay identical to the legacy MarkdownViewer implementation. Pure TS.
 */
import { describe, it, expect } from "@jest/globals";
import { extractText, slugify } from "@/domain";

describe("extractText", () => {
  it("returns '' for falsy nodes", () => {
    expect(extractText(null)).toBe("");
    expect(extractText(undefined)).toBe("");
    expect(extractText(0)).toBe("");
    expect(extractText("")).toBe("");
    expect(extractText(false)).toBe("");
  });

  it("returns the node's own non-empty string content", () => {
    expect(extractText({ content: "Hello" })).toBe("Hello");
  });

  it("ignores empty-string content and falls through to children", () => {
    expect(extractText({ content: "", children: [{ content: "child" }] })).toBe(
      "child",
    );
  });

  it("concatenates children content with no separator", () => {
    const node = {
      children: [{ content: "Getting" }, { content: " Started" }],
    };
    expect(extractText(node)).toBe("Getting Started");
  });

  it("recurses through nested children (text/strong/em shapes)", () => {
    const node = {
      type: "heading",
      children: [
        { type: "text", content: "Build " },
        {
          type: "strong",
          children: [{ type: "text", content: "Release" }],
        },
        { type: "text", content: " Mode" },
      ],
    };
    expect(extractText(node)).toBe("Build Release Mode");
  });

  it("prefers own content over children when both are present", () => {
    // Source guards `content` first, so children are never visited here.
    const node = { content: "own", children: [{ content: "ignored" }] };
    expect(extractText(node)).toBe("own");
  });

  it("returns '' for a node with neither content nor children array", () => {
    expect(extractText({ type: "thematic_break" })).toBe("");
    expect(extractText({ children: "not-an-array" })).toBe("");
  });

  it("composes with slugify to produce the heading anchor id Detox relies on", () => {
    const headingNode = {
      children: [{ content: "Getting" }, { content: " Started" }],
    };
    const anchorId = slugify(extractText(headingNode));
    expect(anchorId).toBe("getting-started");
  });
});
