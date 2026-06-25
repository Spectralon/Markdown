/**
 * LinkingDataSource — `expo-linking` getInitialURL fallback + warm `url` events.
 *
 * Used by `MarkdownRepositoryImpl.getInitialIntentUrl` as the SECOND source on
 * cold start, exactly mirroring `App.tsx` (lines 56-60): only consulted when the
 * native `IntentModule.getInitialURL()` returned nothing.
 *
 * `subscribeToUrl` wraps `Linking.addEventListener('url', …)` — the SAME
 * `expo-linking` channel that already delivers the cold-start URL. On Android
 * with `launchMode="singleTask"`, expo-linking forwards the Activity's
 * `onNewIntent` VIEW url to this JS event, which is the warm/hot-start channel
 * the app was missing (no native `IntentModule` is registered, so the
 * `onNewMarkdownIntent` emitter never fires).
 *
 * `Linking.getInitialURL()` / `Linking.addEventListener('url', …)` match the v56
 * API (https://docs.expo.dev/versions/v56.0.0/sdk/linking/). Confined to the
 * data layer.
 */
import * as Linking from "expo-linking";

export class LinkingDataSource {
  /** `Linking.getInitialURL()` — the deep-link URL the app was launched with, or null. */
  async getInitialURL(): Promise<string | null> {
    const url = await Linking.getInitialURL();
    console.log("[DeepLink] Expo Linking getInitialURL:", url);
    return url ?? null;
  }

  /**
   * Subscribe to `expo-linking` `url` events (hot start). Returns an unsubscribe
   * function. On Android (singleTask) this fires on every foreground VIEW intent
   * delivered via `onNewIntent`, which is what makes opening a different file
   * while the app is already running actually reload.
   */
  subscribeToUrl(listener: (url: string) => void): () => void {
    const subscription = Linking.addEventListener("url", ({ url }) => {
      console.log("[DeepLink] Expo Linking url event:", url);
      if (url) listener(url);
    });
    return () => {
      subscription.remove();
    };
  }
}
