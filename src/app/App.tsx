/**
 * App — thin composition root (V5). Replaces the legacy `App.tsx` god component
 * ([`App.tsx`](App.tsx:26) `AppContent` + [`App.tsx`](App.tsx:258) `App`).
 *
 * Responsibilities are now ONLY composition + routing; NO business logic, I/O,
 * or theme math inline:
 *   - `SafeAreaProvider` at the root (the legacy `ThemeProvider` is GONE — theme
 *     is served by the `useTheme` hook over the Zustand store, per ARCHITECTURE
 *     §2; there is no Context provider in the tree).
 *   - Non-blocking theme hydration on mount (`useThemeStore.hydrate`), mirroring
 *     the legacy `ThemeContext` `useEffect` hydration so the cold-start deep-link
 *     probe still runs and the theme-persistence Detox test passes.
 *   - Owns the shared `lastProcessedUrlRef` dedupe ref (legacy
 *     [`App.tsx`](App.tsx:40)) and threads it into both lifecycle hooks:
 *       · `useFileIntents`        — cold-start probe + hot-start emitter (V5/V7)
 *       · `useBackToPickerHandler` — Android hardware Back (V5)
 *   - Routes to a screen by the markdown UI state in the EXACT legacy order
 *     ([`App.tsx`](App.tsx:176)): content → initializing||isLoading → error →
 *     picker. This ordering is load-bearing for the loading-flash and
 *     back-button suites.
 *
 * Every Detox testID is now carried by the screens/components this renders
 * (`app-root`, `app-select-file-btn`, `app-error`, `app-pick-file-btn`,
 * `app-loading`, `theme-toggle`, `markdown-viewer`, `markdown-link-<slug>`).
 */
import React, { useEffect, useRef } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
// GestureHandlerRootView is REQUIRED above every RNGH GestureDetector on
// native (v3 throws in DEV without it) — the pinch-zoom feature's
// ZoomableView uses a GestureDetector around the document ScrollView.
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useMarkdownStore } from "@/presentation/state/markdownStore";
import { useThemeStore } from "@/presentation/state/themeStore";
import { useFileIntents } from "@/presentation/hooks/useFileIntents";
import { useBackToPickerHandler } from "@/presentation/hooks/useBackToPickerHandler";
import ViewerScreen from "@/presentation/screens/ViewerScreen";
import ErrorScreen from "@/presentation/screens/ErrorScreen";
import PickerScreen from "@/presentation/screens/PickerScreen";
import LoadingScreen from "@/presentation/components/LoadingScreen";
import PrivacyPolicyDialog from "@/presentation/legal/PrivacyPolicyDialog";
import { useLegalAcceptance } from "@/presentation/legal/useLegalAcceptance";

function AppRouter() {
  const content = useMarkdownStore((s) => s.content);
  const initializing = useMarkdownStore((s) => s.initializing);
  const isLoading = useMarkdownStore((s) => s.isLoading);
  const error = useMarkdownStore((s) => s.error);

  const hydrate = useThemeStore((s) => s.hydrate);

  // Shared dedupe ref: hot-start sets it, Back resets it to null (so the same
  // file can be reopened via deep link after returning to the picker). Owned
  // here and threaded into both lifecycle hooks — same single ref the legacy
  // AppContent used across cold/hot start and the back handler.
  const lastProcessedUrlRef = useRef<string | null>(null);

  // Non-blocking theme hydration on mount (matches legacy ThemeContext).
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // File-intent (cold + hot start) and hardware-Back lifecycle wiring.
  useFileIntents({ lastProcessedUrlRef });
  useBackToPickerHandler({ lastProcessedUrlRef });

  // Screen routing — order is identical to legacy App.tsx and load-bearing.
  if (content) {
    return <ViewerScreen content={content} />;
  }

  if (initializing || isLoading) {
    return <LoadingScreen />;
  }

  if (error) {
    return <ErrorScreen message={error} />;
  }

  return <PickerScreen />;
}

export default function App() {
  const { visible, accept } = useLegalAcceptance();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppRouter />
        <PrivacyPolicyDialog visible={visible} onAccept={accept} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
