/**
 * Unit tests for the pure mermaid domain helpers (ARCHITECTURE.md §10.9).
 *
 * Pure TS — no React/RN/WebView and NO inlined mermaid source (passed in as a
 * tiny string), so this suite stays fast and native-free.
 */
import { describe, it, expect } from "@jest/globals";
import { isMermaidFence, getMermaidTheme, buildMermaidHtml } from "@/domain";

describe("isMermaidFence", () => {
  it("matches 'mermaid' case-insensitively and trimmed", () => {
    expect(isMermaidFence("mermaid")).toBe(true);
    expect(isMermaidFence("MERMAID")).toBe(true);
    expect(isMermaidFence("Mermaid")).toBe(true);
    expect(isMermaidFence("  mermaid  ")).toBe(true);
    expect(isMermaidFence("\tmermaid\n")).toBe(true);
  });

  it("rejects non-mermaid languages and falsy input", () => {
    expect(isMermaidFence("js")).toBe(false);
    expect(isMermaidFence("javascript")).toBe(false);
    expect(isMermaidFence("ts")).toBe(false);
    expect(isMermaidFence("mermaidish")).toBe(false);
    expect(isMermaidFence("")).toBe(false);
    expect(isMermaidFence(undefined)).toBe(false);
  });
});

describe("getMermaidTheme", () => {
  it("maps isDark → theme name", () => {
    expect(getMermaidTheme(true)).toBe("dark");
    expect(getMermaidTheme(false)).toBe("default");
  });
});

describe("buildMermaidHtml", () => {
  const base = {
    isDark: false,
    backgroundColor: "#ffffff",
    textColor: "#1a1a2e",
    mermaidJs: "/*__MERMAID_JS_STUB__*/",
  };

  it("embeds the JSON-encoded diagram code", () => {
    const code = "flowchart TD\n  A-->B";
    const html = buildMermaidHtml({ ...base, code });
    // `<` is additionally escaped to \u003c (see below); this benign code has
    // none, so plain JSON.stringify is the injected literal.
    expect(html).toContain(`var code = ${JSON.stringify(code)};`);
  });

  it("embeds the trusted mermaidJs source", () => {
    const html = buildMermaidHtml({ ...base, code: "graph TD; A-->B" });
    expect(html).toContain("/*__MERMAID_JS_STUB__*/");
  });

  it("uses only the whitelisted theme literal (default for light)", () => {
    const html = buildMermaidHtml({ ...base, isDark: false, code: "a" });
    expect(html).toContain('theme: "default"');
    expect(html).not.toContain('theme: "dark"');
  });

  it("uses the dark theme literal when isDark", () => {
    const html = buildMermaidHtml({ ...base, isDark: true, code: "a" });
    expect(html).toContain('theme: "dark"');
    expect(html).not.toContain('theme: "default"');
  });

  it("applies background and text colours", () => {
    const html = buildMermaidHtml({
      ...base,
      backgroundColor: "#282a36",
      textColor: "#f8f8f2",
      code: "a",
    });
    expect(html).toContain("#282a36");
    expect(html).toContain("#f8f8f2");
  });

  it("posts a height message and an error message in the JS contract", () => {
    const html = buildMermaidHtml({ ...base, code: "a" });
    expect(html).toContain("type: 'height'");
    expect(html).toContain("type: 'error'");
    expect(html).toContain("document.body.scrollHeight");
    expect(html).toContain("window.ReactNativeWebView.postMessage");
    expect(html).toContain("requestAnimationFrame");
    expect(html).toContain("securityLevel: 'strict'");
    expect(html).toContain("startOnLoad: false");
  });
  it("safely escapes a malicious </script> + backtick + ${} payload", () => {
    // A payload that would break out of the <script> and/or a template literal
    // if naively concatenated.
    const payload = "</script><script>alert(1)</script>`${process.env.SECRET}`";
    const html = buildMermaidHtml({ ...base, code: payload });

    // The injected literal is JSON.stringify(payload) with every `<` further
    // escaped to \u003c so an HTML parser can't see a closing tag inside it.
    const expectedLiteral = `var code = ${JSON.stringify(payload).replace(
      /</g,
      "\\u003c",
    )};`;
    expect(html).toContain(expectedLiteral);

    // The injected code literal contains NO raw `<` at all → no breakout.
    expect(expectedLiteral).not.toContain("<");
    expect(expectedLiteral).toContain("\\u003c");

    // The ONLY raw `</script>` occurrences in the whole document are our two
    // own legitimate closing tags (inlined-source script + bootstrap script);
    // the payload contributes none.
    const rawCloseTags = (html.match(/<\/script>/g) || []).length;
    expect(rawCloseTags).toBe(2);

    // The backtick and `${` survive only inside the (escaped) JS string
    // literal, never as live template syntax: `code` is a normal "..." string.
    expect(html).toContain('var code = "');
  });

  it("handles empty code by JSON-stringifying an empty string", () => {
    const html = buildMermaidHtml({ ...base, code: "" });
    expect(html).toContain('var code = "";');
  });
});
