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
  Platform,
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
/**
 * Uniform badge height (web). shields.io / GitHub render status badges at ~20px
 * tall. Dimensionless SVG badges therefore default to a FIXED 20px height with
 * width:auto so every badge in a row is the SAME height and its width scales to
 * the badge's own aspect ratio (instead of each shrinking to its own intrinsic
 * height as a squished flex item). Explicit width/height in the markdown still
 * win over this default.
 */
const DEFAULT_BADGE_HEIGHT = 20;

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
  // `inlineBadge` (web only): a nested badge `[![alt](img)](href)` is rendered
  // as a DOM <img display:inline-block>. RN-web renders the wrapping Pressable
  // as a flex View (the markdown paragraph lays its image-link children out in a
  // `flexDirection:row; flexWrap:wrap` row). Without an explicit style the
  // wrapper became a flex item that grew/shrank to share the row width equally
  // (`flex:1`), squishing every badge to a different sub-20px height on ONE
  // never-wrapping line. Forcing the wrapper to `display:inline-block` +
  // `flexGrow/Shrink:0` makes it size to its badge's content so the row's
  // `flexWrap:wrap` actually wraps onto new lines when the viewport is exceeded.
  // Native is untouched (the prop is only set from the web SVG branch).
  const wrap = (
    child: React.ReactNode,
    inlineBadge = false,
  ): React.ReactElement => {
    const webBadge = inlineBadge && Platform.OS === "web";
    if (href && onPressLink) {
      return (
        <Pressable
          testID={testID}
          accessibilityRole="link"
          onPress={() => onPressLink(href)}
          style={webBadge ? styles.inlineBadgeWrap : undefined}
        >
          {child}
        </Pressable>
      );
    }
    // No link. On web a bare badge <img> would otherwise be a direct flex item
    // of the row container (default RN-web `flex:1 1 0%`, atomic r-flex-13awgt0),
    // collapsing to an equal share and preventing the row from wrapping. Wrap it
    // in a `flex:0` (→ CSS flex:0 0 auto) View so it sizes to its own content and
    // the row's flexWrap:wrap can flow onto new lines. Native is unaffected.
    if (webBadge) {
      return <View style={styles.inlineBadgeWrap}>{child}</View>;
    }
    // The inner element carries the testID directly.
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
    // Web (badge-row fix): `SvgUri` requires an EXPLICIT width/height, so SVG
    // badges (which carry no width/height attrs) were forced to a fixed
    // DEFAULT_WIDTH×DEFAULT_HEIGHT (200×150) box. A row of shields.io badges
    // therefore stacked as giant 150px-tall blocks instead of a flowing,
    // wrapping inline row of ~20px badges. On web, render the SVG with a native
    // DOM <img> so the browser sizes it to its INTRINSIC dimensions
    // (height:auto). When the markdown supplied explicit width/height we honour
    // them; otherwise the badge takes its natural size, capped at maxWidth:100%.
    // `display:inline-block` + `verticalAlign:middle` makes consecutive badges
    // flow inline and wrap (matching GitHub's `<p>` badge row). Native
    // (iOS/Android) keeps the SvgUri → WebView path below, untouched.
    if (Platform.OS === "web") {
      const imgStyle: Record<string, unknown> = {
        maxWidth: "100%",
        display: "inline-block",
        verticalAlign: "middle",
        // The badge wrapper is a RN-web flex column with the default
        // `align-items:stretch`. An <img> with `width:auto; height:20px` placed
        // as a flex item is stretched on the cross (horizontal) axis against a
        // shrink-wrapping parent, and because the SVG's intrinsic aspect ratio
        // is NOT applied in that ambiguous flex context the width collapses to a
        // ~31px sliver. `alignSelf:flex-start` opts the img OUT of the stretch so
        // it falls back to its INTRINSIC size: `height:20px` + `width:auto` then
        // scales width by the SVG's real aspect ratio (≈94px for an NPM badge).
        alignSelf: "flex-start",
        flexShrink: 0,
      };
      // Problem 1 (uniform height): dimensionless SVG badges default to a FIXED
      // 20px height with width:auto so every badge in a row is the SAME height
      // and its width scales to its own aspect ratio — instead of each <img>
      // squishing to a different sub-20px height as a flex item. Explicit
      // width/height from the markdown still win.
      imgStyle.height = height ?? DEFAULT_BADGE_HEIGHT;
      imgStyle.width = width ?? "auto";
      return wrap(
        React.createElement("img", {
          // Raw DOM <img>: React DOM does NOT map RN's `testID` → `data-testid`
          // (that mapping only happens for RN components). Emit `data-testid`
          // directly so the testID contract (markdown-html-image-<index>) and
          // Playwright's getByTestId keep working — and so React stops warning
          // about an unrecognized `testID` prop on a DOM element.
          ...(href && onPressLink ? {} : { "data-testid": testID }),
          src: uri,
          alt: alt || "",
          style: imgStyle,
        }),
        // Problem 2 (wrapping): make the link wrapper an inline-block flex:none
        // item so the row's flexWrap:wrap actually wraps onto new lines.
        true,
      );
    }
    if (!svgFailed) {
      return wrap(
        <View
          testID={href && onPressLink ? undefined : testID}
          style={{ width: w, height: h, maxWidth: "100%" }}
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
    // SvgUri failed (native only; web is handled above).
    // WebView fallback (native only): render the SVG URL inside a sized WebView.
    const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>html,body{margin:0;padding:0;background:transparent;}img{width:100%;height:auto;}</style></head><body><img src="${uri}"/></body></html>`;
    return wrap(
      <View
        testID={href && onPressLink ? undefined : testID}
        style={{ width: w, height: h, maxWidth: "100%" }}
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
    maxWidth: "100%",
    overflow: "hidden",
  },
  // Web badge-row wrapper (Problem 2). The parent row is
  // `flexDirection:row; flexWrap:wrap`, so each link wrapper is a FLEX ITEM.
  // RN-web's default for a View/Pressable is `flex:1 1 0%` (atomic class
  // r-flex-13awgt0), which makes every badge collapse to an equal share and the
  // row NEVER overflows/wraps. Defining the override via StyleSheet.create (not
  // a raw inline object) makes RN-web emit a proper atomic override class.
  // RN's `flex: 0` shorthand maps to CSS `flex: 0 0 auto`, so the wrapper sizes
  // to its content and the row wraps onto new lines when the viewport is
  // exceeded. Native is unaffected (this style is only applied on web).
  inlineBadgeWrap: {
    // Explicit longhands (NOT `flex:0`): RN-web compiles `flex:0` to
    // `flexGrow:0; flexShrink:1; flexBasis:0%`, which still lets the badge
    // SHRINK to a sliver instead of keeping its intrinsic width and letting the
    // row wrap. We need flexShrink:0 + flexBasis:auto so each badge keeps its
    // content width and the row's flexWrap:wrap actually breaks onto new lines.
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
    alignSelf: "flex-start",
    maxWidth: "100%",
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
    maxWidth: "100%",
    marginVertical: 2,
  },
  altText: {
    fontSize: 13,
    fontStyle: "italic",
  },
});
