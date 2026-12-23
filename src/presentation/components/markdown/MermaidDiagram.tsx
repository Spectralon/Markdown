/**
 * MermaidDiagram — renders a single ```mermaid fenced block as an SVG inside a
 * self-contained `react-native-webview` `WebView` (ARCHITECTURE.md §10.6/§10.7).
 *
 * Per-block sandbox (one WebView per diagram), transparent body merged onto the
 * themed surface, auto-height driven from a measured `postMessage`, and a
 * graceful error fallback that surfaces the raw source on invalid syntax.
 *
 * The heavy inlined mermaid UMD source (`mermaidSource.generated.ts`, ~3.3 MB)
 * is lazy-`require`d inside a `useMemo` so docs/bundles without diagrams don't
 * pull it in eagerly here, and it's trivially Jest-mockable.
 *
 * Fabric/Bridgeless note (RN 0.85): a WebView has NO intrinsic height — it must
 * be given an explicit `height` style or it collapses to 0. We therefore drive
 * `height` from the measured value and never use `flex`.
 *
 * testIDs (additive, non-breaking):
 *  - `mermaid-diagram-<index>` on the wrapper View
 *  - `mermaid-error-<index>`   on the error-fallback View
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";

import { buildMermaidHtml } from "@/domain";
import { useTheme } from "@/presentation/hooks/useTheme";
import { renderLoadRegistry } from "./renderLoadRegistry";

interface MermaidDiagramProps {
  code: string;
  index: number;
}

/** Minimal shape of the WebView onMessage event we consume. */
interface MessageEvent {
  nativeEvent: { data: string };
}

const PLACEHOLDER_HEIGHT = 1;

export default function MermaidDiagram({ code, index }: MermaidDiagramProps) {
  const { isDark, colors } = useTheme();

  const [height, setHeight] = useState<number>(PLACEHOLDER_HEIGHT);
  const [error, setError] = useState<string | null>(null);

  const backgroundColor = colors.background;

  // RENDER LOADING INDICATOR (virtualization feature): this WebView counts as
  // a pending render unit from mount until it finishes loading — settled on
  // WebView `onLoadEnd`/`onError`, on a mermaid parse error reported via
  // postMessage, or on unmount (FlatList windowing eviction). The settle is
  // idempotent (StrictMode-safe); every path funnels through `settleRef`.
  const settleRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    const settle = renderLoadRegistry.register();
    settleRef.current = settle;
    return () => {
      settleRef.current = null;
      settle();
    };
  }, []);
  const settleLoad = useCallback(() => {
    settleRef.current?.();
    settleRef.current = null;
  }, []);
  // A parse error swaps in the fallback View (the WebView may never finish a
  // useful load) — settle immediately.
  useEffect(() => {
    if (error !== null) settleLoad();
  }, [error, settleLoad]);

  // Build the self-contained HTML. Lazy-require the multi-MB inlined source so
  // it isn't pulled in until a mermaid fence is actually rendered. Recompute on
  // theme change (html embeds the mermaid theme + surface colours).
  const html = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { MERMAID_JS } = require("./mermaidSource.generated") as {
      MERMAID_JS: string;
    };
    return buildMermaidHtml({
      code,
      isDark,
      backgroundColor,
      textColor: colors.primaryText,
      mermaidJs: MERMAID_JS,
    });
  }, [code, isDark, backgroundColor, colors.primaryText]);

  const onMessage = (event: MessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        value?: number;
        message?: string;
      };
      if (msg.type === "height" && typeof msg.value === "number") {
        // Guard against a bogus 0 collapsing the view under Fabric.
        setHeight(Math.max(msg.value, 1));
        setError(null);
      } else if (msg.type === "error") {
        setError(msg.message ?? "Failed to render diagram");
      }
    } catch {
      // Ignore non-JSON messages.
    }
  };

  // Error fallback: surface the raw mermaid source (monospace) + error line.
  if (error !== null) {
    return (
      <View
        testID={`mermaid-error-${index}`}
        style={[
          styles.wrapper,
          styles.errorWrapper,
          { backgroundColor: colors.codeBackground, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.errorMessage, { color: colors.accentRed }]}>
          {`Mermaid render error: ${error}`}
        </Text>
        <Text style={[styles.code, { color: colors.primaryText }]}>{code}</Text>
      </View>
    );
  }

  return (
    <View
      testID={`mermaid-diagram-${index}`}
      style={[styles.wrapper, { backgroundColor }]}
    >
      <WebView
        // Re-key on theme so a fresh, correctly-themed render is forced.
        key={`mermaid-${index}-${isDark ? "dark" : "light"}`}
        originWhitelist={["*"]}
        source={{ html, baseUrl: "" }}
        style={[styles.webview, { height, backgroundColor }]}
        javaScriptEnabled
        // Vertical scroll handled by the parent RN ScrollView; allow horizontal
        // panning of wide diagrams inside the WebView.
        scrollEnabled
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        androidLayerType="hardware"
        setBuiltInZoomControls={false}
        onMessage={onMessage}
        onLoadEnd={settleLoad}
        onError={settleLoad}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginVertical: 4,
    borderRadius: 6,
    overflow: "hidden",
  },
  webview: {
    width: "100%",
    backgroundColor: "transparent",
  },
  errorWrapper: {
    borderWidth: 1,
    padding: 8,
  },
  errorMessage: {
    fontFamily: "monospace",
    fontSize: 12,
    marginBottom: 6,
  },
  code: {
    fontFamily: "monospace",
    fontSize: 13,
  },
});
