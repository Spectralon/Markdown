/**
 * mermaid — pure, framework-free helpers for GitHub-style mermaid diagram
 * rendering (ARCHITECTURE.md §10.4 / §10.6).
 *
 * NO React / React Native / WebView imports. The heavy inlined mermaid UMD
 * source is NEVER imported here — it is passed in as an argument
 * (`buildMermaidHtml({ mermaidJs })`) so this module (and its tests) stay tiny
 * and the multi-MB string never loads under Jest.
 *
 * All three helpers are deterministic and unit-tested in `mermaid.test.ts`.
 */

/** mermaid theme literals we allow (whitelist — never user input). */
export type MermaidTheme = "dark" | "default";

/**
 * True when a fenced-code language identifier denotes a mermaid diagram.
 * Case-insensitive and whitespace-trimmed; `undefined`/empty → false.
 */
export function isMermaidFence(lang: string | undefined): boolean {
  if (typeof lang !== "string") return false;
  return lang.trim().toLowerCase() === "mermaid";
}

/** Map the app's dark-mode flag to a mermaid built-in theme name. */
export function getMermaidTheme(isDark: boolean): MermaidTheme {
  return isDark ? "dark" : "default";
}

export interface BuildMermaidHtmlOptions {
  /** Raw diagram source from the fenced block (untrusted; JSON-escaped). */
  code: string;
  /** App dark-mode flag → selects the whitelisted mermaid theme. */
  isDark: boolean;
  /** Themed surface colour the transparent WebView body merges into. */
  backgroundColor: string;
  /** Text/error colour for the in-document error fallback styling. */
  textColor: string;
  /** The inlined, trusted mermaid UMD source (passed by reference). */
  mermaidJs: string;
}

/**
 * Build a fully self-contained HTML document that renders a single mermaid
 * diagram and reports its measured height back to React Native via
 * `window.ReactNativeWebView.postMessage`.
 *
 * Safety (ARCHITECTURE.md §10.6 "Injection / escaping rules"):
 *  - the diagram `code` is injected as `JSON.stringify(code)` — never
 *    string-concatenated — so `</script>`, backticks, quotes and `${}` are all
 *    neutralised.
 *  - `theme` is restricted to the `getMermaidTheme` whitelist.
 *  - `mermaid.initialize({ securityLevel: 'strict' })` disables HTML/JS in
 *    labels (defence-in-depth).
 */
export function buildMermaidHtml(opts: BuildMermaidHtmlOptions): string {
  const { code, isDark, backgroundColor, textColor, mermaidJs } = opts;
  const theme = getMermaidTheme(isDark);

  // JSON.stringify produces a safe JS string literal: backticks, quotes and
  // `${` are encoded so they cannot break the literal. JSON does NOT escape the
  // `/` in `</script>`, and an HTML parser terminates a <script> on the literal
  // text `</script>` regardless of JS string context — so additionally escape
  // `<` as `\u003c`. This neutralises `</script>` (and any other tag) inside
  // the injected literal while keeping it byte-identical after JSON.parse.
  const codeJson = JSON.stringify(code).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>
  html, body { margin: 0; padding: 0; background: ${backgroundColor}; }
  #c { padding: 8px; text-align: center; }
  #c svg { max-width: 100%; height: auto; }
  .err { color: ${textColor}; font-family: monospace; white-space: pre-wrap;
         text-align: left; padding: 8px; }
</style>
</head>
<body>
<div id="c"></div>
<script>${mermaidJs}</script>
<script>
(function () {
  var post = function (o) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(o));
    }
  };
  function measure() {
    requestAnimationFrame(function () {
      var h = document.body.scrollHeight;
      post({ type: 'height', value: h });
    });
  }
  try {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: ${JSON.stringify(
      theme,
    )} });
    var code = ${codeJson};
    mermaid.render('msvg', code).then(function (r) {
      var el = document.getElementById('c');
      el.innerHTML = r.svg;
      if (r.bindFunctions) { r.bindFunctions(el); }
      measure();
    }).catch(function (e) {
      post({ type: 'error', message: String(e && e.message || e) });
    });
  } catch (e) {
    post({ type: 'error', message: String(e && e.message || e) });
  }
})();
</script>
</body>
</html>`;
}
