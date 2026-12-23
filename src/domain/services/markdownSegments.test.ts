/**
 * Unit tests for the virtualized-rendering segment splitter
 * (`markdownSegments.ts`).
 *
 * The splitter cuts a markdown document into top-level segments for
 * FlatList-based virtualized rendering WITHOUT breaking CommonMark
 * structures. These tests are the contract:
 *  - fenced code (blank lines inside) stays in ONE segment,
 *  - nested-looking fences (``` inside ~~~ and vice versa) are respected,
 *  - loose lists (blank line between items) stay in ONE segment,
 *  - lists end at a blank line followed by non-list non-indented content,
 *  - indented continuations keep a list together,
 *  - blockquotes stay together across blank `>` lines; a blank line WITHOUT
 *    `>` followed by non-quote content ends the quote segment,
 *  - unbalanced `<details>` HTML stays together across internal blank lines
 *    (the app's `details_reassoc` core rule needs the whole run in ONE
 *    markdown-it parse),
 *  - tables stay together; a blank line after a table splits table+paragraph,
 *  - setext headings stay with their text line; thematic breaks are own
 *    segments; ATX headings are single-line segments,
 *  - multi-paragraph block-math runs (`$$` / body / `$$` as separate
 *    blank-line-separated paragraphs) stay in ONE segment so
 *    `createMathBlockRule`'s look-ahead merge keeps working,
 *  - CRLF input is tolerated (normalized to \n),
 *  - empty/whitespace documents yield [],
 *  - rejoining segments with "\n\n" re-parses to an EQUIVALENT token stream.
 *
 * `buildHeadingSegmentMap` (slug -> segmentIndex for anchor scrolling) is
 * tested at the bottom: ATX + setext + single-line HTML headings, fence
 * exclusion, duplicate-slug last-wins, inline-markup stripping.
 */
import { describe, it, expect } from "@jest/globals";

import {
  splitMarkdownSegments,
  buildHeadingSegmentMap,
} from "./markdownSegments";
import { createMathBlockRule } from "./latex";

/**
 * markdown-it ships no type declarations at the repo root (the rendering
 * library carries `@types/markdown-it` as a DEV dependency, invisible here),
 * so require it with a minimal structural type — the test only needs
 * `parse()` + the core ruler for the block-math rule.
 */
interface TestMarkdownIt {
  parse(text: string, env: unknown): {
    type: string;
    tag: string;
    nesting: number;
    content: string;
  }[];
  core: {
    ruler: {
      before(name: string, insert: string, rule: (state: any) => void): void;
    };
  };
}
// eslint-disable-next-line @typescript-eslint/no-var-requires
const MarkdownIt: (options: Record<string, unknown>) => TestMarkdownIt =
  require("markdown-it");

/** Parse to a normalized [type, tag, nesting, content] stream (map excluded —
 *  line numbers legitimately shift when segments are rejoined). */
function tokenStream(md: TestMarkdownIt, text: string): unknown[][] {
  const tokens = md.parse(text, {});
  return tokens.map((t) => [t.type, t.tag, t.nesting, t.content]);
}

/** Parser configured like the app's (typographer + linkify + html + block math). */
function makeParser(): TestMarkdownIt {
  const md = MarkdownIt({ typographer: true, linkify: true, html: true });
  md.core.ruler.before("inline", "math_block", createMathBlockRule());
  return md;
}

describe("splitMarkdownSegments", () => {
  it("returns [] for an empty document", () => {
    expect(splitMarkdownSegments("")).toEqual([]);
  });

  it("returns [] for a whitespace-only document", () => {
    expect(splitMarkdownSegments("   \n\t\n  \r\n  ")).toEqual([]);
  });

  it("keeps a document with no blank lines as one segment", () => {
    const doc = "# Title\nsome text\n- item\nmore text";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("splits blank-line-separated paragraphs", () => {
    const segments = splitMarkdownSegments("para one\n\npara two\n\npara three");
    expect(segments).toEqual(["para one", "para two", "para three"]);
  });

  it("collapses runs of multiple blank lines between blocks", () => {
    const segments = splitMarkdownSegments("a\n\n\n\nb");
    expect(segments).toEqual(["a", "b"]);
  });

  it("does not split inside a fenced code block with blank lines", () => {
    const doc = "intro\n\n```js\nconst a = 1;\n\n\nconst b = 2;\n```\n\noutro";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([
      "intro",
      "```js\nconst a = 1;\n\n\nconst b = 2;\n```",
      "outro",
    ]);
  });

  it("does not split ~~~ fences with blank lines inside", () => {
    const doc = "~~~\nline1\n\nline2\n~~~\n\nafter";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["~~~\nline1\n\nline2\n~~~", "after"]);
  });

  it("respects nested-looking fences: ``` inside ~~~ is content", () => {
    const doc = "~~~\n```js\nnested backticks\n```\n~~~\n\nafter";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["~~~\n```js\nnested backticks\n```\n~~~", "after"]);
  });

  it("respects nested-looking fences: ~~~ inside ``` is content", () => {
    const doc = "```\n~~~not a fence\n~~~\n```\n\nafter";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["```\n~~~not a fence\n~~~\n```", "after"]);
  });

  it("closes a fence only on a same-char fence of >= opener length", () => {
    // A 4-backtick fence: a 3-backtick line inside is content, the 4-backtick
    // line closes it.
    const doc = "````\n```\ninner\n````\n\nafter";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["````\n```\ninner\n````", "after"]);
  });

  it("keeps a loose list (blank line between items) in ONE segment", () => {
    const doc = "- a\n\n- b\n\n- c";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("keeps a loose ordered list in ONE segment", () => {
    const doc = "1. a\n\n2. b\n\n3. c";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("keeps a tight list in ONE segment", () => {
    const doc = "- a\n- b\n- c";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("ends a list at a blank line followed by plain content", () => {
    const doc = "- a\n- b\n\na paragraph after the list";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["- a\n- b", "a paragraph after the list"]);
  });

  it("continues a list across a blank line into an indented continuation", () => {
    const doc = "- item\n\n    indented continuation (code block in item)";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("continues a list across a blank line into 2-space indented content", () => {
    const doc = "- item\n\n  more item text";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("keeps nested lists (blank line between levels) in ONE segment", () => {
    const doc = "- a\n  - nested\n\n- b";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("ends a list at a blank line followed by a fence", () => {
    const doc = "- a\n\n```\ncode\n```";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["- a", "```\ncode\n```"]);
  });

  it("keeps a blockquote with internal blank > lines in ONE segment", () => {
    const doc = "> line1\n>\n> line2\n>\n> line3";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("keeps a blockquote together across a truly blank line when quotes follow", () => {
    const doc = "> a\n\n> b";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("ends a blockquote at a blank line followed by non-quote content", () => {
    const doc = "> quoted\n\nplain paragraph";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["> quoted", "plain paragraph"]);
  });

  it("ends a blockquote at a blank line followed by a list", () => {
    const doc = "> quoted\n\n- item";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["> quoted", "- item"]);
  });

  it("keeps a multi-line <details> with blank lines inside in ONE segment", () => {
    const doc = [
      "<details>",
      "<summary>Click me</summary>",
      "",
      "body text one",
      "",
      "body text two",
      "",
      "</details>",
    ].join("\n");
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("keeps a <details> whose body contains markdown (lists/paragraphs) together", () => {
    // The app's details_reassoc core rule re-associates blank-line-split
    // siblings WITHIN one parse — the whole run must live in ONE segment.
    const doc = [
      "<details>",
      "<summary>Table of contents</summary>",
      "",
      "- [Intro](#intro)",
      "- [Methods](#methods)",
      "",
      "</details>",
    ].join("\n");
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("splits a complete <details> from a following paragraph (real paragraph break)", () => {
    const doc = "<details>\n<summary>s</summary>\nbody\n</details>\n\na paragraph";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([
      "<details>\n<summary>s</summary>\nbody\n</details>",
      "a paragraph",
    ]);
  });

  it("splits an unbalanced html block at a blank line followed by plain content", () => {
    // CommonMark type-6 html blocks end at a blank line — splitting here
    // matches the parser exactly.
    const doc = "<div>\nhtml part\n\nplain text\n\n</div>";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["<div>\nhtml part", "plain text", "</div>"]);
  });

  it("keeps a table with a blank line after it split from the following paragraph", () => {
    const doc = "| a | b |\n| --- | --- |\n| 1 | 2 |\n\nafter the table";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([
      "| a | b |\n| --- | --- |\n| 1 | 2 |",
      "after the table",
    ]);
  });

  it("keeps setext headings (text + underline) with their text line", () => {
    const doc = "Title\n=====\n\nbody text";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["Title\n=====", "body text"]);
  });

  it("keeps a setext heading with its text across a blank line after a fence", () => {
    // (A fence and a following setext heading WITHOUT a blank line between
    // them live in ONE segment — the splitter only cuts at blank-line
    // decisions; a segment may legally contain several blocks.)
    const doc = "```\ncode\n```\n\nSetext\n---\n\npara";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([
      "```\ncode\n```",
      "Setext\n---",
      "para",
    ]);
  });

  it("treats a thematic break after a blank line as its own segment", () => {
    const doc = "before\n\n---\n\nafter";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["before", "---", "after"]);
  });

  it("keeps ATX headings and paragraphs as separate segments", () => {
    const doc = "# Heading\n\nparagraph text";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["# Heading", "paragraph text"]);
  });

  it("keeps multi-paragraph block-math runs ($$ … $$) in ONE segment", () => {
    // Real-document style: the delimiters sit on their OWN paragraphs. The
    // app's createMathBlockRule look-ahead merge requires the whole run in
    // one markdown-it parse.
    const doc = "$$\n\n\\Phi_{1} = \\mu\\, Sp(t)\n\n$$\n\nwhere μ is …";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["$$\n\n\\Phi_{1} = \\mu\\, Sp(t)\n\n$$", "where μ is …"]);
  });

  it("keeps multi-paragraph \\[ … \\] math runs in ONE segment", () => {
    const doc = "\\[\n\nx^2\n\n\\]\n\nafter";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["\\[\n\nx^2\n\n\\]", "after"]);
  });

  it("merges consecutive math runs correctly (two runs, two chunks)", () => {
    const doc = "$$\n\nA\n\n$$\n\n$$\n\nB\n\n$$";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["$$\n\nA\n\n$$", "$$\n\nB\n\n$$"]);
  });

  it("keeps an unterminated math opener with the following plain paragraphs", () => {
    // No closer exists → the run stays literal; joining is parse-equivalent.
    const doc = "$$\n\nnever closed\n\nstill prose";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([doc]);
  });

  it("does not treat a paragraph merely CONTAINING $$ as a run opener", () => {
    const doc = "text $$ here\n\nmore text";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["text $$ here", "more text"]);
  });

  it("tolerates CRLF line endings", () => {
    const doc = "para one\r\n\r\n- a\r\n- b\r\n\r\n```\r\ncode\r\n\r\nmore\r\n```\r\n\r\nend";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual([
      "para one",
      "- a\n- b",
      "```\ncode\n\nmore\n```",
      "end",
    ]);
  });

  it("preserves order and drops empty segments", () => {
    const doc = "a\n\n\n\nb\n\n\n\nc";
    const segments = splitMarkdownSegments(doc);
    expect(segments).toEqual(["a", "b", "c"]);
    for (const s of segments) {
      expect(s.trim()).not.toBe("");
      expect(s.startsWith("\n")).toBe(false);
      expect(s.endsWith("\n")).toBe(false);
    }
  });

  it("rejoining segments with \\n\\n re-parses to an equivalent token stream (mixed doc)", () => {
    const md = makeParser();
    const doc = [
      "# Title",
      "",
      "intro para",
      "",
      "- a",
      "- b",
      "",
      "> quoted line",
      ">",
      "> more quote",
      "",
      "```js",
      "const x = 1;",
      "",
      "const y = 2;",
      "```",
      "",
      "| h1 | h2 |",
      "| -- | -- |",
      "| a  | b  |",
      "",
      "$$",
      "",
      "E = mc^2",
      "",
      "$$",
      "",
      "Setext",
      "======",
      "",
      "---",
      "",
      "<details>",
      "<summary>s</summary>",
      "",
      "body",
      "",
      "</details>",
      "",
      "final para",
    ].join("\n");
    const segments = splitMarkdownSegments(doc);
    // Sanity: no segment is empty; the fence/list/quote/details/formula-run
    // structures survived as single segments.
    expect(segments.every((s) => s.trim() !== "")).toBe(true);
    const rejoined = segments.join("\n\n");
    expect(tokenStream(md, rejoined)).toEqual(tokenStream(md, doc));
  });

  it("rejoin equivalence holds for a fence-heavy document", () => {
    const md = makeParser();
    const doc = [
      "```mermaid",
      "graph TD;",
      "A --> B;",
      "```",
      "",
      "text",
      "",
      "~~~",
      "```",
      "still inside tilde fence",
      "~~~",
      "",
      "end",
    ].join("\n");
    const segments = splitMarkdownSegments(doc);
    expect(tokenStream(md, segments.join("\n\n"))).toEqual(tokenStream(md, doc));
  });

  it("rejoin equivalence holds for a loose-list + math-run document", () => {
    const md = makeParser();
    const doc = [
      "- item one",
      "",
      "- item two with $x$ inline",
      "",
      "$$",
      "",
      "\\int_0^1 f",
      "",
      "$$",
      "",
      "1. ordered",
      "2. list",
      "",
      "trailing para",
    ].join("\n");
    const segments = splitMarkdownSegments(doc);
    expect(tokenStream(md, segments.join("\n\n"))).toEqual(tokenStream(md, doc));
  });
});

describe("buildHeadingSegmentMap", () => {
  it("returns {} for an empty document", () => {
    expect(buildHeadingSegmentMap([])).toEqual({});
  });

  it("maps ATX headings (slugified) to their segment index", () => {
    const segments = ["# Introduction", "text", "## Methods"];
    expect(buildHeadingSegmentMap(segments)).toEqual({
      introduction: 0,
      methods: 2,
    });
  });

  it("maps setext headings to their segment index", () => {
    const segments = ["Title\n=====", "body", "Sub\n---"];
    expect(buildHeadingSegmentMap(segments)).toEqual({
      title: 0,
      sub: 2,
    });
  });

  it("ignores headings inside fenced code blocks", () => {
    // ONE segment containing a fence with a heading-looking line inside.
    const segments = ["```\n# fake heading\n```"];
    expect(buildHeadingSegmentMap(segments)).toEqual({});
  });

  it("ignores ~~~ fenced headings too", () => {
    const segments = ["~~~\n## fake\n~~~"];
    expect(buildHeadingSegmentMap(segments)).toEqual({});
  });

  it("last-wins for duplicate slugs (matches the legacy onLayout registry)", () => {
    // The legacy headingPositionsRef registry was overwritten by every
    // heading's onLayout in document order → the LAST duplicate won.
    const dupes = ["# A", "text", "# A"];
    expect(buildHeadingSegmentMap(dupes)).toEqual({ a: 2 });
  });

  it("does not treat a leading thematic break as a setext underline", () => {
    const segments = ["---", "after"];
    expect(buildHeadingSegmentMap(segments)).toEqual({});
  });

  it("strips inline markdown from heading text before slugifying (extractText approximation)", () => {
    const segments = ["## **Bold** and [link](http://x) plus `code`"];
    expect(buildHeadingSegmentMap(segments)).toEqual({
      "bold-and-link-plus-code": 0,
    });
  });

  it("maps single-line HTML headings (<h1>..<h6>) to their segment index", () => {
    const segments = ["<h1>Html Title</h1>", "<p>x</p>", "<h3>Deep Head</h3>"];
    expect(buildHeadingSegmentMap(segments)).toEqual({
      "html-title": 0,
      "deep-head": 2,
    });
  });

  it("skips empty headings (# alone, ## with only spaces)", () => {
    const segments = ["#", "##   ", "# real"];
    expect(buildHeadingSegmentMap(segments)).toEqual({ real: 2 });
  });

  it("handles ATX closing sequences (## Title ##)", () => {
    const segments = ["## Closed ##"];
    expect(buildHeadingSegmentMap(segments)).toEqual({ closed: 0 });
  });

  it("ignores ATX without a space after the hashes (not a heading)", () => {
    const segments = ["#NotAHeading"];
    expect(buildHeadingSegmentMap(segments)).toEqual({});
  });
});