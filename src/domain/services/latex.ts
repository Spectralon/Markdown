/**
 * latex — pure, framework-free LaTeX math support (block + inline formulas).
 *
 * ENGINE: `mathjax-full` v3 low-level SSR — TeX input → SVG output through the
 * `liteAdaptor` (a pure-JS DOM shim). Fully offline; no fonts (glyph outlines
 * are embedded as SVG `<path>` data inside `<defs>`), no DOM, no fs, no
 * network. The resulting SVG string is rendered natively by
 * `react-native-svg`'s `SvgXml` (presentation/components/markdown/
 * LatexFormula.tsx).
 *
 * WHY MATHJAX AND NOT KATEX (the original plan): KaTeX has NO SVG output
 * mode — its `output` option only accepts "html" | "mathml" | "htmlAndMathml"
 * (verified against katex@0.19.1's own type defs, the official options docs,
 * and a runtime probe: `output:'svg'` silently falls back to HTML). MathJax's
 * SVG output is exactly what the native pipeline needs:
 *  - `<svg viewBox="…">` with glyph `<path>`s in `<defs>` referenced via
 *    `<use xlink:href>` — react-native-svg's SvgXml supports defs/use/
 *    xlinkHref (resolved per-Svg-root: android SvgView.mDefinedTemplates),
 *  - `stroke="currentColor"` / `fill="currentColor"` — resolves from the
 *    Svg `color` prop, so formulas are theme-aware for free,
 *  - `width`/`height` in `ex` units — IGNORED; sizing is driven by the
 *    viewBox's natural 1000-units-per-em scale + a height cap per mode and an
 *    optional width fit (see computeFormulaSize).
 *  - Parse errors do NOT throw: the container carries `data-mjx-error="…"`
 *    (verified for `\frac{1}`, `\foo`, `\begin{`), which extractSvgFromContainer
 *    turns into an `{ error }` result → code-styled fallback (mirrors the
 *    mermaid error UX).
 *
 * The engine modules are `require`d LAZILY (first formula render) so documents
 * without formulas never pay the module-eval cost — the same pattern
 * MermaidDiagram.tsx uses for the inlined mermaid source. mathjax-full is
 * CommonJS (compiled TS, ES5-era output) → Hermes/Metro/Jest safe; its npm
 * deprecation notice ("Version 4 replaces this package with @mathjax/src") is
 * an install-time registry notice only — `require` prints nothing (verified).
 *
 * NO React / React Native / Expo imports here (domain purity; same precedent
 * as services/html importing htmlparser2). The markdown-it rules below are
 * duck-typed (`state: any`) — markdown-it itself is NOT imported by this
 * module (the presentation layer owns the markdown-it instance; tests build
 * one directly).
 */

// ---------------------------------------------------------------------------
// Engine (lazily required — see getEngine)
// ---------------------------------------------------------------------------

/** Type-only module shapes for the lazy `require`s below (erased at runtime). */
type MathJaxCoreModule = typeof import("mathjax-full/js/mathjax.js");
type TexModule = typeof import("mathjax-full/js/input/tex.js");
type SvgOutputModule = typeof import("mathjax-full/js/output/svg.js");
type LiteAdaptorModule = typeof import("mathjax-full/js/adaptors/liteAdaptor.js");
type HtmlHandlerModule = typeof import("mathjax-full/js/handlers/html.js");

/** Minimal engine surface used by renderLatexSvg. */
interface LatexEngine {
  /** Convert LaTeX → serialized `<mjx-container>` XML (may carry errors). */
  convert(latex: string, displayMode: boolean): string;
}

let engineInstance: LatexEngine | null = null;

function createEngine(): LatexEngine {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const mathjaxMod = require("mathjax-full/js/mathjax.js") as MathJaxCoreModule;
  const texMod = require("mathjax-full/js/input/tex.js") as TexModule;
  const svgMod = require("mathjax-full/js/output/svg.js") as SvgOutputModule;
  const adaptorMod =
    require("mathjax-full/js/adaptors/liteAdaptor.js") as LiteAdaptorModule;
  const htmlMod = require("mathjax-full/js/handlers/html.js") as HtmlHandlerModule;

  // Optional TeX packages register themselves with ConfigurationHandler as an
  // import side effect — they MUST be required before constructing TeX with
  // their names, otherwise ParserConfiguration silently skips them
  // (getPackage() → undefined). 'ams' provides matrix/aligned/cases
  // environments; 'newcommand' provides \newcommand/\def/\renewcommand.
  require("mathjax-full/js/input/tex/ams/AmsConfiguration.js");
  require("mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js");
  /* eslint-enable @typescript-eslint/no-var-requires */

  const adaptor = adaptorMod.liteAdaptor();
  htmlMod.RegisterHTMLHandler(adaptor);

  const input = new texMod.TeX({ packages: ["base", "ams", "newcommand"] });
  // fontCache:'local' embeds every glyph's outline as <path> data inside the
  // SVG's <defs> — the SVG is then fully self-contained (no webfonts), which
  // is what makes it renderable by react-native-svg.
  const output = new svgMod.SVG({ fontCache: "local" });

  // One shared document for the whole app: glyph ids (MJX-N-…) stay unique
  // across every formula because the counter lives on this instance.
  const doc = mathjaxMod.mathjax.document("", {
    InputJax: input,
    OutputJax: output,
  });

  return {
    convert(latex: string, displayMode: boolean): string {
      const node = doc.convert(latex, { display: displayMode });
      return adaptor.outerHTML(node);
    },
  };
}

function getEngine(): LatexEngine {
  if (engineInstance === null) {
    engineInstance = createEngine();
  }
  return engineInstance;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export interface LatexRenderSuccess {
  /** Standalone `<svg>…</svg>` string, ready for SvgXml. */
  svg: string;
}

export interface LatexRenderFailure {
  /** Short human-readable error message (for the fallback Text). */
  error: string;
}

export type LatexRenderResult = LatexRenderSuccess | LatexRenderFailure;

/** Decode the five XML entities liteAdaptor may put in `data-mjx-error`. */
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_m, code: string) =>
      String.fromCharCode(Number(code)),
    )
    .replace(/&amp;/g, "&");
}

const MJX_ERROR_RE = /data-mjx-error="([^"]*)"/;

/**
 * Pure post-processing of the serialized `<mjx-container>` from
 * engine.convert — unit-testable without the engine:
 *  1. empty/whitespace output (no error attr) → defensive error result,
 *  2. `data-mjx-error="…"` (TeX parse error) → `{ error }`,
 *  3. no `<svg>` element → defensive error result,
 *  4. otherwise extract the `<svg>…</svg>` substring and strip the root-tag
 *     attributes react-native-svg doesn't want:
 *     - `style="vertical-align: …"` (SVG-in-HTML baseline hint; meaningless
 *       in the RN flex layout — the formula is aligned by the row's
 *       alignItems instead),
 *     - `role` / `focusable` (a11y attrs for HTML; unknown props for RN Svg).
 *     width/height (`ex` units) are kept — they are harmless (SvgXml's
 *     `override` props replace them with the computed pixel size) and keep
 *     the SVG meaningful if rendered elsewhere.
 */
export function extractSvgFromContainer(xml: string): LatexRenderResult {
  if (typeof xml !== "string" || xml.trim() === "") {
    return { error: "MathJax produced no output" };
  }

  const errMatch = MJX_ERROR_RE.exec(xml);
  if (errMatch) {
    return { error: decodeXmlEntities(errMatch[1]) };
  }

  const start = xml.indexOf("<svg");
  const end = xml.lastIndexOf("</svg>");
  if (start < 0 || end < start) {
    return { error: "MathJax output was not SVG" };
  }

  let svg = xml.slice(start, end + "</svg>".length);

  // Strip the unwanted root attributes — only inside the opening `<svg …>`
  // tag (attribute values never contain '>' in MathJax output).
  const tagEnd = svg.indexOf(">");
  if (tagEnd > 0) {
    const openTag = svg
      .slice(0, tagEnd + 1)
      .replace(/\sstyle="[^"]*"/, "")
      .replace(/\srole="[^"]*"/, "")
      .replace(/\sfocusable="[^"]*"/, "");
    svg = openTag + svg.slice(tagEnd + 1);
  }

  return { svg };
}

/**
 * Render one LaTeX formula to a standalone SVG string. NEVER throws: engine
 * failures and TeX parse errors both come back as `{ error }` so the
 * presentation layer can show the mermaid-style fallback.
 */
export function renderLatexSvg(
  latex: string,
  displayMode: boolean,
): LatexRenderResult {
  let xml: string;
  try {
    xml = getEngine().convert(latex, displayMode);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { error: message };
  }
  return extractSvgFromContainer(xml);
}

// ---------------------------------------------------------------------------
// Sizing (viewBox aspect ratio is the source of truth)
// ---------------------------------------------------------------------------

export interface SvgViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Parse `viewBox="minX minY width height"`; null when absent/malformed. */
export function parseSvgViewBox(svg: string): SvgViewBox | null {
  if (typeof svg !== "string") return null;
  const match = /viewBox="([^"]+)"/.exec(svg);
  if (!match) return null;
  const parts = match[1].trim().split(/[\s,]+/);
  if (parts.length !== 4) return null;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [x, y, width, height] = nums;
  if (!(width > 0) || !(height > 0)) return null;
  return { x, y, width, height };
}

/**
 * Target formula HEIGHT CAP (px) per mode, as a factor of the body font size.
 * The base size is MathJax's NATURAL size (see {@link computeFormulaSize});
 * these factors only CAP it so a pathologically tall formula (huge nested
 * fractions, `\sum` with limits) never dwarfs the column. They were tuned
 * against MathJax's natural web rendering (inline `x^2` ≈ 2.7ex ≈ ~24px at
 * 16px body; display `\sum` ≈ 6.4ex ≈ ~56px) and kept inside the design budget
 * (inline 1.5–1.9×, display 1.9–2.4× of body fontSize):
 *  - INLINE 1.7× (≈27px at fontSize 16) — slightly taller than the 24px line
 *    box, visually balanced next to 16px text in the wrapping row.
 *  - DISPLAY 2.4× (≈38px at fontSize 16) — top of the budget, closest to the
 *    natural display size without dominating the column.
 * Formulas wider than the available width are shrunk to fit by the caller via
 * the optional `maxWidth` argument (device-tested fix: the old fixed-height
 * model BLOWED UP short formulas ~2× and pushed wide ones past the column
 * edge — "масштаб кривой" user report, 2026-12-23).
 */
export const INLINE_HEIGHT_FACTOR = 1.7;
export const DISPLAY_HEIGHT_FACTOR = 2.4;

/** MathJax viewBox units per em — 1000 units = 1em of the body font. */
const VIEWBOX_UNITS_PER_EM = 1000;

export interface FormulaSize {
  width: number;
  height: number;
}

/**
 * Compute the pixel size for one formula. Model (device-tested fix):
 *
 *  1. BASE = MathJax's NATURAL size in px: the viewBox is in 1000-units-per-em
 *     space, so `natural = viewBox / 1000 * bodyFontSize` per axis. Cross-
 *     checked against MathJax's own `ex`-unit width/height attributes on the
 *     real corpus (1 ex ≈ 7 px at fontSize 16 — consistent on every formula).
 *  2. HEIGHT CAP: the natural height is capped per mode
 *     (INLINE/DISPLAY_HEIGHT_FACTOR × fontSize) — a cap, not a fixed height:
 *     short formulas keep their natural (small) height instead of being blown
 *     up to the cap (the "huge scale" half of the device bug).
 *  3. WIDTH FIT: when `maxWidth` is given (the available column width, passed
 *     by LatexFormula from the wrapper's onLayout), the formula is scaled
 *     UNIFORMLY down so its width fits — never scaled up. Wide formulas used
 *     to run past the column edge and get clipped (the "obrezannaya formula"
 *     half of the device bug); the block renderer's horizontal ScrollView
 *     remains only as a safety net.
 *
 * Returns null when the viewBox is missing/malformed (the component then falls
 * back to the error display — defensive; MathJax always emits a viewBox for
 * non-empty formulas).
 */
export function computeFormulaSize(
  svg: string,
  displayMode: boolean,
  bodyFontSize: number,
  maxWidth?: number,
): FormulaSize | null {
  const viewBox = parseSvgViewBox(svg);
  if (!viewBox) return null;
  const fontSize =
    Number.isFinite(bodyFontSize) && bodyFontSize > 0 ? bodyFontSize : 16;
  const naturalW = (viewBox.width / VIEWBOX_UNITS_PER_EM) * fontSize;
  const naturalH = (viewBox.height / VIEWBOX_UNITS_PER_EM) * fontSize;
  if (!(naturalW > 0) || !(naturalH > 0)) return null;
  const capH =
    fontSize * (displayMode ? DISPLAY_HEIGHT_FACTOR : INLINE_HEIGHT_FACTOR);
  let scale = Math.min(1, capH / naturalH);
  if (maxWidth !== undefined && Number.isFinite(maxWidth) && maxWidth > 0) {
    scale = Math.min(scale, maxWidth / naturalW);
  }
  const width = Math.round(naturalW * scale * 10) / 10;
  const height = Math.round(naturalH * scale * 10) / 10;
  if (!(width > 0) || !(height > 0)) return null;
  return { width, height };
}

// ---------------------------------------------------------------------------
// markdown-it rules (duck-typed `state` — markdown-it is not imported here)
// ---------------------------------------------------------------------------

const SPACES = new Set([" ", "\t", "\n", "\r", "\v", "\f"]);

function isSpaceChar(ch: string | undefined): boolean {
  return ch !== undefined && SPACES.has(ch);
}

function isDigitChar(ch: string | undefined): boolean {
  return ch !== undefined && ch >= "0" && ch <= "9";
}

/**
 * True when content[index] is preceded by an ODD number of backslashes, i.e.
 * the character itself is escaped (`\$` → escaped, `\\$` → not escaped).
 */
function isEscaped(content: string, index: number): boolean {
  let count = 0;
  let i = index - 1;
  while (i >= 0 && content[i] === "\\") {
    count++;
    i--;
  }
  return count % 2 === 1;
}

export type BlockMathSegment =
  | { kind: "text"; text: string }
  | { kind: "math"; latex: string };

/**
 * Split raw paragraph content into text/math segments around BLOCK math
 * delimiters: `$$…$$` (may span lines) and `\[…\]` (may span lines).
 *
 * Returns null when the content holds no complete, non-escaped, non-empty
 * block formula — callers then leave the paragraph untouched.
 *
 * Delimiter rules (manual char scan — no regex lookbehind, so the same code
 * runs on Node/Jest and Hermes):
 *  - an opener `$$` / `\[` directly preceded by an ODD backslash run is an
 *    escape (`\$\$`, `\\[`), never a delimiter;
 *  - the closing `$$` is the next `$$` not preceded by a backslash pair;
 *    backslash+char pairs inside the formula are skipped (`\$` stays literal);
 *  - the closing `\]` is the next `\]`;
 *  - unterminated or empty/whitespace-only formulas are skipped (the scan
 *    continues after the opener, so later valid formulas still match);
 *  - whitespace-only text leftovers between formulas are DROPPED ("empty
 *    leftovers"); real text is kept verbatim (the inline parser trims/handles
 *    it later).
 *
 * KNOWN AMBIGUITY (inherent to the spec): `\[` is both "escaped bracket"
 * markdown syntax and a math opener; with block math enabled the latter wins
 * (same behaviour as pandoc/KaTeX markdown plugins). Authors wanting literal
 * brackets in prose should use a code span.
 */
export function splitBlockMath(content: string): BlockMathSegment[] | null {
  const segments: BlockMathSegment[] = [];
  let last = 0; // end of the last emitted segment
  let pos = 0; // scan cursor
  let found = false;

  const pushText = (end: number): void => {
    const text = content.slice(last, end);
    if (text.trim() !== "") {
      segments.push({ kind: "text", text });
    }
    last = end;
  };

  while (pos < content.length) {
    const iDollar = content.indexOf("$$", pos);
    const iBracket = content.indexOf("\\[", pos);
    if (iDollar < 0 && iBracket < 0) break;

    // Earliest opener wins.
    const useDollar =
      iDollar >= 0 && (iBracket < 0 || iDollar < iBracket);
    const openIdx = useDollar ? iDollar : iBracket;

    if (isEscaped(content, openIdx)) {
      pos = openIdx + 2;
      continue;
    }

    // Find the matching closer.
    let closeIdx = -1;
    if (useDollar) {
      let k = openIdx + 2;
      while (k < content.length) {
        if (content[k] === "\\") {
          k += 2; // skip escaped chars (\$ etc.)
          continue;
        }
        if (content[k] === "$" && content[k + 1] === "$") {
          closeIdx = k;
          break;
        }
        k++;
      }
    } else {
      closeIdx = content.indexOf("\\]", openIdx + 2);
    }

    if (closeIdx < 0) {
      pos = openIdx + 2; // unterminated — keep looking for other openers
      continue;
    }

    const latex = content.slice(openIdx + 2, closeIdx);
    if (latex.trim() === "") {
      pos = closeIdx + 2; // empty formula — not math
      continue;
    }

    pushText(openIdx);
    segments.push({ kind: "math", latex });
    last = closeIdx + 2;
    pos = last;
    found = true;
  }

  if (!found) return null;
  pushText(content.length);
  return segments;
}

/**
 * Core-ruler rule (registered BEFORE markdown-it's built-in `inline` rule):
 * splits paragraph bodies holding block math into `math_block` tokens with
 * the remaining text kept in fresh paragraph triplets (which the `inline`
 * core rule — running AFTER this one — parses normally).
 *
 * Only paragraph bodies are touched: an `inline` token qualifies when its
 * previous sibling is `paragraph_open` and its next sibling is
 * `paragraph_close`. Headings, fences, html blocks, code blocks and table
 * cells therefore keep their content verbatim.
 *
 * Two matching paths, in order:
 *  1. single-paragraph: `splitBlockMath` on the body content (`$$x$$`,
 *     `$$\nx\n$$`, mixed text+formula paragraphs);
 *  2. multi-paragraph look-ahead (only when path 1 finds nothing): a body
 *     whose TRIMMED content is exactly an opener (`$$` / `\[`) merges with
 *     the following paragraph triplets up to the matching closer — real
 *     documents often put the delimiters on their own paragraphs.
 */
export function createMathBlockRule(): (state: any) => void {
  return function mathBlockRule(state: any): void {
    const tokens: any[] = state.tokens;
    const out: any[] = [];
    let changed = false;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const isParagraphBody =
        token.type === "inline" &&
        typeof token.content === "string" &&
        i > 0 &&
        tokens[i - 1].type === "paragraph_open" &&
        i + 1 < tokens.length &&
        tokens[i + 1].type === "paragraph_close";

      if (isParagraphBody) {
        const segments = splitBlockMath(token.content);
        if (segments) {
          changed = true;
          // The paragraph_open (i-1) was pushed into `out` during the
          // previous loop iteration — drop it: the whole triplet is replaced.
          out.pop();
          const openTok = tokens[i - 1];
          const closeTok = tokens[i + 1];

          for (const segment of segments) {
            if (segment.kind === "math") {
              const mathToken = new state.Token("math_block", "", 0);
              mathToken.content = segment.latex;
              // block=true keeps react-native-markdown-display's
              // groupTextTokens from wrapping the token in a `textgroup`
              // <Text> (which cannot host a native View) — it stays a direct
              // child of body/paragraph/list_item.
              mathToken.block = true;
              mathToken.level = openTok.level;
              out.push(mathToken);
            } else {
              // Remaining text keeps normal paragraph handling: clone the
              // paragraph triplet around a fresh `inline` token. The core
              // `inline` rule (runs after this rule) parses its content into
              // children exactly like an untouched paragraph.
              // NOTE: `block` MUST be copied from the originals — Token's
              // constructor defaults it to false, and react-native-markdown-
              // display's groupTextTokens would then wrap the cloned triplet
              // in a `textgroup` <Text> (verified: it corrupts the AST).
              const open = new state.Token(
                openTok.type,
                openTok.tag,
                openTok.nesting,
              );
              open.map = openTok.map;
              open.level = openTok.level;
              open.markup = openTok.markup;
              open.hidden = openTok.hidden;
              open.block = openTok.block;

              const inline = new state.Token("inline", "", 0);
              inline.content = segment.text;
              inline.map = openTok.map;
              inline.level = openTok.level;
              inline.children = [];
              inline.block = openTok.block;

              const close = new state.Token(
                closeTok.type,
                closeTok.tag,
                closeTok.nesting,
              );
              close.map = closeTok.map;
              close.level = closeTok.level;
              close.markup = closeTok.markup;
              close.hidden = closeTok.hidden;
              close.block = closeTok.block;

              out.push(open, inline, close);
            }
          }

          // The loop's increment now lands on i+2: the original inline (i)
          // and paragraph_close (i+1) are consumed by the replacement.
          // (NOT i+2 — that would swallow the token FOLLOWING the triplet,
          // e.g. a blockquote's blockquote_close — verified via AST dump.)
          i += 1;
          continue;
        }

        // MULTI-PARAGRAPH block math ("$$" alone on one paragraph, the
        // formula on the next, "$$" alone again — the style used by real
        // documents): splitBlockMath found no complete formula in this body.
        // If this body is EXACTLY an opener, look ahead through the following
        // paragraph triplets for the matching closer and merge the whole run
        // into a single `math_block` (intermediate bodies joined with "\n").
        // The scan is level-agnostic (works inside blockquotes/list items)
        // and stops at the first non-triplet token, so runs crossing
        // container boundaries (opener in a blockquote, closer outside) are
        // never merged. Only exact openers trigger it — a paragraph merely
        // CONTAINING "$$" never swallows later runs.
        const trimmed = token.content.trim();
        if (trimmed === "$$" || trimmed === "\\[") {
          const closer = trimmed === "$$" ? "$$" : "\\]";
          const parts: string[] = [];
          let j = i + 2; // first candidate triplet after the opener (i-1, i, i+1)
          let closerIdx = -1;
          while (
            j + 2 < tokens.length &&
            tokens[j].type === "paragraph_open" &&
            tokens[j + 1].type === "inline" &&
            tokens[j + 2].type === "paragraph_close"
          ) {
            const body = tokens[j + 1].content;
            if (typeof body === "string" && body.trim() === closer) {
              closerIdx = j;
              break;
            }
            parts.push(typeof body === "string" ? body : "");
            j += 3;
          }

          if (closerIdx >= 0) {
            const joined = parts.join("\n");
            // An empty (whitespace-only) run = empty formula = "not math",
            // consistent with splitBlockMath — leave it literal.
            if (joined.trim() !== "") {
              changed = true;
              // The opener's paragraph_open (i-1) was pushed into `out`
              // during the previous iteration — drop it: the whole run is
              // replaced.
              out.pop();
              const mathToken = new state.Token("math_block", "", 0);
              mathToken.content = joined;
              // block=true keeps react-native-markdown-display's
              // groupTextTokens from wrapping the token in a `textgroup`
              // <Text> (see the note in the split path above).
              mathToken.block = true;
              mathToken.level = tokens[i - 1].level;
              out.push(mathToken);
              // Consume through the closer triplet; the loop's i++ lands on
              // the token AFTER it.
              i = closerIdx + 2;
              continue;
            }
          }
          // No closer (or empty content): leave every paragraph untouched
          // and fall through to the normal out.push below.
        }
      }

      out.push(token);
    }

    if (changed) {
      state.tokens = out;
    }
  };
}

/**
 * Inline-ruler rule for `$…$` and `\(…\)` → `math_inline` tokens (raw LaTeX
 * in `content`, `block = true`).
 *
 * REGISTRATION POSITION: `before('escape', …)` — NOT between escape and
 * emphasis as the original spec suggested. markdown-it's escape rule treats
 * `(` as escapable (ESCAPABLE set includes `()`), so at a `\(` position it
 * emits a literal `(` and advances BEFORE any later rule runs — registering
 * after escape makes `\(...\)` math impossible. Before-escape still honours
 * every spec goal: the rule only fires at `$` or `\(` positions, so `\$`
 * escapes (escape rule) and backtick code spans (backticks rule) are still
 * consumed as before, and the rule runs before emphasis, so `$a_b_c$` is not
 * eaten by `_` emphasis.
 *
 * `$…$` predicate (documented + unit-tested):
 *  - opening `$`: next char exists, is NOT whitespace, NOT `$` (block
 *    territory), NOT a digit (pandoc-style currency guard: `$5` is money),
 *    and NOT itself preceded by `$` (the second half of a `$$` run must not
 *    open a match — `Title $$x$$` stays literal);
 *  - closing `$`: the next unescaped `$` (backslash+char pairs are skipped,
 *    so `\$` inside a formula stays literal); content must not end with
 *    whitespace; the closing `$` must not be followed by a digit (symmetric
 *    digit guard: `$x$5` stays literal);
 *  - unterminated `$…` → no match (stays literal text).
 *
 * `\(…\)` predicate: content between `\(` and the next `\)` must be
 * non-empty after trimming.
 */
export function createMathInlineRule(): (state: any) => boolean {
  return function mathInlineRule(state: any): boolean {
    const src: string = state.src;
    const pos: number = state.pos;

    if (src[pos] === "$") {
      return matchDollarDelimited(state);
    }
    if (src[pos] === "\\" && src[pos + 1] === "(") {
      return matchParenDelimited(state);
    }
    return false;
  };
}

function matchDollarDelimited(state: any): boolean {
  const src: string = state.src;
  const max: number = state.posMax;
  const open = state.pos;

  const first = src[open + 1];
  if (first === undefined) return false;
  if (isSpaceChar(first)) return false; // `$ …` — content must not start with whitespace
  if (first === "$") return false; // `$$` — block delimiter territory
  if (open > 0 && src[open - 1] === "$") return false; // second `$` of a `$$` run:
  // without this, `Title $$x$$` would match `$x$` starting at the SECOND
  // dollar (leaving a stray `$` behind). `$$` sequences are block territory.
  // NOTE: no OPENING digit guard (pandoc semantics): `$0 \le x \le l_0 + l$`
  // is real math starting with a digit (user doc, 2026-12-23 — the old guard
  // left it literal). Currency prose stays literal via the CLOSING digit
  // guard below (`$5 and $10`: the closing `$` is followed by `1`).

  // Closing `$`: first unescaped one. `\` + any char is skipped as a pair so
  // `\$` inside the formula does not close it.
  let close = open + 1;
  while (close < max) {
    const c = src[close];
    if (c === "\\") {
      close += 2;
      continue;
    }
    if (c === "$") break;
    close++;
  }
  if (close >= max) return false; // unterminated → literal text

  if (isSpaceChar(src[close - 1])) return false; // content must not end with whitespace
  const after = src[close + 1];
  if (after !== undefined && isDigitChar(after)) return false; // symmetric digit guard

  const token = state.push("math_inline", "", 0);
  token.content = src.slice(open + 1, close);
  // block=true → direct child of paragraph/heading/list_item in
  // react-native-markdown-display (NOT grouped into a textgroup <Text>, which
  // cannot host a native View). markdown-it itself never reads this flag on
  // this pipeline (the library renders via its own AstRenderer).
  token.block = true;

  state.pos = close + 1;
  return true;
}

function matchParenDelimited(state: any): boolean {
  const src: string = state.src;
  const open = state.pos; // src[open] === '\\' && src[open + 1] === '('

  const close = src.indexOf("\\)", open + 2);
  if (close < 0) return false; // unterminated → literal text

  const latex = src.slice(open + 2, close);
  if (latex.trim() === "") return false;

  const token = state.push("math_inline", "", 0);
  token.content = latex;
  token.block = true;

  state.pos = close + 2;
  return true;
}