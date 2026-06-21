/**
 * LinkingDataSource — `expo-linking` getInitialURL fallback.
 *
 * Used by `MarkdownRepositoryImpl.getInitialIntentUrl` as the SECOND source on
 * cold start, exactly mirroring `App.tsx` (lines 56-60): only consulted when the
 * native `IntentModule.getInitialURL()` returned nothing.
 *
 * `Linking.getInitialURL()` matches the v56 API
 * (https://docs.expo.dev/versions/v56.0.0/sdk/linking/). Confined to data layer.
 */
import * as Linking from "expo-linking";

export class LinkingDataSource {
  /** `Linking.getInitialURL()` — the deep-link URL the app was launched with, or null. */
  async getInitialURL(): Promise<string | null> {
    const url = await Linking.getInitialURL();
    console.log("[DeepLink] Expo Linking getInitialURL:", url);
    return url ?? null;
  }
}
