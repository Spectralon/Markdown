/**
 * HtmlImage — render an HTML `<img>` (C1/C3/C6, ARCHITECTURE.md §11.6).
 *
 * Thin adapter: parses the `<img>` attrs and delegates to the SHARED
 * `MarkdownImage` component so HTML `<img>` and markdown `![]()` render with
 * IDENTICAL logic (SVG via SvgUri, raster state machine, github /blob/ rewrite,
 * visible error placeholder). See `MarkdownImage` for the behaviour (FIX-P1).
 *
 * `href`/`onPressLink` are threaded for the nested `<a><img></a>` case so
 * tapping the badge image opens the enclosing link.
 *
 * testID `markdown-html-image-<index>` (preserved, set by MarkdownImage).
 */
import React from "react";

import { parseImgAttrs } from "@/domain";

import MarkdownImage from "./MarkdownImage";

interface HtmlImageProps {
  attrs: Record<string, string>;
  index: number;
  /** Enclosing link href for the nested-badge case (`<a><img></a>`). */
  href?: string;
  /** External-open side effect for the nested-badge tap. */
  onPressLink?: (href: string) => void;
}

export default function HtmlImage({
  attrs,
  index,
  href,
  onPressLink,
}: HtmlImageProps) {
  const { src, alt, width, height } = parseImgAttrs(attrs);
  return (
    <MarkdownImage
      src={src}
      alt={alt}
      width={width}
      height={height}
      index={index}
      href={href}
      onPressLink={onPressLink}
    />
  );
}
