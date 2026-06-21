/**
 * Unit tests for classifyHref (ARCHITECTURE.md §11.11).
 */
import { describe, it, expect } from "@jest/globals";
import { classifyHref } from "@/domain";

describe("classifyHref", () => {
  it("classifies #anchor → anchor (strips leading #)", () => {
    expect(classifyHref("#features")).toEqual({
      kind: "anchor",
      value: "features",
    });
    expect(classifyHref("#flowchart-docs---live-editor").kind).toBe("anchor");
  });

  it("classifies http(s) → external", () => {
    expect(classifyHref("https://mermaid.ai/live/")).toEqual({
      kind: "external",
      value: "https://mermaid.ai/live/",
    });
    expect(classifyHref("HTTP://x.com").kind).toBe("external");
  });

  it("classifies mailto: → mailto", () => {
    expect(classifyHref("mailto:a@b.com").kind).toBe("mailto");
  });

  it("classifies javascript:/file:/data:/vbscript: → unsafe", () => {
    expect(classifyHref("javascript:alert(1)").kind).toBe("unsafe");
    expect(classifyHref("JavaScript:alert(1)").kind).toBe("unsafe");
    expect(classifyHref("file:///etc/passwd").kind).toBe("unsafe");
    expect(classifyHref("data:text/html,<x>").kind).toBe("unsafe");
    expect(classifyHref("vbscript:msgbox").kind).toBe("unsafe");
  });

  it("classifies relative (no scheme) → external", () => {
    expect(classifyHref("./docs/flowchart.html").kind).toBe("external");
    expect(classifyHref("img/header.png").kind).toBe("external");
  });

  it("classifies empty/undefined → unsafe", () => {
    expect(classifyHref("").kind).toBe("unsafe");
    expect(classifyHref(undefined).kind).toBe("unsafe");
    expect(classifyHref("   ").kind).toBe("unsafe");
  });
});
