/**
 * HtmlSvg — render an inline `<svg>` subtree (C9, ARCHITECTURE.md §11.4/§11.6).
 *
 * Primary path: `react-native-svg`'s `SvgXml` renders the serialized SVG string
 * as true native vector views (crisp, theme-able, cheap). Fallback path: when
 * the markup contains constructs `SvgXml` can't reliably parse
 * (`<foreignObject>`, `<style>`, `<script>`, `<image>` — decided by the pure
 * `classifySvg` helper, §11.5), we render it inside a per-block WebView, exactly
 * like the mermaid renderer (§10), re-keyed on theme.
 *
 * The WebView path drops to "render nothing + dev warning" on parse error to
 * mirror the §10 fallback discipline (never crash, never blank-flash).
 *
 * testID `markdown-svg-<index>` on the wrapper (additive, §11.11).
 */
import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { WebView } from "react-native-webview";

import { classifySvg, serializeSvg, type ElementNode } from "@/domain";
import { useTheme } from "@/presentation/hooks/useTheme";

interface HtmlSvgProps {
  /** The sanitized `<svg>` element node. */
  node: ElementNode;
  /** Per-document SVG index for a stable testID. */
  index: number;
}

/** Minimal shape of the WebView onMessage event we consume. */
interface MessageEvent {
  nativeEvent: { data: string };
}

const FALLBACK_HEIGHT = 1;

export default function HtmlSvg({ node, index }: HtmlSvgProps) {
  const { isDark, colors } = useTheme();

  const xml = useMemo(() => serializeSvg(node), [node]);
  const strategy = useMemo(() => classifySvg(xml), [xml]);

  // Intrinsic dimensions (from width/height attrs) drive layout. SvgXml uses the
  // viewBox for aspect; falling back to the attrs keeps the box from collapsing.
  const width = numericAttr(node.attrs.width);
  const height = numericAttr(node.attrs.height);

  const [svgFailed, setSvgFailed] = useState(false);
  const [webHeight, setWebHeight] = useState<number>(height ?? FALLBACK_HEIGHT);

  const backgroundColor = colors.background;

  if (strategy === "native" && !svgFailed) {
    return (
      <View testID={`markdown-svg-${index}`} style={styles.wrapper}>
        <SvgXml
          xml={xml}
          width={width}
          height={height}
          // Any SvgXml parse blow-up → flip to WebView fallback instead of
          // crashing the whole document.
          onError={() => setSvgFailed(true)}
        />
      </View>
    );
  }

  // WebView fallback (mirrors MermaidDiagram). Center the SVG and report its
  // measured height so the box doesn't collapse under Fabric.
  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>html,body{margin:0;padding:0;background:transparent;}#c{display:flex;align-items:center;justify-content:center;}svg{max-width:100%;height:auto;}</style></head><body><div id="c">${xml}</div><script>(function(){function post(){try{var r=document.getElementById('c').getBoundingClientRect();window.ReactNativeWebView.postMessage(JSON.stringify({type:'height',value:Math.ceil(r.height)||1}));}catch(e){}}window.addEventListener('load',post);post();})();</script></body></html>`;

  const onMessage = (event: MessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        value?: number;
      };
      if (msg.type === "height" && typeof msg.value === "number") {
        setWebHeight(Math.max(msg.value, 1));
      }
    } catch {
      // Ignore non-JSON messages.
    }
  };

  return (
    <View testID={`markdown-svg-${index}`} style={styles.wrapper}>
      <WebView
        key={`html-svg-${index}-${isDark ? "dark" : "light"}`}
        originWhitelist={["*"]}
        source={{ html, baseUrl: "" }}
        style={[styles.webview, { height: webHeight, backgroundColor }]}
        javaScriptEnabled
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        androidLayerType="hardware"
        setBuiltInZoomControls={false}
        onMessage={onMessage}
      />
    </View>
  );
}

function numericAttr(raw: string | undefined): number | undefined {
  if (typeof raw !== "string") return undefined;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(raw);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

const styles = StyleSheet.create({
  wrapper: {
    marginVertical: 2,
  },
  webview: {
    width: "100%",
    backgroundColor: "transparent",
  },
});
