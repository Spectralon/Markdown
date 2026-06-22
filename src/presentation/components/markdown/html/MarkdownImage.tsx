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
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { fetchText, SvgUri, SvgXml } from "react-native-svg";
import { WebView } from "react-native-webview";

import {
  isSvgUrl,
  resolveImgSrc,
  rewriteGithubBlobToRaw,
  svgAspectRatio,
} from "@/domain";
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
 * Uniform badge height (web AND native). shields.io / GitHub render status
 * badges at ~20px tall. Dimensionless SVG badges therefore default to a FIXED
 * 20px height with a proportional width so every badge in a row is the SAME
 * height and its width scales to the badge's own aspect ratio (instead of each
 * shrinking to its own intrinsic height as a squished flex item). Explicit
 * width/height in the markdown still win over this default.
 *
 * Shared by both platforms: web feeds it to a DOM `<img>` (`height:20`,
 * `width:auto`), native feeds it to `react-native-svg`'s `SvgXml`
 * (`height={20}`, `width={20 * aspectRatio}`) — see the native SVG branch.
 */
const DEFAULT_BADGE_HEIGHT = 20;
/**
 * Provisional badge width used on native ONLY while the SVG XML is still being
 * fetched (to compute the real aspect ratio) or when the ratio can't be
 * derived. A typical shields.io badge is ~4-5× wider than tall; 4.7 ≈ a
 * single-segment NPM badge. Once the real aspect ratio resolves the width is
 * replaced with `DEFAULT_BADGE_HEIGHT * ratio`.
 */
const FALLBACK_BADGE_ASPECT = 4.7;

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
  // Full-width raster fix: when a raster `<img>` has NO explicit width/height
  // (the linked banner case), we render it at `width:'100%'` of the content
  // column and drive its height via RN's `aspectRatio` style (works on native
  // AND web). The TRUE intrinsic ratio isn't known at first paint, so we measure
  // the remote bytes' real pixel size with `Image.getSize` and store the derived
  // ratio here. Until it resolves we fall back to DEFAULT_ASPECT (placeholder
  // only — the FINAL state is full-width + true ratio). Explicit-dimension
  // images never enter this path (see `needsIntrinsicMeasure`).
  const [intrinsicAspect, setIntrinsicAspect] = useState<number | undefined>(
    undefined,
  );

  // Native badge-row fix (Problem 1: uniform height). A dimensionless SVG badge
  // (shields.io/GitHub status shield, no width/height in the markdown) must
  // render at a UNIFORM 20px height with a PROPORTIONAL width on native. Unlike
  // a browser `<img>`, react-native-svg sizes the SVG to the explicit width×
  // height of its box and does NOT auto-derive the missing dimension from the
  // SVG's intrinsic aspect ratio. We therefore fetch the badge's XML once,
  // compute its aspect ratio (`svgAspectRatio`), and render `SvgXml` at
  // height=20, width=20*ratio. `badgeXml` doubles as the rendered source so we
  // don't fetch twice. While unresolved we use a provisional width; on fetch
  // failure we fall through to the WebView path (which is sized to 20px too).
  const resolvedUri = resolved.kind === "remote" ? resolved.uri : undefined;
  // Problem 1b: an SVG with an EXPLICIT width OR height (e.g. the favicon
  // `<img height="150">`) must NOT be treated as a dimensionless 20px badge —
  // it should honor its explicit dimension on native. The old `!(width &&
  // height)` test was true when only ONE dim was given (height but no width),
  // so the favicon collapsed to the uniform 20px badge box. Use `!(width ||
  // height)`: only a TRULY dimensionless SVG (no width AND no height) is a badge.
  const isDimensionlessSvgBadge =
    Platform.OS !== "web" &&
    !!resolvedUri &&
    isSvgUrl(resolvedUri) &&
    !(width || height);

  // Problem 1b: a native SVG with EXACTLY ONE explicit dimension (the favicon
  // `<img height="150">`, no width) must keep its true aspect ratio — render at
  // height=150 and derive the width from the SVG's intrinsic ratio. We need the
  // SVG XML to compute that ratio, so fetch it for this partial-dimension case
  // too (not just badges). `svgFitsAspect` drives the derived-width path below.
  const svgNeedsAspect =
    Platform.OS !== "web" &&
    !!resolvedUri &&
    isSvgUrl(resolvedUri) &&
    !(width && height) &&
    !!(width || height);

  const [badgeXml, setBadgeXml] = useState<string | null>(null);
  const [badgeAspect, setBadgeAspect] = useState<number | undefined>(undefined);

  useEffect(() => {
    if ((!isDimensionlessSvgBadge && !svgNeedsAspect) || !resolvedUri) return;
    let cancelled = false;
    // `fetchText` is react-native-svg's own URI fetcher (handles http(s)/file/
    // data: URIs) — reusing it keeps decoding behaviour identical to SvgUri.
    fetchText(resolvedUri)
      .then((xml) => {
        if (cancelled || !xml) return;
        setBadgeXml(xml);
        setBadgeAspect(svgAspectRatio(xml));
      })
      .catch(() => {
        // Network/parse failure → flip to the WebView fallback (sized to 20px).
        if (!cancelled) setSvgFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isDimensionlessSvgBadge, svgNeedsAspect, resolvedUri]);

  // Full-width raster fix: measure the remote raster's TRUE intrinsic pixel size
  // so a dimensionless banner renders at width:'100%' with its real aspectRatio
  // (instead of the hard-coded 200×1.3333 fallback). Only fires for a remote,
  // NON-SVG image WITHOUT explicit width/height. `Image.getSize` is RN's
  // standard async measure for a remote URI and resolves identically on native
  // and react-native-web, so the layout intent is platform-independent.
  const needsIntrinsicMeasure =
    !!resolvedUri && !isSvgUrl(resolvedUri) && !(width && height);

  useEffect(() => {
    if (!needsIntrinsicMeasure || !resolvedUri) return;
    let cancelled = false;
    Image.getSize(
      resolvedUri,
      (w, h) => {
        if (cancelled || !w || !h) return;
        setIntrinsicAspect(w / h);
      },
      () => {
        // Measure failed (network/decode) — keep the placeholder ratio; the
        // raster onError state machine handles a truly broken image.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [needsIntrinsicMeasure, resolvedUri]);

  // Helper to optionally wrap content in a Pressable that opens `href`.
  // `inlineBadge`: a nested badge `[![alt](img)](href)`. The markdown paragraph
  // lays its image-link children out in a `flexDirection:row; flexWrap:wrap` row,
  // so each link/image wrapper is a FLEX ITEM. Without an explicit style the
  // wrapper became a flex item that grew/shrank to share the row width equally
  // (RN/RN-web default `flex:1`), squishing every badge to a different height on
  // ONE never-wrapping line. Forcing the wrapper to `flexGrow/Shrink:0` +
  // `flexBasis:auto` makes it size to its badge's content so the row's
  // `flexWrap:wrap` actually wraps onto new lines when the viewport is exceeded.
  // This now applies to BOTH platforms (Problem 2 / native badge-row wrapping):
  // web renders the badge as a DOM <img>, native as a fixed-height SvgXml, and
  // in both cases the wrapper must opt out of flex grow/shrink to wrap the row.
  const wrap = (
    child: React.ReactNode,
    inlineBadge = false,
    badgeWidth?: number,
    fullWidth = false,
  ): React.ReactElement => {
    // Native badge-row wrapping (Problem 2): the wrapper is a flex item of the
    // `_badgeRow` (flexDirection:row; flexWrap:wrap; width:100%). On native
    // Yoga, `flexBasis:auto` makes the wrapper derive its main size from its
    // content — but when 10 wrappers' content overflows the line Yoga DISTRIBUTES
    // the row's width equally across them (≈25px each) and the row never wraps,
    // because an `auto` basis with no explicit width is treated as flexible. We
    // therefore feed an EXPLICIT definite `flexBasis` (= the badge's pixel width)
    // so Yoga knows each item's intrinsic main size; combined with flexShrink:0
    // the items keep their width and the row wraps onto new lines once a line is
    // full. Web is untouched (it gets `inlineBadgeWrap` without the basis; the
    // DOM <img> already sizes intrinsically).
    const badgeStyle =
      Platform.OS !== "web" && badgeWidth != null
        ? [styles.inlineBadgeWrap, { width: badgeWidth, flexBasis: badgeWidth }]
        : styles.inlineBadgeWrap;
    // Full-width-banner web fix. On web a linked full-width raster banner
    // (`<a href><img></a>`, no explicit dims) renders the image at
    // `width:'100%'`, but that percentage resolves against THIS Pressable
    // (RN-web's `role="link"` div). The Pressable shrink-wraps its content, so
    // the image's 100% collapses to ~0. Stretch the link wrapper to the full
    // content column (web only) so the chain has a definite width. Scoped to the
    // full-width raster branch ONLY (callers pass `fullWidth`); badges pass
    // `inlineBadge` instead and must stay shrink-wrapped side-by-side. Native is
    // untouched (Yoga `alignSelf:'stretch'` on the image already works).
    const linkStyle = inlineBadge
      ? badgeStyle
      : fullWidth && Platform.OS === "web"
        ? styles.fullWidthLinkWrap
        : undefined;
    if (href && onPressLink) {
      return (
        <Pressable
          testID={testID}
          accessibilityRole="link"
          onPress={() => onPressLink(href)}
          style={linkStyle}
        >
          {child}
        </Pressable>
      );
    }
    // No link. A bare badge would otherwise be a direct flex item of the row
    // container (default `flex:1 1 0%`), collapsing to an equal share and
    // preventing the row from wrapping. Wrap it in a `flex:0 0 auto` View so it
    // sizes to its own content and the row's flexWrap:wrap can flow onto new
    // lines. Applies to both web and native badges.
    if (inlineBadge) {
      return <View style={badgeStyle}>{child}</View>;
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
    // Problem 1b: honor a partial explicit dimension while preserving the SVG's
    // true aspect ratio. With only `height` (favicon `<img height="150">`),
    // derive width = height × ratio (and vice-versa) using the SVG's intrinsic
    // ratio fetched into `badgeAspect`; fall back to DEFAULT_ASPECT until the
    // XML resolves. When BOTH are given we honor them verbatim; when NEITHER we
    // keep the legacy 200×150 default box (badges take the dedicated path).
    const svgRatio = badgeAspect ?? DEFAULT_ASPECT;
    let w: number;
    let h: number;
    if (width && height) {
      w = width;
      h = height;
    } else if (height) {
      h = height;
      w = Math.round(height * svgRatio);
    } else if (width) {
      w = width;
      h = Math.round(width / svgRatio);
    } else {
      w = DEFAULT_WIDTH;
      h = Math.round(DEFAULT_WIDTH / DEFAULT_ASPECT);
    }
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
    // Native (Problem 1: uniform 20px height). `SvgUri`/`SvgXml` size the SVG to
    // the EXPLICIT width×height of their box and do NOT auto-derive a missing
    // dimension from the SVG's intrinsic aspect ratio — so a dimensionless badge
    // forced to the 200×150 default box rendered as a giant, non-uniform block
    // and the row never wrapped. For a dimensionless SVG badge we instead render
    // a FIXED 20px-tall box whose width = 20 × (the badge's own aspect ratio,
    // parsed from its viewBox/width/height via `svgAspectRatio`). Every badge in
    // the row is therefore the SAME height, each takes its natural width, and the
    // `flex:0 0 auto` wrapper lets the row's flexWrap:wrap break onto new lines.
    if (isDimensionlessSvgBadge && !svgFailed) {
      const ratio = badgeAspect ?? FALLBACK_BADGE_ASPECT;
      const badgeW = DEFAULT_BADGE_HEIGHT * ratio;
      return wrap(
        <View
          testID={href && onPressLink ? undefined : testID}
          style={{
            width: badgeW,
            height: DEFAULT_BADGE_HEIGHT,
            maxWidth: "100%",
          }}
        >
          {badgeXml ? (
            // We already fetched the XML to compute the ratio; render it directly
            // (SvgXml, no second network round-trip) at the fixed badge box.
            //
            // Native badge-row vertical-spacing fix (Problem 1b). Previously this
            // used `width="100%" height="100%"`: a PERCENTAGE size makes
            // react-native-svg lay the native RNSVGSvgView out at the SVG's
            // INTRINSIC pixel height (~150px for a shields badge) and report THAT
            // up to Yoga as the child's measured main/cross size. The parent
            // box's `height:20` clamps its OWN frame, but the wrapped `_badgeRow`
            // line still took its cross-size from the oversized measured child,
            // so each wrapped row sat ~160px below the previous one. Giving
            // `SvgXml` EXPLICIT numeric dp dimensions (20 tall × 20*ratio wide)
            // makes it lay out — and report to Yoga — at exactly the 20px badge
            // box, collapsing the inter-row pitch to ~20px + rowGap. The badge
            // still fills the box (badgeW = 20*ratio = the box width), so it is
            // fully visible (detox `toBeVisible` ≥75% area) and uniform-height.
            <SvgXml
              xml={badgeXml}
              width={badgeW}
              height={DEFAULT_BADGE_HEIGHT}
              onError={() => setSvgFailed(true)}
            />
          ) : null}
        </View>,
        // Problem 2 (wrapping): flex:0 0 auto wrapper with an EXPLICIT
        // flexBasis (= badgeW) so Yoga keeps each badge's natural width on
        // native and the row's flexWrap:wrap breaks onto new lines.
        true,
        badgeW,
      );
    }
    // Non-badge SVG (explicit width/height, or a content SVG): keep the original
    // SvgUri box driven by the supplied/derived dimensions.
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
    // SvgUri/SvgXml failed (native only; web is handled above).
    // WebView fallback (native only): render the SVG URL inside a sized box. For
    // a dimensionless badge the box is the uniform 20px-tall badge box so the
    // fallback path stays consistent with the primary path above.
    const fw = isDimensionlessSvgBadge
      ? DEFAULT_BADGE_HEIGHT * (badgeAspect ?? FALLBACK_BADGE_ASPECT)
      : w;
    const fh = isDimensionlessSvgBadge ? DEFAULT_BADGE_HEIGHT : h;
    const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>html,body{margin:0;padding:0;background:transparent;}img{width:100%;height:100%;}</style></head><body><img src="${uri}"/></body></html>`;
    return wrap(
      <View
        testID={href && onPressLink ? undefined : testID}
        style={{ width: fw, height: fh, maxWidth: "100%" }}
      >
        <WebView
          originWhitelist={["*"]}
          source={{ html, baseUrl: "" }}
          style={{ width: fw, height: fh, backgroundColor: "transparent" }}
          javaScriptEnabled
          scrollEnabled={false}
        />
      </View>,
      isDimensionlessSvgBadge,
      isDimensionlessSvgBadge ? fw : undefined,
    );
  }

  // --- Raster path (Fix 4): explicit state machine + visible error box. ---
  // Full-width raster fix. Three cases (never 0×0):
  //  1. Explicit width&height in the markdown/HTML → honour them verbatim
  //     ({ width, height }) — unchanged behaviour, do NOT force 100%.
  //  2. Only one of width/height → keep the single dimension + DEFAULT_ASPECT
  //     fallback (legacy behaviour; rare for our inputs).
  //  3. NO explicit dimensions (the linked banner) → render at width:'100%' of
  //     the content column and drive height via the RN `aspectRatio` style using
  //     the image's MEASURED intrinsic ratio (Image.getSize). Until measurement
  //     resolves we use DEFAULT_ASPECT as a placeholder ratio so there's never a
  //     0-height box; the FINAL state is full-width + true ratio. `aspectRatio`
  //     is honoured by Yoga on native and by RN-web, so layout intent is
  //     platform-independent.
  const isFullWidthRaster = !width && !height;
  const sizeStyle: Record<string, unknown> =
    width && height
      ? { width, height }
      : isFullWidthRaster
        ? {
            width: "100%",
            aspectRatio: intrinsicAspect ?? DEFAULT_ASPECT,
            // `rasterWrap` pins `alignSelf:flex-start` (so badges shrink-wrap).
            // For a full-width banner we must opt back into stretching to the
            // content column, otherwise `width:'100%'` resolves against a
            // shrink-wrapped parent and collapses. `maxWidth:'100%'` still caps.
            alignSelf: "stretch",
          }
        : {
            width: width ?? DEFAULT_WIDTH,
            aspectRatio: DEFAULT_ASPECT,
          };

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
      false,
      undefined,
      isFullWidthRaster,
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
    false,
    undefined,
    // Full-width-banner web fix: stretch the `href` Pressable to the content
    // column for the dimensionless raster banner so its `width:'100%'` image
    // has a definite parent. Explicit-dimension images never enter this branch.
    isFullWidthRaster,
  );
}

const styles = StyleSheet.create({
  rasterWrap: {
    marginVertical: 2,
    alignSelf: "flex-start",
    maxWidth: "100%",
    overflow: "hidden",
  },
  // Badge-row wrapper (Problem 2), used on BOTH web and native. The parent row
  // is `flexDirection:row; flexWrap:wrap`, so each link/image wrapper is a FLEX
  // ITEM. The default for a View/Pressable is `flex:1 1 0%` (on RN-web the
  // atomic class r-flex-13awgt0), which makes every badge collapse to an equal
  // share and the row NEVER overflows/wraps. Defining the override via
  // StyleSheet.create (not a raw inline object) makes RN-web emit a proper
  // atomic override class. We use explicit longhands so the wrapper sizes to its
  // content (flex:0 0 auto) and the row wraps onto new lines when the viewport
  // is exceeded — on native the fixed-height SvgXml badge keeps its width too.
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
  // Full-width-banner web link wrapper. Applied (web only) to the `role="link"`
  // Pressable around a dimensionless raster banner so the image's `width:'100%'`
  // resolves against the full content column instead of the shrink-wrapped link
  // box. Badges/inline links never get this (they pass `inlineBadge`), so they
  // stay shrink-wrapped side-by-side.
  fullWidthLinkWrap: {
    width: "100%",
    alignSelf: "stretch",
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
