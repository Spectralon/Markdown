/**
 * MermaidDiagram (WEB) — renders a mermaid fenced block directly in the DOM.
 *
 * `react-native-webview` does not work on web (it would be an iframe inside the
 * page, and the inlined UMD `WebView` source bundle is huge/native-oriented), so
 * on web we use the `mermaid` JS library directly: `mermaid.render()` produces
 * an SVG string which we inject into a `react-native-web` `<View>` (a `<div>`).
 *
 * Selected automatically by Metro/Expo on web (`MermaidDiagram.web.tsx`); the
 * native implementation (`MermaidDiagram.tsx`, WebView-based) is UNCHANGED.
 *
 * If `mermaid` cannot be loaded or the diagram fails to render, we fall back to
 * showing the raw mermaid source as a monospace code block (same visual contract
 * as the native error fallback).
 *
 * testIDs match the native component for parity:
 *  - `mermaid-diagram-<index>` on the success wrapper
 *  - `mermaid-error-<index>`   on the error/fallback wrapper
 */
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { getMermaidTheme } from "@/domain";
import { useTheme } from "@/presentation/hooks/useTheme";
import { renderLoadRegistry } from "./renderLoadRegistry";

interface MermaidDiagramProps {
  code: string;
  index: number;
}

/** Minimal shape of the `mermaid` ESM/UMD default export we rely on. */
interface MermaidApi {
  initialize: (config: Record<string, unknown>) => void;
  render: (
    id: string,
    text: string,
  ) => Promise<{ svg: string; bindFunctions?: (el: Element) => void }>;
}

let renderSeq = 0;

export default function MermaidDiagram({ code, index }: MermaidDiagramProps) {
  const { isDark, colors } = useTheme();
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<View | null>(null);

  // RENDER LOADING INDICATOR (virtualization feature; parity with the native
  // WebView implementation): pending from mount until mermaid.render()
  // settles (success OR error) or the component unmounts. Idempotent settle —
  // StrictMode-safe. Theme-driven re-renders don't re-register (the unit
  // covers the initial mount burst, same as native).
  const settleRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    const settle = renderLoadRegistry.register();
    settleRef.current = settle;
    return () => {
      settleRef.current = null;
      settle();
    };
  }, []);
  useEffect(() => {
    if (svg !== null || error !== null) {
      settleRef.current?.();
      settleRef.current = null;
    }
  }, [svg, error]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        // Lazy dynamic import so the mermaid bundle is only fetched when a
        // diagram is actually rendered.
        const mod = (await import("mermaid")) as unknown as {
          default: MermaidApi;
        };
        const mermaid = mod.default;

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: getMermaidTheme(isDark),
        });

        // Unique id per render to avoid mermaid's internal id collisions.
        const id = `mmd-web-${index}-${renderSeq++}`;
        const { svg: out } = await mermaid.render(id, code);
        if (!cancelled) {
          setSvg(out);
          setError(null);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          const message =
            e instanceof Error ? e.message : "Failed to render diagram";
          setError(message);
          setSvg(null);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [code, index, isDark]);

  // Inject the rendered SVG into the underlying DOM node. We do this imperatively
  // (rather than dangerouslySetInnerHTML on a div) so the component stays a
  // react-native-web `<View>` for layout/style consistency.
  useEffect(() => {
    const node = containerRef.current as unknown as HTMLElement | null;
    if (node && svg !== null) {
      node.innerHTML = svg;
      const el = node.querySelector("svg");
      if (el) {
        el.style.maxWidth = "100%";
        el.style.height = "auto";
      }
    }
  }, [svg]);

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
      ref={containerRef}
      testID={`mermaid-diagram-${index}`}
      style={[styles.wrapper, styles.diagram, { backgroundColor: colors.background }]}
    />
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginVertical: 4,
    borderRadius: 6,
    overflow: "hidden",
  },
  diagram: {
    padding: 8,
    alignItems: "center",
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
