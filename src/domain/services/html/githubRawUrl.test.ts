/**
 * Unit tests for rewriteGithubBlobToRaw (Fix 5 / FIX-P1).
 */
import { describe, it, expect } from "@jest/globals";
import { rewriteGithubBlobToRaw } from "@/domain";

describe("rewriteGithubBlobToRaw", () => {
  it("rewrites github.com /blob/ → raw.githubusercontent.com", () => {
    expect(
      rewriteGithubBlobToRaw(
        "https://github.com/mermaid-js/mermaid/blob/develop/img/header.png",
      ),
    ).toBe(
      "https://raw.githubusercontent.com/mermaid-js/mermaid/develop/img/header.png",
    );
  });

  it("handles www. and http", () => {
    expect(
      rewriteGithubBlobToRaw("http://www.github.com/o/r/blob/main/a.png"),
    ).toBe("https://raw.githubusercontent.com/o/r/main/a.png");
  });

  it("strips ?raw=true query", () => {
    expect(
      rewriteGithubBlobToRaw("https://github.com/o/r/blob/main/a.png?raw=true"),
    ).toBe("https://raw.githubusercontent.com/o/r/main/a.png");
    expect(
      rewriteGithubBlobToRaw("https://github.com/o/r/blob/main/a.png?raw=1"),
    ).toBe("https://raw.githubusercontent.com/o/r/main/a.png");
  });

  it("leaves non-blob github URLs unchanged", () => {
    const u = "https://github.com/o/r/raw/main/a.png";
    expect(rewriteGithubBlobToRaw(u)).toBe(u);
  });

  it("leaves already-raw URLs unchanged", () => {
    const u = "https://raw.githubusercontent.com/o/r/main/a.png";
    expect(rewriteGithubBlobToRaw(u)).toBe(u);
  });

  it("leaves unrelated URLs unchanged", () => {
    const u = "https://img.shields.io/npm/v/mermaid";
    expect(rewriteGithubBlobToRaw(u)).toBe(u);
  });

  it("returns non-strings/empty unchanged (defensive)", () => {
    expect(rewriteGithubBlobToRaw("")).toBe("");
    // @ts-expect-error runtime guard
    expect(rewriteGithubBlobToRaw(undefined)).toBe(undefined);
  });
});
