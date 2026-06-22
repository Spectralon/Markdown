/**
 * detailsTokens — re-associate a markdown-it block-token stream so a
 * blank-line-split `<details>` disclosure renders its inner Markdown INSIDE the
 * collapsible body (ARCHITECTURE.md §11.6 / C7).
 *
 * WHY: CommonMark's HTML-block rule (type 6) ends a raw HTML block at the first
 * blank line. So a GitHub-style table of contents like
 *
 *   <details>
 *   <summary>Expand contents</summary>
 *                              <-- blank line ENDS the html_block here
 *   - [About](#about)
 *
 *   </details>
 *
 * tokenizes as THREE flat siblings:
 *   html_block("<details>\n<summary>…</summary>\n")
 *   bullet_list … (the links, as ordinary Markdown blocks)
 *   html_block("</details>")
 *
 * The renderer's `<details>` node therefore only contains the summary and the
 * list spills out below it. This helper rewrites that flat run into a properly
 * NESTED token sequence the library's `tokensToAST` can fold into one subtree:
 *
 *   details_open (nesting +1)
 *     summary_open (nesting +1) / inline("Expand contents") / summary_close (-1)
 *     …the in-between blocks UNCHANGED (bullet_list with real link tokens)…
 *   details_close (nesting -1)
 *
 * The in-between blocks are moved verbatim, so the list links stay genuine
 * `link` tokens (tappable `#anchor` navigation) — nothing is flattened to text.
 *
 * PURE TS: no React / RN / markdown-it import. The markdown-it `Token`
 * constructor and (optional) inline parser are INJECTED so this is unit-testable
 * with plain object stand-ins.
 *
 * SCOPE GUARD: a well-formed single-block `<details>…</details>` (no
 * block-splitting blank line) stays as ONE `html_block` token and is left
 * untouched — it is still handled by the existing HtmlRenderer `details` branch
 * (C7), so this fix is additive and cannot regress that path.
 */

/** Minimal structural view of a markdown-it block token we read/produce. */
export interface DetailsToken {
  type: string;
  tag: string;
  nesting: number;
  block: boolean;
  content: string;
  children?: unknown;
  attrSet?: (name: string, value: string) => void;
  [key: string]: unknown;
}

/** Factory matching markdown-it's `new Token(type, tag, nesting)` signature. */
export type TokenFactory = (
  type: string,
  tag: string,
  nesting: number,
) => DetailsToken;

/**
 * Optional inline parser (markdown-it's `md.inline.parse`). When provided, the
 * synthetic summary `inline` token's children are populated so summary markup
 * (e.g. `**bold**`) renders; when absent the inline token still carries the raw
 * text content and renders as plain text.
 */
export type InlineParser = (content: string, children: unknown[]) => void;

const DETAILS_OPEN_RE = /<details(\s[^>]*)?>/i;
const DETAILS_CLOSE_RE = /<\/details\s*>/i;
const SUMMARY_RE = /<summary[^>]*>([\s\S]*?)<\/summary>/i;
const OPEN_ATTR_HAS_OPEN_RE = /\bopen\b/i;

/** True for an `html_block` token that OPENS a details without closing it. */
function isUnbalancedDetailsOpen(tok: DetailsToken): boolean {
  return (
    tok.type === "html_block" &&
    DETAILS_OPEN_RE.test(tok.content) &&
    !DETAILS_CLOSE_RE.test(tok.content)
  );
}

/** True for an `html_block` token whose sole content is the `</details>` close. */
function isDetailsCloseBlock(tok: DetailsToken): boolean {
  return (
    tok.type === "html_block" && /^\s*<\/details\s*>\s*$/i.test(tok.content)
  );
}

/** Find the index of the matching `</details>` close block after `from`. */
function findCloseIndex(tokens: DetailsToken[], from: number): number {
  for (let k = from + 1; k < tokens.length; k++) {
    if (isDetailsCloseBlock(tokens[k])) return k;
  }
  return -1;
}

/**
 * Rewrite a flat block-token stream, folding each blank-line-split `<details>`
 * run into a nested `details_open`/`summary`/…body…/`details_close` sequence.
 *
 * @param tokens   markdown-it block tokens (read-only; a NEW array is returned).
 * @param newToken markdown-it `Token` constructor.
 * @param parseInline optional inline parser to populate the summary's children.
 * @returns a new token array with re-associated details runs.
 */
export function reassociateDetailsTokens(
  tokens: DetailsToken[],
  newToken: TokenFactory,
  parseInline?: InlineParser,
): DetailsToken[] {
  const out: DetailsToken[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    if (isUnbalancedDetailsOpen(tok)) {
      const close = findCloseIndex(tokens, i);
      if (close !== -1) {
        // --- details_open ---
        const openAttr = DETAILS_OPEN_RE.exec(tok.content);
        const hasOpen =
          openAttr != null && OPEN_ATTR_HAS_OPEN_RE.test(openAttr[1] ?? "");
        const dOpen = newToken("details_open", "details", 1);
        dOpen.block = true;
        if (hasOpen && typeof dOpen.attrSet === "function") {
          dOpen.attrSet("open", "");
        }
        out.push(dOpen);

        // --- summary (extracted from the opening html_block, if present) ---
        const sum = SUMMARY_RE.exec(tok.content);
        if (sum) {
          const sOpen = newToken("summary_open", "summary", 1);
          sOpen.block = true;
          const sInline = newToken("inline", "", 0);
          sInline.block = true;
          sInline.content = sum[1].trim();
          const sChildren: unknown[] = [];
          if (parseInline) parseInline(sInline.content, sChildren);
          sInline.children = sChildren;
          const sClose = newToken("summary_close", "summary", -1);
          sClose.block = true;
          out.push(sOpen, sInline, sClose);
        }

        // --- body: the in-between block tokens, moved verbatim ---
        for (let k = i + 1; k < close; k++) out.push(tokens[k]);

        // --- details_close ---
        const dClose = newToken("details_close", "details", -1);
        dClose.block = true;
        out.push(dClose);

        i = close; // skip everything we just consumed
        continue;
      }
    }

    out.push(tok);
  }

  return out;
}
