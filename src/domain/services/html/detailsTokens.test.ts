/**
 * Unit tests for reassociateDetailsTokens (ARCHITECTURE.md §11.6 / C7).
 *
 * Pure TS — no markdown-it / React / RN. We inject a plain-object `Token`
 * factory matching markdown-it's `new Token(type, tag, nesting)` shape and a
 * trivial inline parser, so the re-association logic is exercised in isolation.
 */
import { describe, it, expect } from "@jest/globals";
import { reassociateDetailsTokens } from "@/domain";
import type { DetailsToken, TokenFactory } from "@/domain";

/** Plain-object stand-in for markdown-it's Token (incl. attrSet). */
const makeToken: TokenFactory = (type, tag, nesting) => {
  const attrs: [string, string][] = [];
  return {
    type,
    tag,
    nesting,
    block: false,
    content: "",
    children: undefined,
    attrs,
    attrSet(name: string, value: string) {
      attrs.push([name, value]);
    },
  } as DetailsToken;
};

/** Build a minimal html_block token. */
const htmlBlock = (content: string): DetailsToken =>
  ({
    type: "html_block",
    tag: "",
    nesting: 0,
    block: true,
    content,
  }) as DetailsToken;

/** Build a generic block token (e.g. a stand-in for a bullet_list run). */
const block = (type: string, nesting: number): DetailsToken =>
  ({ type, tag: "", nesting, block: true, content: "" }) as DetailsToken;

/** Trivial inline parser: records that it ran by pushing one text child. */
const parseInline = (content: string, children: unknown[]) => {
  children.push({ type: "text", content });
};

describe("reassociateDetailsTokens", () => {
  it("folds a blank-line-split <details> into a nested run", () => {
    const tokens: DetailsToken[] = [
      htmlBlock("<details>\n<summary>Expand contents</summary>\n"),
      block("bullet_list_open", 1),
      block("inline", 0),
      block("bullet_list_close", -1),
      htmlBlock("</details>\n"),
    ];

    const out = reassociateDetailsTokens(tokens, makeToken, parseInline);

    const types = out.map((t) => t.type);
    expect(types).toEqual([
      "details_open",
      "summary_open",
      "inline",
      "summary_close",
      "bullet_list_open",
      "inline",
      "bullet_list_close",
      "details_close",
    ]);
    expect(out[0].nesting).toBe(1);
    expect(out[out.length - 1].nesting).toBe(-1);
  });

  it("extracts and inline-parses the summary content", () => {
    const tokens: DetailsToken[] = [
      htmlBlock("<details>\n<summary>Expand contents</summary>\n"),
      block("paragraph_open", 1),
      htmlBlock("</details>\n"),
    ];

    const out = reassociateDetailsTokens(tokens, makeToken, parseInline);
    const inline = out.find(
      (t) => t.type === "inline" && t.content === "Expand contents",
    );
    expect(inline).toBeDefined();
    expect((inline!.children as unknown[]).length).toBe(1);
  });

  it("moves the in-between body blocks VERBATIM (links not flattened)", () => {
    const listOpen = block("bullet_list_open", 1);
    const linkInline = block("inline", 0);
    const listClose = block("bullet_list_close", -1);
    const tokens: DetailsToken[] = [
      htmlBlock("<details>\n<summary>X</summary>\n"),
      listOpen,
      linkInline,
      listClose,
      htmlBlock("</details>"),
    ];

    const out = reassociateDetailsTokens(tokens, makeToken, parseInline);
    // Same object identities → moved, not reconstructed/flattened.
    expect(out).toContain(listOpen);
    expect(out).toContain(linkInline);
    expect(out).toContain(listClose);
  });

  it("preserves the `open` attribute on <details open>", () => {
    const tokens: DetailsToken[] = [
      htmlBlock("<details open>\n<summary>X</summary>\n"),
      block("paragraph_open", 1),
      htmlBlock("</details>"),
    ];
    const out = reassociateDetailsTokens(tokens, makeToken, parseInline);
    const dOpen = out[0];
    expect(dOpen.type).toBe("details_open");
    expect((dOpen as any).attrs).toContainEqual(["open", ""]);
  });

  it("LEAVES a well-formed single-block <details> untouched (C7 path)", () => {
    const single = htmlBlock(
      "<details><summary>X</summary><p>TOC</p></details>",
    );
    const tokens: DetailsToken[] = [single];
    const out = reassociateDetailsTokens(tokens, makeToken, parseInline);
    expect(out).toEqual([single]);
    expect(out[0].type).toBe("html_block");
  });

  it("leaves a multiline-but-balanced <details> block untouched", () => {
    const single = htmlBlock(
      "<details>\n<summary>X</summary>\n<p>TOC</p>\n</details>",
    );
    const out = reassociateDetailsTokens([single], makeToken, parseInline);
    expect(out).toEqual([single]);
  });

  it("leaves an unmatched <details> open (no close) untouched", () => {
    const open = htmlBlock("<details>\n<summary>X</summary>\n");
    const para = block("paragraph_open", 1);
    const out = reassociateDetailsTokens([open, para], makeToken, parseInline);
    expect(out).toEqual([open, para]);
  });

  it("handles a details with NO summary (body-only)", () => {
    const tokens: DetailsToken[] = [
      htmlBlock("<details>\n"),
      block("paragraph_open", 1),
      htmlBlock("</details>"),
    ];
    const out = reassociateDetailsTokens(tokens, makeToken, parseInline);
    expect(out.map((t) => t.type)).toEqual([
      "details_open",
      "paragraph_open",
      "details_close",
    ]);
  });

  it("re-associates MULTIPLE split details runs in one document", () => {
    const tokens: DetailsToken[] = [
      htmlBlock("<details>\n<summary>A</summary>\n"),
      block("paragraph_open", 1),
      htmlBlock("</details>"),
      htmlBlock("<details>\n<summary>B</summary>\n"),
      block("paragraph_open", 1),
      htmlBlock("</details>"),
    ];
    const out = reassociateDetailsTokens(tokens, makeToken, parseInline);
    const opens = out.filter((t) => t.type === "details_open");
    const closes = out.filter((t) => t.type === "details_close");
    expect(opens).toHaveLength(2);
    expect(closes).toHaveLength(2);
  });

  it("does not require an inline parser (summary still carries text)", () => {
    const tokens: DetailsToken[] = [
      htmlBlock("<details>\n<summary>X</summary>\n"),
      block("paragraph_open", 1),
      htmlBlock("</details>"),
    ];
    const out = reassociateDetailsTokens(tokens, makeToken);
    const inline = out.find((t) => t.type === "inline");
    expect(inline?.content).toBe("X");
    expect(inline?.children).toEqual([]);
  });
});
