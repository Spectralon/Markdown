/**
 * Unit tests for isSvgUrl (Fix 4 / FIX-P1).
 */
import { describe, it, expect } from "@jest/globals";
import { isSvgUrl } from "@/domain";

describe("isSvgUrl", () => {
  it("true for explicit .svg extension", () => {
    expect(isSvgUrl("https://example.com/logo.svg")).toBe(true);
    expect(isSvgUrl("https://example.com/a/b/c.SVG")).toBe(true);
  });

  it("ignores query/hash when checking extension", () => {
    expect(isSvgUrl("https://example.com/logo.svg?v=2")).toBe(true);
    expect(isSvgUrl("https://example.com/logo.svg#frag")).toBe(true);
  });

  it("true for shields.io badge endpoints (no extension)", () => {
    expect(isSvgUrl("https://img.shields.io/npm/v/mermaid")).toBe(true);
    expect(isSvgUrl("https://shields.io/badge/build-passing-green")).toBe(true);
  });

  it("true for codecov graph badges", () => {
    expect(
      isSvgUrl("https://codecov.io/gh/org/repo/branch/main/graph/badge.svg"),
    ).toBe(true);
    expect(isSvgUrl("https://codecov.io/gh/org/repo/badge")).toBe(true);
  });

  it("true for argos-ci status badges", () => {
    expect(isSvgUrl("https://argos-ci.com/badge?token=abc")).toBe(true);
  });

  it("true for OpenSSF scorecard badges", () => {
    expect(
      isSvgUrl(
        "https://api.securityscorecards.dev/projects/github.com/o/r/badge",
      ),
    ).toBe(true);
  });

  it("true for GitHub Actions workflow badge svgs", () => {
    expect(
      isSvgUrl("https://github.com/o/r/actions/workflows/ci.yml/badge.svg"),
    ).toBe(true);
    expect(isSvgUrl("https://github.com/o/r/workflows/CI/badge.svg")).toBe(
      true,
    );
  });

  it("true for a generic /badge path segment", () => {
    expect(isSvgUrl("https://example.com/status/badge")).toBe(true);
  });

  it("false for raster images", () => {
    expect(isSvgUrl("https://example.com/photo.png")).toBe(false);
    expect(isSvgUrl("https://example.com/photo.jpg")).toBe(false);
    expect(
      isSvgUrl("https://raw.githubusercontent.com/o/r/main/img/x.png"),
    ).toBe(false);
  });

  it("false for empty / non-string", () => {
    expect(isSvgUrl("")).toBe(false);
    // @ts-expect-error runtime guard
    expect(isSvgUrl(undefined)).toBe(false);
  });
});
