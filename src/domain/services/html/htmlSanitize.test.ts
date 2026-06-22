/**
 * Unit tests for the HTML allow-list sanitizer (ARCHITECTURE.md §11.9 / §11.11),
 * including the `</script>` + `javascript:` security regression (mirrors §10.9).
 * Pure TS — no React/RN/native.
 */
import { describe, it, expect } from "@jest/globals";
import {
  parseHtmlToNodes,
  sanitizeNodes,
  parseAndSanitizeHtml,
} from "@/domain";
import type { ElementNode, HtmlNode, TextNode } from "@/domain";

const el = (n: unknown): ElementNode => n as ElementNode;
const tx = (n: unknown): TextNode => n as TextNode;

/** Collect every tag name appearing anywhere in a node tree. */
function allTags(nodes: HtmlNode[]): string[] {
  const out: string[] = [];
  const walk = (ns: HtmlNode[]) => {
    for (const n of ns) {
      if (n.type === "element") {
        out.push(n.tag);
        walk(n.children);
      }
    }
  };
  walk(nodes);
  return out;
}

/** Collect concatenated text of a node tree. */
function allText(nodes: HtmlNode[]): string {
  let out = "";
  const walk = (ns: HtmlNode[]) => {
    for (const n of ns) {
      if (n.type === "text") out += n.value;
      else walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

describe("sanitizeNodes — hard-blocked tags", () => {
  it("drops <script> and its subtree", () => {
    const out = parseAndSanitizeHtml("<div>ok<script>alert(1)</script></div>");
    expect(allTags(out)).toEqual(["div"]);
    expect(allText(out)).toBe("ok");
    expect(allText(out)).not.toContain("alert");
  });

  it("drops <style>, <iframe>, <object>, <embed>, <form>", () => {
    for (const tag of ["style", "iframe", "object", "embed", "form"]) {
      const out = parseAndSanitizeHtml(`<p>x</p><${tag}>evil</${tag}>`);
      expect(allTags(out)).not.toContain(tag);
    }
  });
});

describe("sanitizeNodes — attribute scrubbing", () => {
  it("strips all on* event handlers", () => {
    const out = parseAndSanitizeHtml(
      '<a href="https://x" onclick="steal()" onmouseover="x">hi</a>',
    );
    const a = el(out[0]);
    expect(a.attrs.href).toBe("https://x");
    expect(a.attrs.onclick).toBeUndefined();
    expect(a.attrs.onmouseover).toBeUndefined();
  });

  it("rejects javascript:/file:/data: hrefs (drops the attr)", () => {
    const js = el(
      parseAndSanitizeHtml('<a href="javascript:alert(1)">x</a>')[0],
    );
    expect(js.attrs.href).toBeUndefined();
    const file = el(
      parseAndSanitizeHtml('<a href="file:///etc/passwd">x</a>')[0],
    );
    expect(file.attrs.href).toBeUndefined();
    const data = el(
      parseAndSanitizeHtml('<img src="data:image/png;base64,AAAA">')[0],
    );
    expect(data.attrs.src).toBeUndefined();
  });

  it("keeps allow-listed attrs and drops unknown attrs", () => {
    const out = el(
      parseAndSanitizeHtml(
        '<img src="https://x/a.png" alt="A" width="100" data-x="y">',
      )[0],
    );
    expect(out.attrs.src).toBe("https://x/a.png");
    expect(out.attrs.alt).toBe("A");
    expect(out.attrs.width).toBe("100");
    expect(out.attrs["data-x"]).toBeUndefined();
  });
});

describe("sanitizeNodes — unknown tags degrade gracefully", () => {
  it("drops an unknown tag but keeps its text children", () => {
    const out = parseAndSanitizeHtml("<marquee>hello <b>bold</b></marquee>");
    expect(allTags(out)).toEqual(["b"]);
    expect(allText(out)).toBe("hello bold");
  });
});

describe("sanitizeNodes — inline svg subtree preserved", () => {
  it("keeps svg + child path nodes (not in global allow-list)", () => {
    const out = parseAndSanitizeHtml(
      '<svg width="170" height="32" viewBox="0 0 170 32"><path d="M0 0h10"/></svg>',
    );
    const svg = el(out[0]);
    expect(svg.tag).toBe("svg");
    expect(svg.attrs.width).toBe("170");
    expect(el(svg.children[0]).tag).toBe("path");
  });

  it("strips on* handlers inside svg", () => {
    const out = parseAndSanitizeHtml(
      '<svg onload="x"><path d="M0 0" onclick="y"/></svg>',
    );
    const svg = el(out[0]);
    expect(svg.attrs.onload).toBeUndefined();
    expect(el(svg.children[0]).attrs.onclick).toBeUndefined();
  });
});

describe("SECURITY regression — </script> + javascript: payload neutralized", () => {
  it("neutralizes a combined injection payload", () => {
    const payload =
      "<div>safe</div><script>document.cookie</script>" +
      '<a href="javascript:fetch(\'//evil\')" onclick="x()">click</a>' +
      "</script><img src=x onerror=alert(1)>";
    const out = parseAndSanitizeHtml(payload);

    // No <script> survives anywhere.
    expect(allTags(out)).not.toContain("script");
    // The malicious script body text is gone.
    expect(allText(out)).not.toContain("document.cookie");

    // The <a> is kept but its javascript: href and onclick are stripped.
    const anchor = out.find(
      (n): n is ElementNode => n.type === "element" && n.tag === "a",
    );
    expect(anchor).toBeDefined();
    expect(anchor!.attrs.href).toBeUndefined();
    expect(anchor!.attrs.onclick).toBeUndefined();

    // The <img onerror> handler is stripped.
    const img = out.find(
      (n): n is ElementNode => n.type === "element" && n.tag === "img",
    );
    if (img) {
      expect(img.attrs.onerror).toBeUndefined();
    }
  });
});

describe("sanitizeNodes — idempotence with raw parse", () => {
  it("sanitizeNodes(parseHtmlToNodes(x)) === parseAndSanitizeHtml(x)", () => {
    const html = '<p align="center">hi <b>x</b></p>';
    expect(sanitizeNodes(parseHtmlToNodes(html))).toEqual(
      parseAndSanitizeHtml(html),
    );
    void tx;
  });
});
