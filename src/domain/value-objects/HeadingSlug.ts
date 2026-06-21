/**
 * GitHub-flavoured heading slug.
 *
 * Moved verbatim from `components/MarkdownViewer.tsx` (V6). Behavior MUST stay
 * byte-for-byte identical because Detox keys off `markdown-link-<slug>` testIDs
 * generated from this function.
 *
 * Algorithm (GitHub anchor):
 *   - trim
 *   - lowercase
 *   - strip everything that isn't a word char, space or hyphen
 *   - collapse runs of whitespace to a single hyphen
 *
 * e.g. "Building for Debug/Release" -> "building-for-debugrelease".
 */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}
