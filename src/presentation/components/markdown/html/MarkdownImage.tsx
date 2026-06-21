/**
 * MarkdownImage — the SHARED image component used by BOTH the markdown `image`
 * rule and HTML `<img>` (FIX-P1 / Fix 4 & 5). Single source of truth for image
 * rendering so behaviour is identical on both paths.
 *
 * Behaviour (FIX-P1 diagnosis, verbatim):
 *  - GitHub `/blob/` raster URLs are rewritten to raw.githubusercontent.com
 *    (`rewriteGithubBlobToRaw`) so RN `<Image>` gets the actual bytes (Fix 5).
 *  - `remote && isSvgUrl(uri)` → `react-native-svg`'s `SvgUri` (badges/shields
 *    return `image/svg+xml`, which RN `<Image>` can't decode). If SvgUri errors,
 *    fall back to a WebView rendering the URL.
 *  - `remote && raster` → RN `<Image>` driven by an explicit
 *    loading → loaded → error state machine, a sensible default width +
 *    aspectRatio (never 0×0), and a VISIBLE error placeholder on failure
 *    (never an infinite spinner).
 *  - unresolvable (relative/unsafe/data:) → muted alt-text placeholder.
 *  - Nested badge `[![alt](img)](link)` / `<a><img></a>`: when `href` is set the
 *    whole image is wrapped in a Pressable that opens the external link.
 *
 * testID `markdown-html-image-<index>` (PRESERVED for both paths).
 */
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SvgUri } from "react-native-svg";
import { WebView } from "react-native-webview";

import { isSvgUrl, resolveImgSrc, rewriteGithubBlobToRaw } from "@/domain";
import { useTheme } from "@/presentation/hooks/useTheme";

export interface MarkdownImageProps {
  /** Raw image source (markdown `![](src)` or HTML `<img src>`). */
  src: string;
  alt?: string;
  /** Validated/clamped width attr (px), if any. */
  width?: number;
  /** Validated/clamped height attr (px), if any. */
  height?: number;
  /** Per-document image index for the stable testID. */
  index: number;
  /**
   * Optional enclosing link href (nested-badge case). When present the image is
   * wrapped in a Pressable that calls `onPressLink(href)`.
   */
  href?: string;
  /** External-open side effect (Linking.openURL) — supplied by the caller. */
  onPressLink?: (href: string) => void;
}

const DEFAULT_WIDTH = 200;
const DEFAULT_HEIGHT = 150;
const DEFAULT_ASPECT = DEFAULT_WIDTH / DEFAULT_HEIGHT;

type RasterState = "loading" | "loaded" | "error";

export default function MarkdownImage({
  src,
  alt,
  width,
  height,
  index,
  href,
  onPressLink,
}: MarkdownImageProps) {
  const { colors } = useTheme();
  const testID = `markdown-html-image-${index}`;

  // Fix 5: rewrite github /blob/ → raw before classifying.
  const rewritten = rewriteGithubBlobToRaw((src ?? "").trim());
  const resolved = resolveImgSrc(rewritten);

  const [svgFailed, setSvgFailed] = useState(false);
  const [rasterState, setRasterState] = useState<RasterState>("loading");

  // Helper to optionally wrap content in a Pressable that opens `href`.
  const wrap = (child: React.ReactNode): React.ReactElement => {
    if (href && onPressLink) {
      return (
        <Pressable
          testID={testID}
          accessibilityRole="link"
          onPress={() => onPressLink(href)}
        >
          {child}
        </Pressable>
      );
    }
    // No link: the inner element carries the testID directly.
    return <>{child}</>;
  };

  // --- Unresolvable: muted alt-text placeholder. ---
  if (resolved.kind !== "remote" || !resolved.uri) {
    return wrap(
      <View
        testID={href && onPressLink ? undefined : testID}
        style={[
          styles.placeholder,
          {
            backgroundColor: colors.surfaceVariant,
            borderColor: colors.border,
            width: width ?? undefined,
            minHeight: height ?? undefined,
          },
        ]}
      >
        <Text style={[styles.altText, { color: colors.secondaryText }]}>
          {alt ? alt : "🖼 image"}
        </Text>
      </View>,
    );
  }

  const uri = resolved.uri;

  // --- SVG path (Fix 4): SvgUri, with WebView fallback on SvgUri error. ---
  if (isSvgUrl(uri)) {
    const w = width ?? DEFAULT_WIDTH;
    const h = height ?? Math.round(w / DEFAULT_ASPECT);
    if (!svgFailed) {
      return wrap(
        <View
          testID={href && onPressLink ? undefined : testID}
          style={{ width: w, height: h }}
        >
          <SvgUri
            uri={uri}
            width="100%"
            height="100%"
            onError={() => setSvgFailed(true)}
          />
        </View>,
      );
    }
    // WebView fallback: render the SVG URL inside a sized WebView.
    const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>html,body{margin:0;padding:0;background:transparent;}img{width:100%;height:auto;}</style></head><body><img src="${uri}"/></body></html>`;
    return wrap(
      <View
        testID={href && onPressLink ? undefined : testID}
        style={{ width: w, height: h }}
      >
        <WebView
          originWhitelist={["*"]}
          source={{ html, baseUrl: "" }}
          style={{ width: w, height: h, backgroundColor: "transparent" }}
          javaScriptEnabled
          scrollEnabled={false}
        />
      </View>,
    );
  }

  // --- Raster path (Fix 4): explicit state machine + visible error box. ---
  // Never 0×0: default width + aspect ratio when dimensions are missing.
  const boxWidth = width ?? (height ? undefined : DEFAULT_WIDTH);
  const boxHeight = height ?? undefined;
  const sizeStyle =
    width && height
      ? { width, height }
      : boxWidth
        ? { width: boxWidth, aspectRatio: DEFAULT_ASPECT }
        : { width: DEFAULT_WIDTH, aspectRatio: DEFAULT_ASPECT };

  if (rasterState === "error") {
    return wrap(
      <View
        testID={href && onPressLink ? undefined : testID}
        style={[
          styles.placeholder,
          sizeStyle as any,
          {
            backgroundColor: colors.surfaceVariant,
            borderColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.altText, { color: colors.secondaryText }]}>
          {alt ? `🖼 ${alt}` : "🖼 image unavailable"}
        </Text>
      </View>,
    );
  }

  return wrap(
    <View
      testID={href && onPressLink ? undefined : testID}
      style={[styles.rasterWrap, sizeStyle as any]}
    >
      <Image
        source={{ uri }}
        accessibilityLabel={alt || undefined}
        resizeMode="contain"
        style={StyleSheet.absoluteFill}
        onLoad={() => setRasterState("loaded")}
        onError={() => setRasterState("error")}
      />
      {rasterState === "loading" ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={colors.secondaryText} />
        </View>
      ) : null}
    </View>,
  );
}

const styles = StyleSheet.create({
  rasterWrap: {
    marginVertical: 2,
    alignSelf: "flex-start",
    overflow: "hidden",
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  placeholder: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    marginVertical: 2,
  },
  altText: {
    fontSize: 13,
    fontStyle: "italic",
  },
});
