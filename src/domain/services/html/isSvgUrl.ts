/**
 * isSvgUrl — detect image URLs that resolve to SVG (FIX-P1 / Fix 4).
 *
 * RN's `<Image>` cannot decode `image/svg+xml`, so badge/shield URLs that return
 * SVG must be routed to `react-native-svg`'s `SvgUri` instead. This pure helper
 * classifies a URL as SVG when EITHER:
 *   - its path ends in `.svg` (ignoring query/hash), OR
 *   - it matches a known SVG-serving badge endpoint (these return SVG with no
 *     `.svg` extension): shields.io, *badge*.svg-style hosts, codecov graph
 *     badges, argos-ci, securityscorecards / OpenSSF scorecard, and GitHub
 *     Actions workflow badge SVGs.
 *
 * No React / RN imports. Unit-tested in `isSvgUrl.test.ts`.
 */

/** Host/path patterns that serve SVG even without a `.svg` extension. */
const SVG_BADGE_PATTERNS: ReadonlyArray<RegExp> = [
  // shields.io (and its custom-badge endpoint img.shields.io)
  /(^|\.)shields\.io\//i,
  // codecov coverage graph badges (…/graph/badge.svg already caught by .svg,
  // but the branch/graphs variants can omit it)
  /(^|\.)codecov\.io\/.*\/(badge|graph)/i,
  // argos-ci visual-diff status badges
  /(^|\.)argos-ci\.com\//i,
  // OpenSSF Scorecard / securityscorecards badges
  /securityscorecards\.dev\//i,
  /api\.securityscorecards\.dev\//i,
  // GitHub Actions workflow status badges:
  //   github.com/<o>/<r>/actions/workflows/<wf>/badge.svg  (has .svg → caught)
  //   github.com/<o>/<r>/workflows/<wf>/badge.svg          (has .svg → caught)
  // and the actions "badge" alias which can be served without extension.
  /github\.com\/[^/]+\/[^/]+\/(actions\/)?workflows?\/.*badge/i,
  // generic "/badge" path segment commonly used by SVG badge services
  /\/badge(\/|$|\?)/i,
];

/** Strip query string and hash, returning just the path portion lowercased. */
function pathOf(url: string): string {
  const noHash = url.split("#")[0];
  const noQuery = noHash.split("?")[0];
  return noQuery.toLowerCase();
}

/**
 * True when `url` is (or is known to serve) an SVG image. Defensive against
 * non-string / empty input.
 */
export function isSvgUrl(url: string): boolean {
  if (typeof url !== "string" || url.trim().length === 0) return false;
  const trimmed = url.trim();

  // 1) Explicit `.svg` extension on the path (ignoring query/hash).
  if (pathOf(trimmed).endsWith(".svg")) return true;

  // 2) Known SVG-serving badge endpoints (no extension).
  return SVG_BADGE_PATTERNS.some((re) => re.test(trimmed));
}
