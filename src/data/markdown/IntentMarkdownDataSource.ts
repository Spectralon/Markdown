/**
 * IntentMarkdownDataSource — thin wrapper over the native `IntentModule`.
 *
 * Confines the native-module access that previously lived inline in
 * `store/markdownStore.ts` and `App.tsx` (DIP / V2). Reproduces the SAME native
 * module name (`IntentModule`), method names (`getInitialURL`, `getContent`,
 * `readFileContent`) and event name (`onNewMarkdownIntent`) so the existing app
 * — and the Detox gray-box suites — behave identically.
 *
 * Native APIs (`NativeModules`, `NativeEventEmitter`) are React Native core; no
 * Expo-version-specific surface is touched here. Allowed in the data layer only.
 */
import { NativeEventEmitter, NativeModules } from "react-native";
import type { NativeModule } from "react-native";

/**
 * Shape of the `onNewMarkdownIntent` event payload pushed by the native side on
 * every `onNewIntent` (hot start). Mirrors the payload handled in `App.tsx`.
 */
export interface NewIntentPayload {
  uri?: string | null;
  name?: string | null;
  content?: string | null;
}

/** Native module surface we depend on (all methods optional/defensive). */
interface IntentModuleShape {
  getInitialURL?: () => Promise<string | null>;
  getContent?: () => Promise<string | null>;
  readFileContent?: (uri: string) => Promise<string>;
}

const NEW_INTENT_EVENT = "onNewMarkdownIntent";

export class IntentMarkdownDataSource {
  private readonly module: IntentModuleShape | undefined;

  constructor() {
    // Same destructure as legacy code: `const { IntentModule } = NativeModules`.
    this.module = NativeModules.IntentModule as IntentModuleShape | undefined;
  }

  /** True when the native module is registered (matches the `if (IntentModule)` guards). */
  isAvailable(): boolean {
    return this.module != null;
  }

  /**
   * Native `IntentModule.getInitialURL()`. Returns the pending cold-start intent
   * URL, or null. Returns null when the module is absent (caller falls back to
   * expo-linking, exactly as `App.tsx` does).
   */
  async getInitialURL(): Promise<string | null> {
    const mod = this.module;
    // Legacy `App.tsx` calls `IntentModule.getInitialURL()` whenever the module
    // exists (no typeof guard); preserve that, but stay defensive on the type.
    if (!mod || typeof mod.getInitialURL !== "function") return null;
    const url = await mod.getInitialURL();
    console.log("[DeepLink] Native getInitialURL:", url);
    return url ?? null;
  }

  /**
   * Native `IntentModule.getContent()` — pre-read content fast path. Returns
   * null when unavailable or when there is no pre-read content. Mirrors the
   * `typeof IntentModule.getContent === 'function'` guard in the legacy store.
   */
  async getContent(): Promise<string | null> {
    if (this.module && typeof this.module.getContent === "function") {
      const content = await this.module.getContent();
      if (content) {
        console.log(
          "[Store] Loaded pre-read content:",
          content.length,
          "chars",
        );
        return content;
      }
    }
    return null;
  }

  /** True when native `readFileContent` is callable (legacy guard). */
  canReadFileContent(): boolean {
    return (
      this.module != null && typeof this.module.readFileContent === "function"
    );
  }

  /**
   * Native `IntentModule.readFileContent(uri)`. Only call when
   * `canReadFileContent()` is true (matches the legacy guard ordering).
   */
  async readFileContent(uri: string): Promise<string> {
    if (!this.module || typeof this.module.readFileContent !== "function") {
      throw new Error("IntentModule.readFileContent is not available");
    }
    return this.module.readFileContent(uri);
  }

  /**
   * Subscribe to the `onNewMarkdownIntent` native event (hot start). Returns an
   * unsubscribe function. No-op (returns a noop unsubscribe) when the module is
   * absent, matching the `if (!IntentModule) return;` early-out in `App.tsx`.
   */
  subscribeToNewIntents(
    listener: (payload: NewIntentPayload) => void,
  ): () => void {
    if (!this.module) {
      return () => {};
    }
    // `NativeEventEmitter` is constructed with the native module, identical to
    // `new NativeEventEmitter(IntentModule)` in the legacy effect.
    const emitter = new NativeEventEmitter(
      this.module as unknown as NativeModule,
    );
    const subscription = emitter.addListener(NEW_INTENT_EVENT, listener);
    return () => {
      subscription.remove();
    };
  }
}
