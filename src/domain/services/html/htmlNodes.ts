/**
 * htmlNodes — htmlparser2 adapter producing a flat, serializable node tree
 * (ARCHITECTURE.md §11.5). PURE TypeScript: no React / React Native / Expo / DOM
 * imports. htmlparser2's `Parser` class is pure JS with no Node `Buffer`/`Stream`
 * built-ins required, so this module is Hermes-safe and Jest-unit-testable.
 *
 * The `onopentag`/`ontext`/`onclosetag`/`oncomment` streaming callbacks map 1:1
 * onto a tree builder. We deliberately do NOT materialise a browser DOM.
 *
 * Behaviour locked by tests (`htmlNodes.test.ts`):
 *  - nesting (C1/C3/C7) preserved as `children`
 *  - unclosed tags auto-closed at EOF (C2) — htmlparser2 emits the close events
 *  - HTML comments dropped (C8) — `oncomment` is intentionally not wired
 *  - HTML entities decoded by htmlparser2 (`&amp;` → `&`, `&#39;` → `'`)
 */
import { Parser } from "htmlparser2";

/** A text node (already entity-decoded by htmlparser2). */
export interface TextNode {
  type: "text";
  value: string;
}

/** An element node: lowercased tag name, raw attribute map, recursive children. */
export interface ElementNode {
  type: "element";
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

export type HtmlNode = ElementNode | TextNode;

/** Narrowing helper — true for `ElementNode`. */
export function isElement(node: HtmlNode): node is ElementNode {
  return node.type === "element";
}

/** Narrowing helper — true for `TextNode`. */
export function isText(node: HtmlNode): node is TextNode {
  return node.type === "text";
}

/**
 * Parse a raw HTML fragment into a serializable `HtmlNode[]` tree.
 *
 * Tolerant: unclosed tags (C2) are auto-closed by htmlparser2 at EOF. HTML
 * comments (C8) are dropped because `oncomment` is not wired. `recognizeSelfClosing`
 * keeps `<img/>`/`<br/>` (C5/C6) from swallowing following siblings.
 */
export function parseHtmlToNodes(raw: string): HtmlNode[] {
  if (typeof raw !== "string" || raw.length === 0) return [];

  const root: ElementNode = {
    type: "element",
    tag: "#root",
    attrs: {},
    children: [],
  };
  const stack: ElementNode[] = [root];

  const push = (node: HtmlNode) => {
    stack[stack.length - 1].children.push(node);
  };

  // htmlparser2 emits a separate `ontext` callback for each segment around a
  // decoded entity (e.g. `a &amp; b` → "a ", "&", " b"). Coalesce contiguous
  // text into a single node so callers see "a & b" as one TextNode — this is
  // also what the renderer wants.
  const pushText = (text: string) => {
    const siblings = stack[stack.length - 1].children;
    const last = siblings[siblings.length - 1];
    if (last && last.type === "text") {
      last.value += text;
      return;
    }
    push({ type: "text", value: text });
  };

  const parser = new Parser(
    {
      onopentag(name, attrs) {
        const el: ElementNode = {
          type: "element",
          tag: name.toLowerCase(),
          // htmlparser2 lowercases attribute keys with `lowerCaseAttributeNames`.
          attrs: { ...attrs },
          children: [],
        };
        push(el);
        stack.push(el);
      },
      ontext(text) {
        if (text.length === 0) return;
        pushText(text);
      },
      onclosetag() {
        // Never pop the synthetic root.
        if (stack.length > 1) stack.pop();
      },
      // oncomment intentionally omitted → comments (C8) are dropped.
    },
    {
      decodeEntities: true,
      lowerCaseTags: true,
      lowerCaseAttributeNames: true,
      recognizeSelfClosing: true,
    },
  );

  parser.write(raw);
  parser.end();

  return root.children;
}
