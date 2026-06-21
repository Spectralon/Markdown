/**
 * Unit tests for serializeSvg / classifySvg (ARCHITECTURE.md §11.11).
 */
import { describe, it, expect } from "@jest/globals";
import {
  parseHtmlToNodes,
  serializeSvg,
  classifySvg,
  classifySvgNode,
} from "@/domain";
import type { ElementNode } from "@/domain";

const firstSvg = (html: string): ElementNode =>
  parseHtmlToNodes(html)[0] as ElementNode;

describe("serializeSvg", () => {
  it("round-trips an applitools-style svg with self-closing children", () => {
    const node = firstSvg(
      '<svg width="170" height="32" viewBox="0 0 170 32"><path d="M0 0h10"/><rect x="1" y="2"/></svg>',
    );
    const xml = serializeSvg(node);
    expect(xml).toContain('<svg width="170" height="32" viewBox="0 0 170 32">');
    expect(xml).toContain('<path d="M0 0h10"/>');
    expect(xml).toContain('<rect x="1" y="2"/>');
    expect(xml).toContain("</svg>");
  });

  it("escapes special chars in attrs and text", () => {
    const node = firstSvg("<svg><title>a &amp; b</title></svg>");
    const xml = serializeSvg(node);
    expect(xml).toContain("a &amp; b");
  });
});

describe("classifySvg", () => {
  it("routes plain vector markup to native", () => {
    expect(classifySvg('<svg><path d="M0 0"/></svg>')).toBe("native");
  });

  it("routes <foreignObject>/<style>/<script>/<image> to webview", () => {
    expect(classifySvg("<svg><foreignObject></foreignObject></svg>")).toBe(
      "webview",
    );
    expect(classifySvg("<svg><style>.a{}</style></svg>")).toBe("webview");
    expect(classifySvg("<svg><script>x</script></svg>")).toBe("webview");
    expect(classifySvg('<svg><image href="x"/></svg>')).toBe("webview");
  });

  it("empty/non-string → webview", () => {
    expect(classifySvg("")).toBe("webview");
  });
});

describe("classifySvgNode", () => {
  it("native for a simple logo svg", () => {
    const node = firstSvg('<svg viewBox="0 0 10 10"><circle r="5"/></svg>');
    expect(classifySvgNode(node)).toBe("native");
  });
  it("webview for an svg containing foreignObject", () => {
    const node = firstSvg(
      "<svg><foreignObject><div>x</div></foreignObject></svg>",
    );
    expect(classifySvgNode(node)).toBe("webview");
  });
});
