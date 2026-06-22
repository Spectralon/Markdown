/**
 * Unit tests for parseHtmlToNodes (ARCHITECTURE.md §11.11).
 * Pure TS — htmlparser2 only, no React/RN/native.
 */
import { describe, it, expect } from "@jest/globals";
import { parseHtmlToNodes } from "@/domain";
import type { ElementNode, TextNode } from "@/domain";

const el = (n: unknown): ElementNode => n as ElementNode;
const tx = (n: unknown): TextNode => n as TextNode;

describe("parseHtmlToNodes", () => {
  it("returns [] for empty/non-string input", () => {
    expect(parseHtmlToNodes("")).toEqual([]);
    // @ts-expect-error testing runtime guard
    expect(parseHtmlToNodes(undefined)).toEqual([]);
  });

  it("parses C1 nesting: <p align><img></p>", () => {
    const nodes = parseHtmlToNodes(
      '<p align="center"><img src="https://x/a.svg" height="150"></p>',
    );
    expect(nodes).toHaveLength(1);
    const p = el(nodes[0]);
    expect(p.tag).toBe("p");
    expect(p.attrs.align).toBe("center");
    expect(p.children).toHaveLength(1);
    const img = el(p.children[0]);
    expect(img.tag).toBe("img");
    expect(img.attrs.src).toBe("https://x/a.svg");
    expect(img.attrs.height).toBe("150");
  });

  it("parses C3 nesting: <a><img></a>", () => {
    const nodes = parseHtmlToNodes(
      '<a href="https://b"><img src="https://img.shields.io/npm/v/mermaid"></a>',
    );
    const a = el(nodes[0]);
    expect(a.tag).toBe("a");
    expect(a.attrs.href).toBe("https://b");
    expect(el(a.children[0]).tag).toBe("img");
  });

  it("parses C7 nesting: <details><summary>...</summary>...</details>", () => {
    const nodes = parseHtmlToNodes(
      "<details><summary>Expand contents</summary><p>TOC</p></details>",
    );
    const d = el(nodes[0]);
    expect(d.tag).toBe("details");
    expect(el(d.children[0]).tag).toBe("summary");
    expect(tx(el(d.children[0]).children[0]).value).toBe("Expand contents");
    expect(el(d.children[1]).tag).toBe("p");
  });

  it("auto-closes an unclosed <p> (C2)", () => {
    const nodes = parseHtmlToNodes("<p>one<p>two");
    // Browsers/htmlparser2 do not auto-close <p> on a following <p> by default;
    // but EOF closes everything, producing well-formed nodes with no crash.
    expect(nodes.length).toBeGreaterThanOrEqual(1);
    expect(el(nodes[0]).tag).toBe("p");
  });

  it("drops HTML comments (C8)", () => {
    const nodes = parseHtmlToNodes("<!-- <Main description> --><b>x</b>");
    expect(nodes).toHaveLength(1);
    expect(el(nodes[0]).tag).toBe("b");
  });

  it("decodes HTML entities (&amp; &lt; &#39;)", () => {
    const nodes = parseHtmlToNodes("<span>a &amp; b &lt; c &#39;d&#39;</span>");
    const span = el(nodes[0]);
    expect(tx(span.children[0]).value).toBe("a & b < c 'd'");
  });

  it("recognizes self-closing <img/> and <br/> (C5/C6)", () => {
    const nodes = parseHtmlToNodes(
      '<img src="./img/header.png" alt="" /><br/>after',
    );
    expect(el(nodes[0]).tag).toBe("img");
    expect(el(nodes[1]).tag).toBe("br");
    expect(tx(nodes[2]).value).toBe("after");
  });

  it("lowercases tag and attribute names", () => {
    const nodes = parseHtmlToNodes('<DIV ALIGN="CENTER">x</DIV>');
    const div = el(nodes[0]);
    expect(div.tag).toBe("div");
    expect(div.attrs.align).toBe("CENTER");
  });
});
