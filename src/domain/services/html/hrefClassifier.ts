/**
 * hrefClassifier — pure URL policy for HTML `<a href>` / `<img src>`
 * (ARCHITECTURE.md §11.5 / §11.9). Mirrors the existing link policy:
 *   - `#anchor` → in-document scroll
 *   - `http`/`https` → external open
 *   - `mailto:` → external open
 *   - everything else (`javascript:`, `file:`, `data:`, …) → unsafe (rejected)
 *
 * No React / RN imports. Unit-tested in `hrefClassifier.test.ts`.
 */

export type HrefKind = "anchor" | "external" | "mailto" | "unsafe";

export interface ClassifiedHref {
  kind: HrefKind;
  /** For anchors, the slug source WITHOUT the leading '#'. Otherwise the raw value. */
  value: string;
}

/**
 * Classify an `href`/`src` URL against the allow policy (§11.9).
 *
 * `data:` is rejected by default for v1 (including `data:image/...`), per the
 * §11.9 decision point. `javascript:`/`file:`/`vbscript:` are always unsafe.
 */
export function classifyHref(href: string | undefined): ClassifiedHref {
  if (typeof href !== "string") return { kind: "unsafe", value: "" };

  const trimmed = href.trim();
  if (trimmed.length === 0) return { kind: "unsafe", value: "" };

  // In-document anchor.
  if (trimmed.startsWith("#")) {
    return { kind: "anchor", value: trimmed.slice(1) };
  }

  // Compare the scheme case-insensitively. A scheme is the text before the
  // first ':' that contains no '/', '?' or '#'.
  const lower = trimmed.toLowerCase();
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(lower);
  const scheme = schemeMatch ? schemeMatch[1] : "";

  if (scheme === "http" || scheme === "https") {
    return { kind: "external", value: trimmed };
  }
  if (scheme === "mailto") {
    return { kind: "mailto", value: trimmed };
  }
  if (
    scheme === "javascript" ||
    scheme === "file" ||
    scheme === "data" ||
    scheme === "vbscript"
  ) {
    return { kind: "unsafe", value: trimmed };
  }

  // No scheme at all → relative URL (e.g. `./docs.html`). Treat relative links
  // as external candidates (the OS/link handler decides); they are not unsafe.
  if (scheme === "") {
    return { kind: "external", value: trimmed };
  }

  // Unknown/exotic scheme → reject.
  return { kind: "unsafe", value: trimmed };
}
