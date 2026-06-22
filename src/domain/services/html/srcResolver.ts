/**
 * srcResolver — pure `<img src>` resolution (ARCHITECTURE.md §11.5 / §11.10 C6).
 *
 * `http(s)` → remote (loadable by RN `Image`). Relative paths (`./img/x.png`,
 * `img/x.png`, `../x.png`, `/x.png`) and unknown/unsafe schemes →
 * `unresolvable`, so the caller renders the `alt` text / placeholder instead of
 * flashing a broken image. `data:` is rejected (unresolvable) per §11.9 v1.
 *
 * No React / RN imports. Unit-tested in `srcResolver.test.ts`.
 */
import { classifyHref } from "./hrefClassifier";

export interface ResolvedSrc {
  kind: "remote" | "unresolvable";
  /** Present only when `kind === 'remote'`. */
  uri?: string;
}

/**
 * Resolve an image `src`. Only absolute `http(s)` URLs are loadable on device;
 * everything else is `unresolvable`.
 */
export function resolveImgSrc(src: string | undefined): ResolvedSrc {
  if (typeof src !== "string" || src.trim().length === 0) {
    return { kind: "unresolvable" };
  }
  const classified = classifyHref(src);
  if (classified.kind === "external") {
    // `external` includes relative paths (no scheme). Only treat true http(s)
    // absolute URLs as remote/loadable.
    const lower = classified.value.toLowerCase();
    if (lower.startsWith("http://") || lower.startsWith("https://")) {
      return { kind: "remote", uri: classified.value };
    }
    return { kind: "unresolvable" };
  }
  // anchor / mailto / unsafe (incl. data:) → not a loadable image.
  return { kind: "unresolvable" };
}
