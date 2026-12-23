/**
 * Unit tests for the pure LaTeX domain helpers (src/domain/services/latex.ts).
 *
 * Two halves:
 *  - the markdown-it RULES (block splitter + inline matcher), exercised
 *    through a real markdown-it@10 instance (the same version
 *    react-native-markdown-display uses — resolved from node_modules as its
 *    transitive dep) with ONLY the math rules registered;
 *  - the rendering/sizing helpers: renderLatexSvg runs the REAL lazily
 *    required mathjax-full engine (pure JS, node env — no native surface),
 *    while extractSvgFromContainer / parseSvgViewBox / computeFormulaSize are
 *    tested with fixed fake strings.
 *
 * Pure TS — no React/RN/Expo imports.
 */
import { describe, it, expect } from "@jest/globals";
import {
  renderLatexSvg,
  extractSvgFromContainer,
  parseSvgViewBox,
  computeFormulaSize,
  splitBlockMath,
  createMathBlockRule,
  createMathInlineRule,
  INLINE_HEIGHT_FACTOR,
  DISPLAY_HEIGHT_FACTOR,
} from "@/domain";

// ---------------------------------------------------------------------------
// markdown-it harness
// ---------------------------------------------------------------------------

interface MarkdownItLike {
  parse(src: string, env?: unknown): any[];
  core: {
    ruler: {
      before(name: string, ruleName: string, fn: (state: any) => void): void;
    };
  };
  inline: {
    ruler: {
      before(name: string, ruleName: string, fn: (state: any) => boolean): void;
    };
  };
}

/* eslint-disable @typescript-eslint/no-var-requires */
// markdown-it is NOT a direct dependency of this project — it arrives as the
// transitive dep of react-native-markdown-display (^10.0.0 → 10.0.0 hoisted).
// Requiring it here (instead of importing react-native-markdown-display, which
// drags React Native into the pure-node jest env) is safe: there is exactly
// one markdown-it consumer, so it is always hoisted to the root.
const MarkdownItCtor = require("markdown-it") as new (
  options?: Record<string, unknown>,
) => MarkdownItLike;
/* eslint-enable @typescript-eslint/no-var-requires */

function createMd(): MarkdownItLike {
  const md = new MarkdownItCtor();
  // Mirror MarkdownViewer.tsx registration: block rule BEFORE the core
  // `inline` rule; inline rule BEFORE `escape` (see latex.ts — registering
  // between escape and emphasis would make `\(...\)` impossible because the
  // escape rule consumes `\(` as a literal paren first).
  md.core.ruler.before("inline", "math_block", createMathBlockRule());
  md.inline.ruler.before("escape", "math_inline", createMathInlineRule());
  return md;
}

const md = createMd();

/** Token `type`s of the top-level stream. */
function topLevelTypes(src: string): string[] {
  return md.parse(src, {}).map((t) => t.type);
}

/** Children of the first `inline` token (paragraph inline run). */
function inlineChildren(src: string): any[] {
  const tokens = md.parse(src, {});
  const inlineTok = tokens.find((t) => t.type === "inline");
  return inlineTok ? inlineTok.children : [];
}

function typesOf(children: any[]): string[] {
  return children.map((c) => c.type);
}

// ---------------------------------------------------------------------------
// splitBlockMath (pure segment splitter)
// ---------------------------------------------------------------------------

describe("splitBlockMath", () => {
  it("finds a lone $$…$$ formula", () => {
    const segments = splitBlockMath("$$x$$");
    expect(segments).toEqual([{ kind: "math", latex: "x" }]);
  });

  it("keeps surrounding text and drops whitespace-only leftovers", () => {
    const segments = splitBlockMath("pre $$x$$ post");
    expect(segments).toEqual([
      { kind: "text", text: "pre " },
      { kind: "math", latex: "x" },
      { kind: "text", text: " post" },
    ]);
    // Whitespace-only leftover between two formulas is dropped.
    expect(splitBlockMath("$$a$$ $$b$$")).toEqual([
      { kind: "math", latex: "a" },
      { kind: "math", latex: "b" },
    ]);
  });

  it("handles multiline $$…$$ and \\[…\\]", () => {
    expect(splitBlockMath("$$\nx\n$$")).toEqual([{ kind: "math", latex: "\nx\n" }]);
    expect(splitBlockMath("\\[x^2\\]")).toEqual([
      { kind: "math", latex: "x^2" },
    ]);
    expect(
      splitBlockMath("text\n\\[\\sum_i a_i\\]\nmore"),
    ).toEqual([
      { kind: "text", text: "text\n" },
      { kind: "math", latex: "\\sum_i a_i" },
      { kind: "text", text: "\nmore" },
    ]);
  });

  it("returns null when there is no complete formula", () => {
    expect(splitBlockMath("plain text")).toBeNull();
    expect(splitBlockMath("$$")).toBeNull(); // empty
    expect(splitBlockMath("$$ $$")).toBeNull(); // whitespace-only latex
    expect(splitBlockMath("$$ unterminated")).toBeNull();
    expect(splitBlockMath("\\[ unterminated")).toBeNull();
    // Escaped delimiters are not delimiters.
    expect(splitBlockMath("\\$\\$x\\$\\$")).toBeNull();
    expect(splitBlockMath("a \\\\[b\\\\] c")).toBeNull();
  });

  it("keeps scanning past an invalid opener", () => {
    // Unterminated `\[` opener (no `\]` anywhere), then a valid `$$…$$`.
    expect(splitBlockMath("\\[ x $$y$$")).toEqual([
      { kind: "text", text: "\\[ x " },
      { kind: "math", latex: "y" },
    ]);
  });
});

// ---------------------------------------------------------------------------
// BLOCK rule (core ruler) — through a real markdown-it parse
// ---------------------------------------------------------------------------

describe("math_block rule", () => {
  it("$$x$$ alone in a paragraph becomes a single math_block token", () => {
    expect(topLevelTypes("$$x$$")).toEqual(["math_block"]);
    const [token] = md.parse("$$x$$", {});
    expect(token.content).toBe("x");
    expect(token.block).toBe(true);
  });

  it("$$…$$ may span lines", () => {
    expect(topLevelTypes("$$\nx + y\n$$")).toEqual(["math_block"]);
    const [token] = md.parse("$$\nx + y\n$$", {});
    expect(token.content).toBe("\nx + y\n");
  });

  it("\\[…\\] becomes a math_block token", () => {
    expect(topLevelTypes("\\[x^2\\]")).toEqual(["math_block"]);
  });

  it("text + block mix keeps normal paragraph handling for the text", () => {
    expect(topLevelTypes("before $$x$$ after")).toEqual([
      "paragraph_open",
      "inline",
      "paragraph_close",
      "math_block",
      "paragraph_open",
      "inline",
      "paragraph_close",
    ]);
    const tokens = md.parse("before $$x$$ after", {});
    expect(tokens[1].content).toBe("before ");
    expect(tokens[3].type).toBe("math_block");
    expect(tokens[3].content).toBe("x");
    expect(tokens[5].content).toBe(" after");
    // The leftover text keeps its inline children (normal paragraph parsing).
    expect(tokens[1].children.length).toBeGreaterThan(0);
  });

  it("leaves paragraphs without block math untouched", () => {
    expect(topLevelTypes("hello world")).toEqual([
      "paragraph_open",
      "inline",
      "paragraph_close",
    ]);
  });

  it("does NOT touch $$ inside a code fence", () => {
    const types = topLevelTypes("```\n$$x$$\n```");
    expect(types).toContain("fence");
    expect(types).not.toContain("math_block");
    const fence = md.parse("```\n$$x$$\n```", {})[0];
    expect(fence.content).toBe("$$x$$\n");
  });

  it("escaped \\$\\$ stays literal (no math_block)", () => {
    // markdown source: \$\$x\$\$
    expect(topLevelTypes("\\$\\$x\\$\\$")).not.toContain("math_block");
    // markdown source: a \\[b\\] c (escaped backslash + literal brackets)
    expect(topLevelTypes("a \\\\[b\\\\] c")).not.toContain("math_block");
  });

  it("does NOT split $$ inside a heading (headings keep inline handling)", () => {
    const types = topLevelTypes("## Title $$x$$");
    expect(types).toContain("heading_open");
    expect(types).not.toContain("math_block");
    // And the inline rule does not turn the $$ run into inline math either.
    const inlineTok = md.parse("## Title $$x$$", {}).find(
      (t) => t.type === "inline",
    );
    expect(typesOf(inlineTok.children)).not.toContain("math_inline");
  });
});

// ---------------------------------------------------------------------------
// math_block rule — MULTI-PARAGRAPH delimiters: "$$" on its own paragraph,
// the formula in the middle paragraph(s), "$$" on its own paragraph again
// (the style used by real documents, e.g. the 205 KB thermogasdynamics
// chapter sample). markdown-it emits three paragraph triplets for it, so the
// block rule needs a look-ahead merge across triplets.
// ---------------------------------------------------------------------------

describe("math_block rule (multi-paragraph delimiters)", () => {
  it("opener-only + formula + closer-only paragraphs merge into one math_block", () => {
    const src = "before\n\n$$\n\ntext\n\n$$\n\nafter";
    expect(topLevelTypes(src)).toEqual([
      "paragraph_open",
      "inline",
      "paragraph_close",
      "math_block",
      "paragraph_open",
      "inline",
      "paragraph_close",
    ]);
    const tokens = md.parse(src, {});
    const math = tokens.find((t) => t.type === "math_block");
    expect(math.content).toBe("text");
    expect(math.block).toBe(true);
    expect(tokens[1].content).toBe("before");
    expect(tokens[5].content).toBe("after");
  });

  it("\\[…\\] delimiters on separate paragraphs merge too", () => {
    const src = "\\[\n\nx^2 + y^2\n\n\\]";
    expect(topLevelTypes(src)).toEqual(["math_block"]);
    const [token] = md.parse(src, {});
    expect(token.content).toBe("x^2 + y^2");
  });

  it("joins MULTIPLE intermediate paragraphs with newlines", () => {
    const src = "$$\n\na\n\nb\n\nc\n\n$$";
    expect(topLevelTypes(src)).toEqual(["math_block"]);
    const [token] = md.parse(src, {});
    expect(token.content).toBe("a\nb\nc");
  });

  it("opener-only paragraph with NO closer leaves everything untouched", () => {
    const src = "$$\n\ntext\n\nmore";
    expect(topLevelTypes(src)).not.toContain("math_block");
    const bodies = md
      .parse(src, {})
      .filter((t) => t.type === "inline")
      .map((t) => t.content);
    expect(bodies).toEqual(["$$", "text", "more"]);
  });

  it("mismatched delimiters ($$ opener, \\] closer) stay untouched", () => {
    const src = "$$\n\ntext\n\n\\]";
    expect(topLevelTypes(src)).not.toContain("math_block");
    const bodies = md
      .parse(src, {})
      .filter((t) => t.type === "inline")
      .map((t) => t.content);
    expect(bodies).toEqual(["$$", "text", "\\]"]);
  });

  it("merges inside a blockquote (level-agnostic triplet scan)", () => {
    const src = "> $$\n>\n> x\n>\n> $$";
    expect(topLevelTypes(src)).toEqual([
      "blockquote_open",
      "math_block",
      "blockquote_close",
    ]);
    const math = md.parse(src, {}).find((t) => t.type === "math_block");
    expect(math.content).toBe("x");
  });

  it("only EXACT openers trigger the look-ahead (a paragraph merely containing $$ does not swallow later $$ runs)", () => {
    const src = "a $$ b\n\n$$\n\nc\n\n$$";
    expect(topLevelTypes(src)).toEqual([
      "paragraph_open",
      "inline",
      "paragraph_close",
      "math_block",
    ]);
    const tokens = md.parse(src, {});
    expect(tokens[1].content).toBe("a $$ b");
    expect(tokens[3].content).toBe("c");
  });

  it("an empty run ($$ paragraph directly followed by $$ paragraph) stays literal", () => {
    // Whitespace-only joined content = empty formula = "not math"
    // (consistent with splitBlockMath's empty-formula rule).
    const src = "$$\n\n$$";
    expect(topLevelTypes(src)).toEqual([
      "paragraph_open",
      "inline",
      "paragraph_close",
      "paragraph_open",
      "inline",
      "paragraph_close",
    ]);
  });

  it("a non-paragraph token between opener and closer stops the scan", () => {
    const src = "$$\n\n# Title\n\n$$";
    expect(topLevelTypes(src)).not.toContain("math_block");
  });
});

// ---------------------------------------------------------------------------
// INLINE rule (inline ruler)
// ---------------------------------------------------------------------------

describe("math_inline rule", () => {
  it("$E=mc^2$ becomes a math_inline token with the raw latex", () => {
    const children = inlineChildren("$E=mc^2$");
    expect(typesOf(children)).toEqual(["math_inline"]);
    expect(children[0].content).toBe("E=mc^2");
    expect(children[0].block).toBe(true);
  });

  it("\\(a+b\\) becomes a math_inline token", () => {
    const children = inlineChildren("\\(a+b\\)");
    expect(typesOf(children)).toEqual(["math_inline"]);
    expect(children[0].content).toBe("a+b");
    expect(children[0].block).toBe(true);
  });

  it("inline math flows between text runs", () => {
    // markdown content: Euler: $e^{i\pi}+1=0$ ok (the `\p` pair is skipped
    // by the closing-`$` scan, so the trailing `$` closes the formula).
    const children = inlineChildren("Euler: $e^{i\\pi}+1=0$ ok");
    expect(typesOf(children)).toEqual(["text", "math_inline", "text"]);
    expect(children[1].content).toBe("e^{i\\pi}+1=0");
  });

  it("`$x$` inside backticks stays a code span", () => {
    const children = inlineChildren("`$x$`");
    expect(typesOf(children)).toEqual(["code_inline"]);
    expect(children[0].content).toBe("$x$");
  });

  it("\\$ escaped dollar is NOT math", () => {
    // markdown source: \$5 — the escape rule consumes \$ first; the pending
    // buffer yields one literal text token "$5".
    const children = inlineChildren("\\$5");
    expect(typesOf(children)).not.toContain("math_inline");
    expect(children.map((c) => c.content).join("")).toBe("$5");
  });

  it("$a_b_c$ survives emphasis (rule runs before emphasis)", () => {
    const children = inlineChildren("$a_b_c$");
    expect(typesOf(children)).toEqual(["math_inline"]);
    expect(children[0].content).toBe("a_b_c");
    // The underscores were never tokenized as emphasis delimiters.
    expect(typesOf(children)).not.toContain("em");
    expect(typesOf(children)).not.toContain("strong");
  });

  it("digit guards: `$ 5` and `$5 … $` are not math", () => {
    expect(typesOf(inlineChildren("$ 5"))).not.toContain("math_inline");
    expect(typesOf(inlineChildren("$5 and $10"))).not.toContain("math_inline");
    expect(typesOf(inlineChildren("$5"))).not.toContain("math_inline");
    // They stay literal text.
    expect(inlineChildren("$ 5").map((c) => c.content).join("")).toBe("$ 5");
  });

  it("opening digit is allowed: `$0 \\le x \\le l_0 + l$` is math (pandoc semantics)", () => {
    // User-doc regression (2026-12-23): the old opening-digit guard left
    // `($0 \le x \le l_0 + l$)` literal in prose. Currency prose is still
    // literal via the closing digit guard (see the test above).
    expect(typesOf(inlineChildren("$0 \\le x \\le l_0 + l$"))).toContain(
      "math_inline",
    );
    expect(typesOf(inlineChildren("($0 \\le x \\le l_0 + l$)"))).toContain(
      "math_inline",
    );
  });

  it("closing digit guard: `$x$5` stays literal", () => {
    const children = inlineChildren("$x$5");
    expect(typesOf(children)).not.toContain("math_inline");
    expect(children.map((c) => c.content).join("")).toBe("$x$5");
  });

  it("`$ $` empty/whitespace content is not math", () => {
    expect(typesOf(inlineChildren("$ $"))).not.toContain("math_inline");
    expect(typesOf(inlineChildren("$$"))).not.toContain("math_inline");
    expect(typesOf(inlineChildren("\\(\\)"))).not.toContain("math_inline");
  });

  it("unterminated `$…` stays literal text", () => {
    const children = inlineChildren("open $x here");
    expect(typesOf(children)).not.toContain("math_inline");
    expect(children.map((c) => c.content).join("")).toBe("open $x here");
    // Unterminated \( stays literal too.
    expect(typesOf(inlineChildren("open \\(x here"))).not.toContain(
      "math_inline",
    );
  });

  it("$$ block delimiters never become inline math", () => {
    // The opening-$ guard rejects `$` followed by `$`.
    expect(typesOf(inlineChildren("cost $$ 5"))).not.toContain("math_inline");
  });

  it("\\(x\\) with an escaped paren pair still matches math", () => {
    // The rule is registered BEFORE escape, so \( wins over the escape rule.
    const children = inlineChildren("\\(x\\)");
    expect(typesOf(children)).toEqual(["math_inline"]);
    expect(children[0].content).toBe("x");
  });
});

// ---------------------------------------------------------------------------
// renderLatexSvg (REAL mathjax-full engine, lazy require)
// ---------------------------------------------------------------------------

describe("renderLatexSvg", () => {
  it("renders valid latex to an SVG with currentColor", () => {
    const result = renderLatexSvg("x^2", false);
    expect("svg" in result).toBe(true);
    if ("svg" in result) {
      expect(result.svg).toContain("<svg");
      expect(result.svg).toContain("currentColor");
      expect(result.svg).toContain("viewBox");
      // Root attrs react-native-svg doesn't want are stripped.
      expect(result.svg).not.toContain("vertical-align");
      expect(result.svg.startsWith('<svg xmlns=')).toBe(true);
    }
  });

  it("invalid latex returns { error } instead of throwing", () => {
    const result = renderLatexSvg("\\frac{1}", false);
    expect("error" in result).toBe(true);
    if ("error" in result) {
      expect(result.error.length).toBeGreaterThan(0);
      expect(result.error).toContain("frac");
    }
  });

  it("other malformed inputs never throw and always yield a valid shape", () => {
    // MathJax is lenient with some inputs (they may still render) — the
    // contract is: never throw, always { svg } | { error }.
    for (const bad of ["\\foo", "\\begin{", "\\sqrt[", "^^^", "\\end"]) {
      let result: ReturnType<typeof renderLatexSvg> | undefined;
      expect(() => {
        result = renderLatexSvg(bad, false);
      }).not.toThrow();
      const shaped =
        result !== undefined && ("svg" in result || "error" in result);
      expect(shaped).toBe(true);
    }
  });

  it("displayMode changes the geometry (viewBox differs)", () => {
    const latex = "\\sum_{i=1}^n i";
    const inline = renderLatexSvg(latex, false);
    const display = renderLatexSvg(latex, true);
    expect("svg" in inline && "svg" in display).toBe(true);
    if ("svg" in inline && "svg" in display) {
      const vbInline = parseSvgViewBox(inline.svg);
      const vbDisplay = parseSvgViewBox(display.svg);
      expect(vbInline).not.toBeNull();
      expect(vbDisplay).not.toBeNull();
      if (vbInline && vbDisplay) {
        // Display mode uses \displaystyle: taller/narrower glyph box.
        expect(vbDisplay.height).toBeGreaterThan(vbInline.height);
      }
    }
  });

  it("display math renders \\\\ and matrices via the ams/newcommand packages", () => {
    const result = renderLatexSvg(
      "\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}",
      true,
    );
    expect("svg" in result).toBe(true);
    const cmd = renderLatexSvg("\\newcommand{\\RR}{\\mathbb{R}} \\RR", false);
    expect("svg" in cmd).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// extractSvgFromContainer (pure post-processing — fake strings)
// ---------------------------------------------------------------------------

describe("extractSvgFromContainer", () => {
  it("empty/whitespace output is a defensive error (no throw)", () => {
    expect(extractSvgFromContainer("")).toEqual({
      error: "MathJax produced no output",
    });
    expect(extractSvgFromContainer("   \n ")).toEqual({
      error: "MathJax produced no output",
    });
  });

  it("data-mjx-error attr becomes the error message (entities decoded)", () => {
    const result = extractSvgFromContainer(
      '<mjx-container data-mjx-error="Bad &quot;stuff&quot; &amp; more"></mjx-container>',
    );
    expect("error" in result).toBe(true);
    if ("error" in result) {
      expect(result.error).toBe('Bad "stuff" & more');
    }
  });

  it("container without an <svg> is a defensive error", () => {
    expect(extractSvgFromContainer("<mjx-container></mjx-container>")).toEqual(
      { error: "MathJax output was not SVG" },
    );
  });

  it("extracts the <svg>, strips root style/role/focusable, keeps the rest", () => {
    const container =
      '<mjx-container class="MathJax" jax="SVG">' +
      '<svg style="vertical-align: -0.798ex;" xmlns="http://www.w3.org/2000/svg" ' +
      'width="6.889ex" height="2.685ex" role="img" focusable="false" ' +
      'viewBox="0 -833.9 1008.6 844.9" xmlns:xlink="http://www.w3.org/1999/xlink">' +
      '<defs><path id="MJX-1-TEX-I-1D465" d="M52 289Q59 331 106 386"/></defs>' +
      '<g stroke="currentColor" fill="currentColor" stroke-width="0">' +
      '<use xlink:href="#MJX-1-TEX-I-1D465"/></g></svg></mjx-container>';
    const result = extractSvgFromContainer(container);
    expect("svg" in result).toBe(true);
    if ("svg" in result) {
      expect(result.svg.startsWith("<svg")).toBe(true);
      expect(result.svg.endsWith("</svg>")).toBe(true);
      expect(result.svg).not.toContain("style=");
      expect(result.svg).not.toContain('role="img"');
      expect(result.svg).not.toContain('focusable="false"');
      expect(result.svg).toContain('viewBox="0 -833.9 1008.6 844.9"');
      expect(result.svg).toContain("currentColor");
      expect(result.svg).toContain('<use xlink:href="#MJX-1-TEX-I-1D465"');
      expect(result.svg).toContain("<defs>");
      // The ex-unit width/height attrs are kept (harmless; SvgXml override
      // props replace them with the computed pixel size).
      expect(result.svg).toContain('width="6.889ex"');
    }
  });
});

// ---------------------------------------------------------------------------
// parseSvgViewBox + computeFormulaSize
// ---------------------------------------------------------------------------

describe("parseSvgViewBox", () => {
  it("parses a MathJax-style viewBox", () => {
    expect(parseSvgViewBox('<svg viewBox="0 -833.9 1008.6 844.9">')).toEqual({
      x: 0,
      y: -833.9,
      width: 1008.6,
      height: 844.9,
    });
  });

  it("returns null for missing/malformed/non-positive viewBox", () => {
    expect(parseSvgViewBox("<svg>")).toBeNull();
    expect(parseSvgViewBox('<svg viewBox="a b c d">')).toBeNull();
    expect(parseSvgViewBox('<svg viewBox="0 0 10">')).toBeNull();
    expect(parseSvgViewBox('<svg viewBox="0 0 0 10">')).toBeNull(); // width 0
    expect(parseSvgViewBox("")).toBeNull();
  });
});

describe("computeFormulaSize", () => {
  // Realistic MathJax viewBox: 1000 units = 1 em → at fontSize 16 the natural
  // size is viewBox/1000*16 (e.g. 8400x2000 → 134.4x32 px).
  const fakeSvg = '<svg viewBox="0 -750 8400 2000">';

  it("uses MathJax's natural size when under the mode cap (display)", () => {
    // natural 134.4x32 < cap 38.4 → scale 1. The OLD fixed-height model
    // returned 76.8x38.4 (aspect-derived) — wrong in both axes.
    expect(computeFormulaSize(fakeSvg, true, 16)).toEqual({
      width: 134.4,
      height: 32,
    });
  });

  it("caps the height at the mode factor (inline cap 27.2)", () => {
    // natural height 32 > inline cap 27.2 → uniform scale 0.85.
    expect(computeFormulaSize(fakeSvg, false, 16)).toEqual({
      width: 114.2,
      height: 27.2,
    });
    expect(computeFormulaSize(fakeSvg, true, 16)?.height).toBe(32); // under cap
    expect(INLINE_HEIGHT_FACTOR).toBe(1.7);
    expect(DISPLAY_HEIGHT_FACTOR).toBe(2.4);
  });

  it("does NOT blow up short formulas (device bug: 'huge scale')", () => {
    // Real corpus formula `Qн(Tн.п) = Qн + 0.35` (viewBox 19800x1068):
    // natural 316.8x17.1. The old fixed-38.4-height model rendered it at
    // 711.8x38.4 — ~2x too tall and 2x too wide (clipped at the column edge).
    const shortSvg = '<svg viewBox="0 -400 19800 1068">';
    expect(computeFormulaSize(shortSvg, true, 16)).toEqual({
      width: 316.8,
      height: 17.1,
    });
  });

  it("caps pathologically tall formulas at the display factor", () => {
    // natural 16x96 → capped to 38.4 → uniform scale 0.4.
    const tallSvg = '<svg viewBox="0 0 1000 6000">';
    expect(computeFormulaSize(tallSvg, true, 16)).toEqual({
      width: 6.4,
      height: 38.4,
    });
  });

  it("maxWidth shrinks wide formulas uniformly to fit (never up)", () => {
    // natural 320x32; fit to 160 → scale 0.5 → 160x16.
    const wideSvg = '<svg viewBox="0 0 20000 2000">';
    expect(computeFormulaSize(wideSvg, true, 16, 160)).toEqual({
      width: 160,
      height: 16,
    });
    // A maxWidth ABOVE the natural width never enlarges.
    expect(computeFormulaSize(wideSvg, true, 16, 5000)).toEqual({
      width: 320,
      height: 32,
    });
    // Without maxWidth the old (unclamped-width) behavior holds.
    expect(computeFormulaSize(wideSvg, true, 16)).toEqual({
      width: 320,
      height: 32,
    });
  });

  it("scales with fontSize and falls back to 16 for bad values", () => {
    expect(computeFormulaSize(fakeSvg, true, 32)).toEqual({
      width: 268.8,
      height: 64,
    });
    expect(computeFormulaSize(fakeSvg, true, 0)).toEqual(
      computeFormulaSize(fakeSvg, true, 16),
    );
  });

  it("returns null without a usable viewBox", () => {
    expect(computeFormulaSize("<svg>", false, 16)).toBeNull();
    expect(computeFormulaSize('<svg viewBox="0 0 0 0">', true, 16)).toBeNull();
  });
});