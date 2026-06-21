/**
 * Unit tests for `slugify` (GitHub-flavoured heading slug).
 *
 * This is the EXACT function that produces the `markdown-link-<slug>` testIDs
 * the Detox `back-button`/link flows rely on, so these cases lock the contract
 * byte-for-byte. Pure TS — no RN/Expo, runs in the node test environment.
 */
import { describe, it, expect } from "@jest/globals";

import { slugify } from "@/domain";

describe("slugify", () => {
  it("lowercases and hyphenates spaces", () => {
    expect(slugify("Features")).toBe("features");
    expect(slugify("Getting Started")).toBe("getting-started");
  });

  it("collapses runs of whitespace into a single hyphen", () => {
    expect(slugify("Building   for   Debug")).toBe("building-for-debug");
    expect(slugify("a\t b\n c")).toBe("a-b-c");
  });

  it("strips punctuation that is not a word char, space or hyphen", () => {
    // The documented example: the slash is stripped, so the words join.
    expect(slugify("Building for Debug/Release")).toBe(
      "building-for-debugrelease",
    );
    expect(slugify("What's new?!")).toBe("whats-new");
    // "C++ & Rust" -> strip "+", "+", "&" -> "c  rust" (the gap collapses to
    // ONE hyphen because \s+ matches the whole run, including the spaces that
    // had surrounded the removed "&").
    expect(slugify("C++ & Rust")).toBe("c-rust");
  });

  it("preserves existing hyphens and underscores (\\w includes _)", () => {
    expect(slugify("co-located")).toBe("co-located");
    expect(slugify("snake_case heading")).toBe("snake_case-heading");
  });

  it("trims leading/trailing whitespace before slugging", () => {
    expect(slugify("  Padded Title  ")).toBe("padded-title");
  });

  it("keeps unicode word chars lowercased (regex \\w is ASCII-only so accents drop)", () => {
    // \w in JS regex is [A-Za-z0-9_]; accented letters are not word chars and
    // are stripped — documents the actual (legacy) behavior, not an aspiration.
    expect(slugify("Café Menu")).toBe("caf-menu");
  });

  it("returns empty string for whitespace/punctuation-only input", () => {
    expect(slugify("   ")).toBe("");
    expect(slugify("!!!")).toBe("");
  });

  it("matches the testID derivation used by MarkdownViewer (href without leading #)", () => {
    const href = "#Getting Started";
    expect(`markdown-link-${slugify(href.replace(/^#/, ""))}`).toBe(
      "markdown-link-getting-started",
    );
  });
});
