/**
 * githubRawUrl — rewrite GitHub `/blob/` image URLs to raw.githubusercontent.com
 * (FIX-P1 / Fix 5).
 *
 * A `github.com/<owner>/<repo>/blob/<ref>/<path>` URL serves an HTML page, not
 * the raw image bytes, so RN `<Image>` can't load it. GitHub's raw host returns
 * the actual file:
 *   github.com/<o>/<r>/blob/<ref>/<path>  →  raw.githubusercontent.com/<o>/<r>/<ref>/<path>
 *
 * Also handles the `?raw=true` blob form by stripping it and rewriting. Any URL
 * that isn't a github.com blob URL is returned UNCHANGED (idempotent / safe).
 *
 * No React / RN imports. Unit-tested in `githubRawUrl.test.ts`.
 */

// github.com/<owner>/<repo>/blob/<rest...>  — capture owner, repo, rest.
const BLOB_RE =
  /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i;

/**
 * Rewrite a github.com `/blob/` URL to its raw.githubusercontent.com equivalent.
 * Non-blob URLs (including already-raw URLs) are returned unchanged.
 */
export function rewriteGithubBlobToRaw(url: string): string {
  if (typeof url !== "string" || url.length === 0) return url;
  const m = BLOB_RE.exec(url);
  if (!m) return url;
  const [, owner, repo, rest] = m;
  // Drop a trailing `?raw=true` / `?raw=1` (and any other query) that the blob
  // form may carry — raw.githubusercontent.com serves the bytes directly.
  const cleanRest = rest.replace(/\?raw=(?:true|1)\b.*$/i, "");
  return `https://raw.githubusercontent.com/${owner}/${repo}/${cleanRest}`;
}
