# Initial Setup Summary — React Native Expo Android Development & Testing Environment

## Project Overview

| Property        | Value                                    |
| --------------- | ---------------------------------------- |
| Framework       | Expo SDK v56.0.9 / React Native 0.85.3   |
| Language        | TypeScript ~6.0.3                        |
| Package Manager | npm                                      |
| Android Target  | API 36 (Android 15) — Google Play x86_64 |

---

## Core Dependencies

### Runtime Dependencies (`package.json` → `dependencies`)

| Package           | Version | Purpose                        |
| ----------------- | ------- | ------------------------------ |
| `expo`            | ~56.0.9 | Expo SDK runtime               |
| `expo-status-bar` | ~56.0.4 | Status bar control             |
| `expo-system-ui`  | ^56.0.5 | System UI (userInterfaceStyle) |
| `react`           | 19.2.3  | React core                     |
| `react-native`    | 0.85.3  | React Native core              |

### Dev Dependencies (`package.json` → `devDependencies`)

| Package        | Version  | Purpose                                       |
| -------------- | -------- | --------------------------------------------- |
| `detox`        | ^20.51.3 | E2E testing framework for mobile apps         |
| `jest`         | ^30.4.2  | Test runner                                   |
| `jest-circus`  | ^30.4.2  | Jest test runner (used by Detox)              |
| `@swc/jest`    | ^0.2.39  | SWC transformer for Jest (TypeScript support) |
| `@swc/core`    | ^1.15.41 | SWC compiler core                             |
| `expo-mcp`     | ~0.2.1   | Expo MCP server integration                   |
| `@types/react` | ~19.2.2  | React TypeScript types                        |

---

## Available MCP Tools

The project has the following MCP tools available on the system:

| Tool Name                        | Description                                          | Source                 |
| -------------------------------- | ---------------------------------------------------- | ---------------------- |
| `architecture_advice`            | Architecture guidance for Expo/React Native projects | React Native Guide MCP |
| `refactor_component`             | Refactor React components                            | React Native Guide MCP |
| `remediate_code`                 | Fix code issues                                      | React Native Guide MCP |
| `debug_issue`                    | Debug problems in the codebase                       | React Native Guide MCP |
| `generate_component_test`        | Generate component unit tests                        | React Native Guide MCP |
| `analyze_testing_strategy`       | Analyze and recommend testing strategies             | React Native Guide MCP |
| `analyze_test_coverage`          | Analyze test coverage and identify gaps              | React Native Guide MCP |
| `analyze_codebase_performance`   | Codebase performance analysis                        | React Native Guide MCP |
| `analyze_codebase_comprehensive` | Comprehensive codebase analysis                      | React Native Guide MCP |

Additional MCPs available on the system:

- **React Native Guide** (`@mrnitro360/react-native-mcp-guide`) — Component analysis, performance optimization, test generation, debugging guidance
- **Context7** — Documentation lookup for any library/framework (resolve-library-id + query-docs)
- **Playwright** — Web browsing / internet search capability

> Note: `expo-mcp` npm package (~0.2.1) is also installed as a devDependency but the primary MCP tools come from the system-level React Native Guide MCP.

---

## Android Development Environment

### SDK & Tools Location

| Component            | Path                                             | Status                            |
| -------------------- | ------------------------------------------------ | --------------------------------- |
| SDK Root             | `C:\Users\USER\AppData\Local\Android\Sdk`        | ✅                                |
| Platform-tools (adb) | In PATH                                          | ✅ v1.0.41 (build 37.0.0)         |
| Emulator             | In PATH                                          | ✅ v36.6.11.0 (gfxstream backend) |
| Build-tools          | 35.0.0, 36.0.0, 36.1.0, 37.0.0                   | ✅                                |
| Platforms            | android-36                                       | ✅                                |
| cmdline-tools        | `...\cmdline-tools\latest\`                      | ✅                                |
| Gradle               | ❌ Not in PATH (use `.\gradlew.bat` per project) | —                                 |

✅ **All Android SDK tools (ADB, Emulator) are in system PATH and working globally.**

### Java Installations

| Version             | Path                                 | Used For                                       |
| ------------------- | ------------------------------------ | ---------------------------------------------- |
| JDK 8 (`1.8.0_333`) | `C:\Program Files\Java\jdk1.8.0_333` | sdkmanager.bat (requires `tools.jar`)          |
| JDK 17              | `C:\Program Files\Java\jdk-17`       | Gradle toolchain (`android/gradle.properties`) |
| JDK 21 (`21.0.5`)   | `C:\Program Files\Java\jdk-21`       | Default system Java (`java -version`)          |

Also installed: jdk1.6.0_43, jdk1.8.0_261, jdk1.8.0_271 + corresponding JREs.

### Java Configuration

- **Gradle** uses JDK 17 via `android/gradle.properties`:
  ```properties
  org.gradle.java.home=C:\Program Files\Java\jdk-17
  ```
- **sdkmanager** requires JDK 8 with `tools.jar` (not available in JDK 9+)

### Android Virtual Device (AVD)

| Property     | Value                                                         |
| ------------ | ------------------------------------------------------------- |
| Name         | `ExpoAVD`                                                     |
| System Image | `system-images;android-36;google_apis_playstore;x86_64`       |
| Config       | `C:\Users\USER\.android\avd\ExpoAVD.avd\config.ini`           |
| Hardware     | x86_64, 4-core CPU, **2560MB RAM**, SwiftShader GPU (enabled) |
| LCD          | 320x640, density 160                                          |

> Note: Emulator must be started manually before E2E tests. When running, it connects as `emulator-5554` via ADB.

### Gradle Configuration

**`android/gradle.properties`:**

```properties
org.gradle.java.home=C:\Program Files\Java\jdk-17
reactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64
newArchEnabled=true
hermesEnabled=true
edgeToEdgeEnabled=true
```

**`android/local.properties`:**

```properties
sdk.dir=C:\Users\USER\AppData\Local\Android\Sdk
ndk.dir=
```

---

## Detox E2E Testing Setup

### Configuration Files

| File                                                           | Purpose                                                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [`detox/detox.config.js`](detox/detox.config.js)               | Main Detox config — targets emulator (Emulator adbName pattern, type: emulator)       |
| [`detox/e2e/jest.config.js`](detox/e2e/jest.config.js)         | Jest configuration with SWC transformer for TypeScript support                        |
| [`detox/e2e/setup.js`](detox/e2e/setup.js)                     | Test lifecycle setup — beforeAll/afterAll/beforeEach/afterEach hooks + Detox matchers |
| [`detox/e2e/init.test.js`](detox/e2e/init.test.js)             | Example E2E test (placeholder)                                                        |
| [`detox/runners/jest/runner.js`](detox/runners/jest/runner.js) | Custom Jest runner for Detox integration                                              |

### Available Scripts (`package.json` → `scripts`)

| Script           | Command                            | Description                              |
| ---------------- | ---------------------------------- | ---------------------------------------- |
| `start`          | `expo start`                       | Start Expo dev server                    |
| `android`        | `expo run:android`                 | Build and run on Android device/emulator |
| `ios`            | `expo run:ios`                     | Build and run on iOS simulator/device    |
| `web`            | `expo start --web`                 | Start web version                        |
| `test:e2e:build` | `detox build -c android`           | Build debug APK via Detox                |
| `test:e2e:test`  | `detox test -c android --headless` | Run E2E tests headlessly on emulator     |
| `test:e2e`       | `detox test -c android`            | Interactive E2E test run                 |

### ✅ Detox Build Command — Already Windows-Compatible

The current [`detox/detox.config.js`](detox/detox.config.js) build command already uses Windows-compatible syntax:

```
cd android && .\gradlew.bat assembleDebug -x lint --info && cd ..
```

### Build Output

- **Debug APK:** `android/app/build/outputs/apk/debug/app-debug.apk` (~45 MB, 45,051,959 bytes)
- Built with architecture: `x86_64` (for emulator compatibility)

### ⚠️ E2E Test Requirements — App Must Have testID

The [`App.tsx`](App.tsx) must include `testID` and/or `accessibilityLabel` props on components that are targeted by E2E tests. Without these, Detox cannot locate elements.

---

## Workflow for Independent Development & Testing

### 1. Run App on Emulator

```powershell
# Start Expo dev server (auto-detects connected emulator)
npm run android

# Or build and install directly (Windows commands)
npx expo prebuild --platform android --clean   # Generate native project
cd android && .\gradlew.bat assembleDebug      # Build APK (use gradlew.bat on Windows)
adb -s <device> install app-debug.apk  # Install on emulator
```

### 2. Run E2E Tests with Detox

```powershell
# Start emulator first (if not running) — now in PATH
emulator -avd ExpoAVD -no-window -no-audio -gpu swiftshader_indirect

# Verify device connection
adb devices   # Should show: emulator-5554  device

# Build debug APK (if not already built)
npm run test:e2e:build

# Run headless E2E tests
npm run test:e2e:test
```

### 3. Write New E2E Tests

Create new test files in `detox/e2e/` following the pattern of [`init.test.js`](detox/e2e/init.test.js):

```javascript
const detox = require("detox");
const adapter = require("detox/runners/jest/adapter");

beforeAll(async () => {
  await adapter.launchApp();
});
afterAll(async () => {
  await adapter.clearWaits();
  await detox.cleanup();
});

describe("My Feature", () => {
  it("should do something", async () => {
    await expect(element(by.id("my-element"))).toBeVisible();
    await element(by.id("my-button")).tap();
    await expect(element(by.text("Result"))).toBeVisible();
  });
});
```

---

## System Requirements Met

| Requirement                      | Status               | Notes                                                               |
| -------------------------------- | -------------------- | ------------------------------------------------------------------- |
| Android SDK installed            | ✅                   | Path: `C:\Users\USER\AppData\Local\Android\Sdk`                     |
| ADB in PATH                      | ✅                   | v1.0.41 (build 37.0.0), verified via `where adb`                    |
| Emulator in PATH                 | ✅                   | v36.6.11.0, verified via `where emulator`                           |
| ADB connected to emulator        | ⚠️                   | Must start emulator manually before tests                           |
| JDK for Gradle (17+)             | ✅                   | Configured in `android/gradle.properties`                           |
| Default system Java              | ✅ JDK 21 (`21.0.5`) | Confirmed via `java -version`                                       |
| JDK for sdkmanager (8.x)         | ✅                   | `C:\Program Files\Java\jdk1.8.0_333`                                |
| Android system image (API 36)    | ✅                   | `google_apis_playstore;x86_64` at `system-images\android-36`        |
| AVD configured                   | ✅                   | `ExpoAVD` at `C:\Users\USER\.android\avd\ExpoAVD.avd`               |
| Detox installed & configured     | ✅                   | v20.51.3, Windows build command uses `.\gradlew.bat`                |
| Native Android project generated | ✅                   | Generated at `android/`                                             |
| Debug APK builds successfully    | ✅                   | ~45 MB (45,051,959 bytes) at `android/app/build/outputs/apk/debug/` |
| MCP tools available              | ✅                   | React Native Guide, Context7, Playwright                            |

---

## Emulator Control (AI-Automated)

The AI can independently start and stop the Android emulator. Both full paths and PATH commands work:

### Start Emulator (Headless)

```powershell
# Using PATH (simpler):
emulator -avd ExpoAVD -no-window -no-audio -gpu swiftshader_indirect
# Or using full path: "C:\Users\USER\AppData\Local\Android\Sdk\emulator\emulator.exe" -avd ExpoAVD -no-window -no-audio -gpu swiftshader_indirect
```

- Boots in ~30 seconds (cold boot)
- Connects as `emulator-5554` via ADB
- Runs headless (no GUI window)

### Stop Emulator

```powershell
adb -s emulator-5554 emu kill
# Or full path: "C:\Users\USER\AppData\Local\Android\Sdk\platform-tools\adb.exe" -s emulator-5554 emu kill
```

### Verify Connection

```powershell
adb devices
# Expected output: emulator-5554	device
```

---

## Tools & Libraries Available for Development

| Category                     | Tool/Library                                      | Purpose                                                                  |
| ---------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------ |
| **E2E Testing**              | Detox ^20.51.3 + Jest ^30.4.2                     | End-to-end testing on Android emulator                                   |
| **MCP — React Native Guide** | System MCP (`@mrnitro360/react-native-mcp-guide`) | Component analysis, test generation, performance optimization, debugging |
| **MCP — Context7**           | System MCP                                        | Documentation lookup for any library/framework                           |
| **MCP — Playwright**         | System MCP                                        | Web browsing / internet search capability                                |
| **MCP — Expo**               | `expo-mcp` npm package (~0.2.1)                   | Expo-specific architecture advice, refactoring, code remediation         |
| **Build**                    | Gradle (via `.\gradlew.bat`)                      | Android build system                                                     |
| **Java**                     | JDK 17 (Gradle), JDK 8 (sdkmanager)               | Build and SDK management                                                 |
| **Emulator**                 | Android Emulator v36.6.11.0                       | Headless emulator for E2E testing                                        |

## Recent Fixes Applied

| Date       | File                                                                                                     | Fix                                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 2026-06-13 | [`package.json`](package.json)                                                                           | Fixed cmd.exe env var syntax — removed spaces before `&&` in test:e2e scripts to prevent trailing space in ANDROID_SDK_ROOT path |
| 2026-06-12 | [`C:/Users/USER/.android/avd/ExpoAVD.avd/config.ini`](C:/Users/USER/.android/avd/ExpoAVD.avd/config.ini) | Fixed `hw.ramSize` from `96M` → `2560M`, enabled GPU (`swiftshader_indirect`)                                                    |
| 2026-06-12 | [`detox/detox.config.js`](detox/detox.config.js)                                                         | Changed device type from `connected` to `emulator`, adbName pattern to `.*Emulator.*`                                            |
| 2026-06-12 | [`detox/runners/jest/runner.js`](detox/runners/jest/runner.js)                                           | Fixed duplicate `afterAll` hooks, added proper error handling, switched to `Detox.initModule()`                                  |
| 2026-06-12 | [`App.tsx`](App.tsx)                                                                                     | Added `testID` and `accessibilityLabel` props for E2E element targeting                                                          |

### Fix Details: cmd.exe Environment Variable Trailing Space Bug (2026-06-13)

**Problem**: Running detox tests with the command:

```cmd
set ANDROID_SDK_ROOT=C:\Users\USER\AppData\Local\Android\Sdk && set ANDROID_HOME=...
```

Resulted in `ANDROID_SDK_ROOT` having a trailing space (`"C:\...\Sdk "`), causing detox to look for adb at `Sdk \platform-tools` instead of `Sdk\platform-tools`.

**Root Cause**: In cmd.exe, when using `set VAR=value &&`, the space before `&&` is included as part of the variable value. This is a cmd.exe parsing quirk — everything between `=` and whitespace/EOF becomes the value.

**Solution**: Use `&&` without leading spaces:

```cmd
set ANDROID_SDK_ROOT=C:\Users\USER\AppData\Local\Android\Sdk&& set ANDROID_HOME=...&& detox test ...
```

**Affected scripts in [`package.json`](package.json:36)**:

- `test:e2e:test` — now uses `&&` without spaces
- `test:e2e` — now uses `&&` without spaces

**For manual runs**, use either:

```cmd
:: Option A: No spaces before &&
set ANDROID_SDK_ROOT=C:\Users\USER\AppData\Local\Android\Sdk&& set ANDROID_HOME=C:\Users\USER\AppData\Local\Android\Sdk&& npx detox test --loglevel verbose

:: Option B: Use PowerShell instead (no space issue)
$env:ANDROID_SDK_ROOT="C:\Users\USER\AppData\Local\Android\Sdk"
$env:ANDROID_HOME="C:\Users\USER\AppData\Local\Android\Sdk"
npx detox test -c android --loglevel verbose

:: Option C: Use npm scripts (recommended)
npm run test:e2e:test
```

## Known Issues & Fixes Needed

1. ~~**ADB not in PATH**~~ — FIXED: ADB is in system PATH (`adb version` → v1.0.41)
2. ~~**Emulator not in PATH**~~ — FIXED: Emulator is in system PATH (`where emulator` resolves correctly)
3. **NDK not configured**: `android/local.properties` has empty `ndk.dir=` — may be needed for some native modules
4. ⚠️ **cmd.exe env var space bug**: When setting environment variables in cmd.exe scripts, never put a space before `&&`. Use `set VAR=value&&` not `set VAR=value &&`. A space before `&&` gets included in the variable value, breaking path resolution for ANDROID_SDK_ROOT/ANDROID_HOME.
