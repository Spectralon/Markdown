/**
 * markdownSegments — PURE domain segment splitter for virtualized rendering.
 *
 * `splitMarkdownSegments` cuts a markdown document into top-level segments
 * (one per FlatList item) WITHOUT breaking CommonMark structures: a segment
 * is never cut inside a fenced code block, a list, a blockquote, an
 * unbalanced `<details>` HTML run, a table, a setext heading, or a
 * multi-paragraph block-math run. Rejoining the segments with "\n\n"
 * re-parses to an equivalent token stream (unit-tested against markdown-it,
 * including the app's `createMathBlockRule`).
 *
 * WHY THIS EXISTS: the viewer renders the document as a virtualized FlatList
 * of independently-parsed segments (see MarkdownSegment.tsx). Every
 * blank-line-separated chunk is a candidate split point, EXCEPT where the
 * structures below demand otherwise — markdown-it parses each segment in
 * isolation, so a structure split across two segments would render wrong
 * (e.g. the `$$`-paragraph math runs of real documents would stay literal).
 *
 * SPLITTING RULES (line-based, blank-line decisions with look-ahead):
 *  - split on blank lines (`[ \t]*`), EXCEPT when the break falls inside:
 *    - a fenced code block (``` or ~~~; the closing fence is the same char,
 *      >= opener length, no info string); blank lines inside are content;
 *    - a list: after a blank line the next non-blank line continues the list
 *      when it starts with a list marker (up to 3 spaces indent) or is
 *      indented >= 2 spaces (continuation/lazy content). This keeps LOOSE
 *      lists in ONE segment. A list ends at a blank line followed by
 *      non-list non-indented content (a paragraph, a fence, a quote, a
 *      thematic break, …);
 *    - a blockquote: lines starting with `>` (blank `>` lines included); a
 *      truly blank line keeps the quote together ONLY when the next non-blank
 *      line starts with `>` again (blank-line-separated quote paragraphs stay
 *      one quote); otherwise the quote ends;
 *    - an unbalanced `<details>` HTML run: while `<details>` is open
 *      (depth > 0, counted per line) blank lines NEVER end the segment —
 *      the run is kept whole until `</details>` closes it (or EOF). This is
 *      required for the app's `details_reassoc` core rule, which re-associates
 *      blank-line-split `<details>` siblings WITHIN a single markdown-it
 *      parse; a generic (non-details) html block follows CommonMark type-6
 *      semantics instead: it ends at a blank line;
 *    - a multi-paragraph block-math run: a chunk whose trimmed text is EXACTLY
 *      `$$` or `\[` (the opener paragraphs of real documents) stays joined
 *      with the following plain-paragraph chunks up to and including the
 *      first chunk whose trimmed text is the matching closer (`$$` / `\]`) —
 *      mirroring `createMathBlockRule`'s look-ahead merge. Joining is
 *      deliberately OVER-permissive where harmless: a joined run the rule
 *      would not merge still parses identically (the rule stops at
 *      non-paragraph tokens and leaves everything literal), whereas splitting
 *      a run the rule WOULD merge renders literal `$$` text — a visible
 *      regression. Chunks that clearly start a non-paragraph block (fence,
 *      ATX/setext heading, thematic break, list marker, quote, html, 4+-space
 *      indented code) stop the join.
 *  - setext headings (text line + `===`/`---` underline) need no special
 *    case: the underline is never separated from its text line by a blank
 *    line, so both always land in the same chunk. A `---` line after a blank
 *    line is a thematic break (its own segment).
 *  - tables: CommonMark tables never contain blank lines, so header +
 *    separator + rows are always one chunk; a blank line after a table rows
 *    splits table from what follows.
 *  - empty/whitespace-only segments are dropped; order is preserved; no
 *    segment starts or ends with a blank line.
 *
 * CRLF: the document is normalized to `\n` up front and the NORMALIZED
 * segments are returned (documented behavior — the splitter's output is the
 * normalized view; markdown-it itself handles `\r\n` anyway).
 *
 * `buildHeadingSegmentMap` builds the slug -> segmentIndex map used for
 * in-document anchor scrolling (`scrollToIndex`). It scans each segment for
 * TOP-LEVEL ATX and setext headings outside fenced code blocks, plus
 * single-line HTML headings (`<h1>…</h1>` — a cheap approximation: headings
 * split across lines inside html blocks are not mapped). Heading text is
 * stripped of common inline markdown (images/links/code/emphasis markers)
 * before `slugify` — an approximation of the AST `extractText` the legacy
 * onLayout registry used (byte-identical for plain-text headings, which is
 * the overwhelming real-world case). Duplicate slugs resolve LAST-WINS,
 * matching the legacy registry's onLayout overwrite order.
 *
 * LIMITATIONS (documented in README):
 *  - headings nested inside blockquotes are not mapped (anchor = no-op);
 *  - html blocks of CommonMark types 1–5 (comments, `<pre>`, `<script>`,
 *    `<style>`, CDATA) that span blank lines are split (each fragment parses
 *    as its own html block; comments/scripts/styles do not render, and a
 *    blank-line-spanning `<pre>` is vanishingly rare in markdown docs);
 *  - an unclosed `<details>` swallows the rest of the document into one
 *    segment (safety cap: MAX_DETAILS_SEGMENT_LINES);
 *  - multi-paragraph math runs INSIDE blockquotes/list items are not kept
 *    together (the opener chunk there is not an exact bare `$$`).
 */
import { slugify } from "../value-objects/HeadingSlug";

/** A blank (whitespace-only) line. */
const BLANK_LINE_RE = /^[ \t]*$/;
/** Fence opener: up to 3 spaces indent + 3+ backticks/tildes + info string. */
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
/** Fence closer candidate: up to 3 spaces indent + ONLY fence chars + blanks. */
const FENCE_CLOSE_RE = /^ {0,3}(`+|~+)[ \t]*$/;
/** CommonMark list marker (bullet or ordered), up to 3 spaces indent. */
const LIST_MARKER_RE = /^ {0,3}([-*+]|\d{1,9}[.)])([ \t]|$)/;
/** Blockquote line (starts with `>` after optional blanks). */
const QUOTE_LINE_RE = /^[ \t]*>/;
/** Line starting an html block (up to 3 spaces indent + `<`). */
const HTML_START_RE = /^ {0,3}</;
/** ATX heading: 1–6 `#`s followed by a space/tab or end of line. */
const ATX_HEADING_RE = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
/** Thematic break: 3+ `-`/`*`/`_` (spaces between allowed), own line. */
const THEMATIC_BREAK_RE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
/** Setext underline candidate: 1+ `=` or `-` on its own line. */
const SETEXT_UNDERLINE_RE = /^ {0,3}(?:=+|-+)[ \t]*$/;
/** 4+ spaces indent → indented code block territory. */
const INDENTED_CODE_RE = /^ {4,}/;
/** `<details>` open/close tag counting (case-insensitive). */
const DETAILS_OPEN_RE = /<details\b/gi;
const DETAILS_CLOSE_RE = /<\/details\s*>/gi;
/** Single-line HTML heading capture (`<h1>`..`<h6>` … `</hN>`). */
const HTML_HEADING_RE = /<h([1-6])(?:\s[^>]*)?>([\s\S]*?)<\/h\1>/gi;

/**
 * Safety cap for unbalanced `<details>` runs: an unclosed `<details>` would
 * otherwise swallow the ENTIRE rest of the document into one segment (killing
 * virtualization for that document). Beyond this many lines the run is force-
 * released (the segment flushes at the next blank line). Real documents'
 * disclosure regions are far below this.
 */
const MAX_DETAILS_SEGMENT_LINES = 2000;

interface FenceOpen {
  char: string;
  length: number;
}

/** Match a fence OPENER line (null when not a fence opener). Backtick fences
 *  whose info string contains a backtick are not fences (CommonMark). */
function matchFenceOpen(line: string): FenceOpen | null {
  const m = FENCE_OPEN_RE.exec(line);
  if (!m) return null;
  const fenceChars = m[1];
  const info = m[2] ?? "";
  if (fenceChars[0] === "`" && info.includes("`")) return null;
  return { char: fenceChars[0], length: fenceChars.length };
}

/** True when `line` closes an open fence (same char, >= length, no info). */
function isFenceClose(line: string, char: string, length: number): boolean {
  const m = FENCE_CLOSE_RE.exec(line);
  if (!m) return false;
  return m[1][0] === char && m[1].length >= length;
}

/** The next blank-line-delimited chunk at/after `fromIdx` (null at EOF). */
function nextChunk(
  lines: string[],
  fromIdx: number,
): { start: number; end: number; lines: string[]; text: string } | null {
  let i = fromIdx;
  while (i < lines.length && BLANK_LINE_RE.test(lines[i])) i++;
  if (i >= lines.length) return null;
  const start = i;
  while (i < lines.length && !BLANK_LINE_RE.test(lines[i])) i++;
  const chunkLines = lines.slice(start, i);
  return { start, end: i - 1, lines: chunkLines, text: chunkLines.join("\n") };
}

/**
 * True when the chunk contains ONLY plain-paragraph content (no line starts a
 * fence/heading/list/quote/html block and no 4+-indent code line). Used to
 * decide whether a multi-paragraph math run may keep joining chunks — see the
 * header's over-permissiveness note.
 */
function isPlainParagraphChunk(chunkLines: string[]): boolean {
  for (let i = 0; i < chunkLines.length; i++) {
    const line = chunkLines[i];
    if (BLANK_LINE_RE.test(line)) return false; // defensive (chunks have none)
    if (matchFenceOpen(line) !== null) return false;
    if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line)) return false; // ATX
    if (THEMATIC_BREAK_RE.test(line)) return false; // hr / `---` thematic
    if (SETEXT_UNDERLINE_RE.test(line)) {
      // `===`/`---` after prose in the same chunk forms a setext heading
      // (non-paragraph). A bare `===`/`--` with no preceding line is ordinary
      // paragraph text — the math rule WOULD merge it, so it stays plain.
      if (i > 0 && !BLANK_LINE_RE.test(chunkLines[i - 1])) return false;
    }
    if (LIST_MARKER_RE.test(line)) return false;
    if (QUOTE_LINE_RE.test(line)) return false;
    if (HTML_START_RE.test(line)) return false;
    if (INDENTED_CODE_RE.test(line)) return false;
  }
  return true;
}

/** The matching closer for a bare block-math opener chunk (null: not one). */
function mathOpenerCloser(trimmedChunk: string): string | null {
  if (trimmedChunk === "$$") return "$$";
  if (trimmedChunk === "\\[") return "\\]";
  return null;
}

/**
 * Split a markdown document into top-level render segments. See the header
 * for the full rule set. Returns NORMALIZED (`\n`) segment strings in
 * document order; empty/whitespace-only segments are dropped.
 */
export function splitMarkdownSegments(content: string): string[] {
  // CRLF tolerance: normalize up front (documented — the returned segments
  // are the normalized view).
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const segments: string[] = [];

  // Lines accumulated for the segment currently being built.
  let current: string[] = [];
  // Index in `current` where the CURRENT chunk (the run since the last
  // blank line pushed into the segment) starts — used to test the last
  // chunk for exact math openers/closers.
  let chunkStart = 0;

  // Structure state (all per-current-segment; reset on flush):
  let fenceChar: string | null = null; // open fenced code block char
  let fenceLen = 0;
  let detailsDepth = 0; // unclosed <details> count within the segment
  let detailsStart = -1; // line index where the open run began (cap guard)
  let listActive = false; // segment contains/continues a list
  let quoteActive = false; // segment contains/continues a blockquote
  let mathRunCloser: string | null = null; // active multi-paragraph math run

  const flush = (): void => {
    // Trim trailing blank lines (a details run may end on one at EOF).
    while (current.length > 0 && BLANK_LINE_RE.test(current[current.length - 1])) {
      current.pop();
    }
    if (current.length > 0) {
      const text = current.join("\n");
      if (text.trim() !== "") segments.push(text);
    }
    current = [];
    chunkStart = 0;
    fenceChar = null;
    fenceLen = 0;
    detailsDepth = 0;
    detailsStart = -1;
    listActive = false;
    quoteActive = false;
    mathRunCloser = null;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // ---- inside a fenced code block: consume until the closing fence ----
    if (fenceChar !== null) {
      current.push(line);
      if (isFenceClose(line, fenceChar, fenceLen)) {
        fenceChar = null;
      }
      i++;
      continue;
    }

    // ---- blank line: structure-aware continuation decision ----
    if (BLANK_LINE_RE.test(line)) {
      // (1) Unbalanced <details>: never split inside the run.
      if (detailsDepth > 0) {
        current.push(line);
        chunkStart = current.length;
        i++;
        continue;
      }

      const lastChunkText = current.slice(chunkStart).join("\n").trim();

      // (2) Multi-paragraph block-math run bookkeeping.
      if (mathRunCloser !== null) {
        if (lastChunkText === mathRunCloser) {
          // The closer chunk just completed the run — release the run and
          // fall through to the normal (flush) handling below.
          mathRunCloser = null;
        } else {
          const next = nextChunk(lines, i + 1);
          const nextIsCloser = next !== null && next.text.trim() === mathRunCloser;
          const nextIsPlain =
            next !== null && isPlainParagraphChunk(next.lines);
          if (nextIsCloser || nextIsPlain) {
            // Join the next chunk (closer or plain body part) into the run.
            current.push(line);
            chunkStart = current.length;
            i++;
            continue;
          }
          // Run abandoned (next chunk starts a real block): flush — the rule
          // would stop there too and leave everything literal.
          mathRunCloser = null;
          flush();
          while (i < lines.length && BLANK_LINE_RE.test(lines[i])) i++;
          continue;
        }
      } else if (mathOpenerCloser(lastChunkText) !== null) {
        // A chunk that is EXACTLY a block-math opener starts a run: keep
        // joining until the matching closer (or a real block stop).
        mathRunCloser = mathOpenerCloser(lastChunkText);
        current.push(line);
        chunkStart = current.length;
        i++;
        continue;
      }

      // (3) List continuation: marker (<=3 indent) or >=2-space indent.
      if (listActive) {
        const next = nextChunk(lines, i + 1);
        if (next !== null) {
          const first = next.lines[0];
          if (LIST_MARKER_RE.test(first) || /^ {2,}/.test(first)) {
            current.push(line);
            chunkStart = current.length;
            i++;
            continue;
          }
        }
        flush();
        while (i < lines.length && BLANK_LINE_RE.test(lines[i])) i++;
        continue;
      }

      // (4) Blockquote continuation: the next non-blank line starts with `>`.
      if (quoteActive) {
        const next = nextChunk(lines, i + 1);
        if (next !== null && QUOTE_LINE_RE.test(next.lines[0])) {
          current.push(line);
          chunkStart = current.length;
          i++;
          continue;
        }
        flush();
        while (i < lines.length && BLANK_LINE_RE.test(lines[i])) i++;
        continue;
      }

      // (5) Plain block boundary: flush and skip the whole blank-line run.
      flush();
      while (i < lines.length && BLANK_LINE_RE.test(lines[i])) i++;
      continue;
    }

    // ---- non-blank line ----

    // Fence opener?
    const fenceOpen = matchFenceOpen(line);
    if (fenceOpen !== null) {
      fenceChar = fenceOpen.char;
      fenceLen = fenceOpen.length;
      current.push(line);
      i++;
      continue;
    }

    // <details> depth tracking (any line may carry the tags).
    const opens = (line.match(DETAILS_OPEN_RE) ?? []).length;
    const closes = (line.match(DETAILS_CLOSE_RE) ?? []).length;
    if (opens > 0 || closes > 0) {
      detailsDepth = Math.max(0, detailsDepth + opens - closes);
      if (detailsDepth > 0 && detailsStart < 0) {
        detailsStart = i;
      } else if (detailsDepth === 0) {
        detailsStart = -1;
      }
      // Safety cap: release an absurdly long unclosed run (see constant).
      if (detailsDepth > 0 && detailsStart >= 0 && i - detailsStart > MAX_DETAILS_SEGMENT_LINES) {
        detailsDepth = 0;
        detailsStart = -1;
      }
    }

    // Structure flags (a line may be both a quote line and carry a list).
    if (QUOTE_LINE_RE.test(line)) quoteActive = true;
    if (LIST_MARKER_RE.test(line)) listActive = true;

    current.push(line);
    i++;
  }

  flush();
  return segments;
}

/**
 * Strip common INLINE markdown from a heading's raw text so `slugify` sees
 * the same string the legacy AST `extractText` produced: images → alt text,
 * links → link text, code spans → content, emphasis markers removed. An
 * approximation (byte-identical for plain-text headings — the real-world
 * case; documented in README).
 */
function stripInlineMarkdown(text: string): string {
  let s = text;
  // Images ![alt](src) → alt   (before links so the `!` is consumed here)
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  // Links [text](href) → text
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  // Code spans `code` → code
  s = s.replace(/`([^`]*)`/g, "$1");
  // Remaining emphasis/strike markers (* _ ~) are not word chars — slugify
  // strips them anyway, but remove them first so `a*b` → `ab` (extractText
  // yields the same for emphasis runs).
  s = s.replace(/[*_~]/g, "");
  return s;
}

/** True when `line` is ordinary paragraph text usable as setext heading text. */
function isPlainSetextTextLine(line: string): boolean {
  if (BLANK_LINE_RE.test(line)) return false;
  if (SETEXT_UNDERLINE_RE.test(line)) return false;
  if (THEMATIC_BREAK_RE.test(line)) return false;
  if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line)) return false;
  if (LIST_MARKER_RE.test(line)) return false;
  if (QUOTE_LINE_RE.test(line)) return false;
  if (HTML_START_RE.test(line)) return false;
  if (matchFenceOpen(line) !== null) return false;
  if (INDENTED_CODE_RE.test(line)) return false;
  return true;
}

/**
 * Build the slug -> segmentIndex map for in-document anchor scrolling
 * (`#slug` links → `FlatList.scrollToIndex`). Scans every segment for
 * top-level ATX/setext headings outside fenced code blocks plus single-line
 * HTML headings. Duplicate slugs resolve LAST-WINS (legacy onLayout registry
 * semantics). Empty slugs are skipped. See the header for limitations.
 */
export function buildHeadingSegmentMap(
  segments: string[],
): Record<string, number> {
  const map: Record<string, number> = {};

  segments.forEach((segment, segIndex) => {
    const lines = segment.replace(/\r\n?/g, "\n").split("\n");
    let inFence = false;
    let fenceChar = "";
    let fenceLen = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (inFence) {
        if (isFenceClose(line, fenceChar, fenceLen)) inFence = false;
        continue;
      }
      const fenceOpen = matchFenceOpen(line);
      if (fenceOpen !== null) {
        inFence = true;
        fenceChar = fenceOpen.char;
        fenceLen = fenceOpen.length;
        continue;
      }

      // ATX heading (optionally with a closing `##` sequence).
      const atx = ATX_HEADING_RE.exec(line);
      if (atx !== null) {
        let text = atx[2] ?? "";
        text = text.replace(/[ \t]+#+[ \t]*$/, ""); // closing sequence
        const slug = slugify(stripInlineMarkdown(text));
        if (slug !== "") map[slug] = segIndex;
        continue;
      }

      // Setext underline: the PREVIOUS line is the heading text. A leading
      // `---`/`===` (no previous non-blank line) is a thematic break /
      // paragraph, not a setext heading.
      if (SETEXT_UNDERLINE_RE.test(line) && i > 0) {
        const prev = lines[i - 1];
        if (isPlainSetextTextLine(prev)) {
          const slug = slugify(stripInlineMarkdown(prev.trim()));
          if (slug !== "") map[slug] = segIndex;
        }
      }

      // Single-line HTML headings (<h1>..<h6>) — cheap approximation (see
      // header). Nested/multi-line html headings are NOT mapped (documented).
      HTML_HEADING_RE.lastIndex = 0;
      let hMatch: RegExpExecArray | null;
      while ((hMatch = HTML_HEADING_RE.exec(line)) !== null) {
        const innerText = hMatch[2].replace(/<[^>]*>/g, "");
        const slug = slugify(stripInlineMarkdown(innerText));
        if (slug !== "") map[slug] = segIndex;
      }
    }
  });

  return map;
}