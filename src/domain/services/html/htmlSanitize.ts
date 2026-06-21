/**
 * htmlSanitize — allow-list enforcement for the parsed HTML node tree
 * (ARCHITECTURE.md §11.9). PURE: no React / RN imports. Treats the .md author as
 * adversarial (same stance as §10's mermaid injection rules).
 *
 * Rules:
 *  - HARD-BLOCK (drop node AND subtree): script, style, iframe, object, embed,
 *    link, meta, form, input, base, title, head, html, body, textarea, button, select, option.
 *  - Unknown / non-allow-listed tags: drop the tag but KEEP its text/element
 *    children (graceful degradation).
 *  - Strip ALL `on*` event-handler attributes.
 *  - `href`/`src`: reject `javascript:`/`file:`/`data:`/`vbscript:` (set to "");
 *    keep `http(s)`/`mailto`/`#anchor`/relative.
 *  - Drop any attribute not on the per-tag allow-list.
 *
 * Unit-tested in `htmlSanitize.test.ts` (incl. `</script>` + `javascript:`
 * security regression).
 */
import type { ElementNode, HtmlNode } from "./htmlNodes";
import { classifyHref } from "./hrefClassifier";

/** Tags rendered natively (§11.9 table). Children of these are recursed. */
export const TAG_ALLOW_LIST: ReadonlySet<string> = new Set([
  "p",
  "div",
  "span",
  "a",
  "img",
  "svg",
  "b",
  "strong",
  "i",
  "em",
  "code",
  "sub",
  "sup",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "details",
  "summary",
  "ul",
  "ol",
  "li",
  // Inline svg children are kept verbatim (serialized later by svgClassifier).
  // They are handled specially: once inside <svg>, the whole subtree is kept.
]);

/** Tags whose node AND entire subtree are removed (§11.9 "Hard-blocked"). */
export const TAG_BLOCK_LIST: ReadonlySet<string> = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "link",
  "meta",
  "form",
  "input",
  "base",
  "title",
  "head",
  "html",
  "body",
  "textarea",
  "button",
  "select",
  "option",
  "noscript",
  "template",
]);

/** Per-tag allowed attributes (everything else dropped). */
export const ATTR_ALLOW_LIST: Readonly<Record<string, ReadonlySet<string>>> = {
  p: new Set(["align"]),
  div: new Set(["align"]),
  span: new Set([]),
  a: new Set(["href", "title"]),
  img: new Set(["src", "alt", "width", "height", "align"]),
  svg: new Set(["width", "height", "viewbox", "viewBox", "xmlns", "fill"]),
  h1: new Set(["align"]),
  h2: new Set(["align"]),
  h3: new Set(["align"]),
  h4: new Set(["align"]),
  h5: new Set(["align"]),
  h6: new Set(["align"]),
  details: new Set(["open"]),
};

/** URL-bearing attributes that must pass the href policy. */
const URL_ATTRS = new Set(["href", "src"]);

function isOnHandler(name: string): boolean {
  return /^on/i.test(name);
}

/**
 * Scrub a single element's attributes against the per-tag allow-list + URL
 * policy. Returns a new attrs map (never mutates input).
 */
function scrubAttrs(
  tag: string,
  attrs: Record<string, string>,
): Record<string, string> {
  const allowed = ATTR_ALLOW_LIST[tag];
  const out: Record<string, string> = {};

  for (const [rawKey, value] of Object.entries(attrs)) {
    const key = rawKey.toLowerCase();

    // Always strip event handlers, regardless of tag.
    if (isOnHandler(key)) continue;

    // If the tag has an allow-list, the attribute must be on it.
    if (allowed && !allowed.has(key) && !allowed.has(rawKey)) continue;

    // If the tag has NO allow-list entry, drop all attributes (safe default),
    // except inside <svg> subtrees which are handled by the caller.
    if (!allowed) continue;

    // URL policy for href/src.
    if (URL_ATTRS.has(key)) {
      const classified = classifyHref(value);
      if (classified.kind === "unsafe") continue; // drop javascript:/file:/data:
    }

    out[key] = value;
  }
  return out;
}

/**
 * Recursively serialize-friendly deep-copy of an svg subtree with on* handlers
 * stripped (svg children aren't in the global allow-list but are kept verbatim
 * so `serializeSvg` can reproduce the vector). URL attrs inside svg are scrubbed.
 */
function sanitizeSvgSubtree(node: ElementNode): ElementNode {
  const attrs: Record<string, string> = {};
  for (const [rawKey, value] of Object.entries(node.attrs)) {
    const key = rawKey.toLowerCase();
    if (isOnHandler(key)) continue;
    if (URL_ATTRS.has(key)) {
      const classified = classifyHref(value);
      if (classified.kind === "unsafe") continue;
    }
    attrs[rawKey] = value;
  }
  const children: HtmlNode[] = [];
  for (const child of node.children) {
    if (child.type === "text") {
      children.push(child);
    } else if (TAG_BLOCK_LIST.has(child.tag)) {
      // never allow script/style inside svg (forces webview anyway)
      continue;
    } else {
      children.push(sanitizeSvgSubtree(child));
    }
  }
  return { type: "element", tag: node.tag, attrs, children };
}

/**
 * Sanitize a single node. Returns the cleaned node, an array of nodes (when an
 * unknown tag is unwrapped to its surviving children), or `null` (when the node
 * and its subtree are dropped entirely).
 */
export function sanitizeNode(node: HtmlNode): HtmlNode | HtmlNode[] | null {
  if (node.type === "text") return node;

  const tag = node.tag;

  // Hard-blocked: drop node AND subtree.
  if (TAG_BLOCK_LIST.has(tag)) return null;

  // Inline SVG: keep the whole subtree (children not in the global allow-list).
  if (tag === "svg") {
    return sanitizeSvgSubtree(node);
  }

  const sanitizedChildren = sanitizeChildren(node.children);

  // Allow-listed tag: scrub attrs + keep sanitized children.
  if (TAG_ALLOW_LIST.has(tag)) {
    return {
      type: "element",
      tag,
      attrs: scrubAttrs(tag, node.attrs),
      children: sanitizedChildren,
    };
  }

  // Unknown tag: drop the tag, keep (already-sanitized) children.
  return sanitizedChildren;
}

/** Sanitize a list of nodes, flattening unwrapped children and dropping nulls. */
export function sanitizeChildren(nodes: HtmlNode[]): HtmlNode[] {
  const out: HtmlNode[] = [];
  for (const node of nodes) {
    const result = sanitizeNode(node);
    if (result === null) continue;
    if (Array.isArray(result)) out.push(...result);
    else out.push(result);
  }
  return out;
}

/** Top-level entry: parse-then-sanitize callers use this on a node array. */
export function sanitizeNodes(nodes: HtmlNode[]): HtmlNode[] {
  return sanitizeChildren(nodes);
}
