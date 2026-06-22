/**
 * Jest stub for `mermaidSource.generated.ts` (the ~3.3 MB inlined mermaid UMD).
 *
 * Wired via `moduleNameMapper` in `jest.unit.config.js` so unit tests never
 * load the multi-megabyte real source. The marker value lets tests assert that
 * `buildMermaidHtml` embeds whatever `mermaidJs` it is handed.
 */
export const MERMAID_JS = "/*__MERMAID_JS_STUB__*/";
