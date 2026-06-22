/**
 * Unit tests for resolveImgSrc (ARCHITECTURE.md §11.11, C6).
 */
import { describe, it, expect } from "@jest/globals";
import { resolveImgSrc } from "@/domain";

describe("resolveImgSrc", () => {
  it("http(s) absolute → remote with uri", () => {
    expect(resolveImgSrc("https://img.shields.io/npm/v/mermaid")).toEqual({
      kind: "remote",
      uri: "https://img.shields.io/npm/v/mermaid",
    });
    expect(resolveImgSrc("http://x.com/a.png").kind).toBe("remote");
  });

  it("relative ./img/... → unresolvable (C6)", () => {
    expect(resolveImgSrc("./img/header.png")).toEqual({ kind: "unresolvable" });
    expect(resolveImgSrc("img/header.png").kind).toBe("unresolvable");
    expect(resolveImgSrc("../x.png").kind).toBe("unresolvable");
    expect(resolveImgSrc("/abs/path.png").kind).toBe("unresolvable");
  });

  it("data:/javascript:/empty → unresolvable", () => {
    expect(resolveImgSrc("data:image/png;base64,AAAA").kind).toBe(
      "unresolvable",
    );
    expect(resolveImgSrc("javascript:alert(1)").kind).toBe("unresolvable");
    expect(resolveImgSrc("").kind).toBe("unresolvable");
    expect(resolveImgSrc(undefined).kind).toBe("unresolvable");
  });
});
