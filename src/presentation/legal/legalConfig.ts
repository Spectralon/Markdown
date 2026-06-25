/**
 * legalConfig — single source of truth for whether the first-launch
 * privacy-policy popup should be shown, and which URL it links to.
 *
 * Two independent inputs, each picked for the job it does best:
 *
 *   1. WHETHER to show the popup  → `process.env.EXPO_PUBLIC_SHOW_LEGAL`.
 *      `EXPO_PUBLIC_*` vars are inlined into the JS bundle by Metro at build
 *      time. The `legal` product flavor is built with this set to "1" (via the
 *      `build:legal` npm script), so ONLY the legal APK enables the popup. Every
 *      other build (standard release, debug, web, Detox) leaves it unset → OFF.
 *
 *   2. WHICH URL to link to       → `app.json` > `expo.extra.privacyPolicyUrl`,
 *      read through `expo-constants`. This is the idiomatic Expo "config" slot,
 *      so the link is changed in one declarative place with no code edits.
 *
 * Keeping these separate means the URL is always configured (even in non-legal
 * builds, harmlessly) while the popup itself is strictly gated to the legal
 * variant.
 */
import Constants from "expo-constants";

/** True only in builds bundled with EXPO_PUBLIC_SHOW_LEGAL=1 (the legal flavor). */
export function isLegalPromptEnabled(): boolean {
  return process.env.EXPO_PUBLIC_SHOW_LEGAL === "1";
}

/**
 * The privacy-policy URL from `app.json` > `expo.extra.privacyPolicyUrl`.
 * Returns `null` when unset/blank so callers can defensively skip the link.
 */
export function getPrivacyPolicyUrl(): string | null {
  const extra = Constants.expoConfig?.extra as
    | { privacyPolicyUrl?: unknown }
    | undefined;
  const url = extra?.privacyPolicyUrl;
  return typeof url === "string" && url.trim().length > 0 ? url.trim() : null;
}
