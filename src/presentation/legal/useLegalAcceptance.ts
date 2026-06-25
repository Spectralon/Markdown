/**
 * useLegalAcceptance — drives the first-launch privacy-policy popup.
 *
 * Returns `visible` (whether to render the dialog right now) and `accept` (call
 * once the user acknowledges). The dialog is shown on the FIRST launch only:
 * acceptance is persisted to AsyncStorage so it never reappears.
 *
 * Gating order (cheap → expensive):
 *   1. `isLegalPromptEnabled()` — if this isn't the legal build, the hook is an
 *      inert no-op (never visible, no storage read). Standard/debug/web builds
 *      pay essentially nothing.
 *   2. Async read of the persisted flag. While reading, `visible` stays false to
 *      avoid a flash; it flips true only if the flag is absent (true first run).
 *
 * AsyncStorage is used directly here (a tiny, self-contained UI concern). This
 * mirrors the project's existing AsyncStorage usage in the theme repository and
 * intentionally does NOT go through the domain DI container, since it is purely
 * presentational first-run bookkeeping with no business rule.
 */
import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { isLegalPromptEnabled } from "./legalConfig";

/** Storage key for the persisted "user accepted the privacy policy" flag. */
export const LEGAL_ACCEPTED_KEY = "@legal/privacyPolicyAccepted/v1";

export interface UseLegalAcceptanceResult {
  /** True when the popup should be rendered (legal build + first launch). */
  visible: boolean;
  /** Persist acceptance and hide the popup. Safe to call once. */
  accept: () => void;
}

export function useLegalAcceptance(): UseLegalAcceptanceResult {
  const enabled = isLegalPromptEnabled();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;

    void (async () => {
      try {
        const accepted = await AsyncStorage.getItem(LEGAL_ACCEPTED_KEY);
        if (!cancelled && accepted == null) {
          setVisible(true);
        }
      } catch {
        // Storage read failed (rare). Fail OPEN: show the prompt so the legal
        // notice is not silently skipped on a legal build.
        if (!cancelled) {
          setVisible(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const accept = useCallback(() => {
    setVisible(false);
    // Fire-and-forget persistence; UI already dismissed.
    void AsyncStorage.setItem(LEGAL_ACCEPTED_KEY, "1").catch(() => {
      /* best-effort; worst case the prompt shows again next launch */
    });
  }, []);

  return { visible, accept };
}
