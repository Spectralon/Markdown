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

## Available MCP Tools (via `expo-mcp`)

The project includes the **Expo MCP** dev dependency which provides specialized tools for development and testing:

| Tool Name                  | Description                                          |
| -------------------------- | ---------------------------------------------------- |
| `architecture_advice`      | Architecture guidance for Expo/React Native projects |
| `refactor_component`       | Refactor React components                            |
| `remediate_code`           | Fix code issues                                      |
| `debug_issue`              | Debug problems in the codebase                       |
| `generate_component_test`  | Generate component unit tests                        |
| `analyze_testing_strategy` | Analyze and recommend testing strategies             |
| `analyze_dependencies`     | Analyze project dependencies                         |

Additional MCPs available on the system:

- **React Native Guide** — Component analysis, performance optimization, test generation, debugging guidance (via `@mrnitro360/react-native-mcp-guide`)
- **Context7** — Documentation lookup for libraries/frameworks
- **Playwright** — Web browsing / internet search capability

---

## Android Development Environment

### SDK & Tools Location

| Component            | Path                                             |
| -------------------- | ------------------------------------------------ |
| SDK Root             | `C:\Users\USER\AppData\Local\Android\Sdk`        |
| Platform-tools (adb) | ✅ In PATH (v1.0.41, build 37.0.0)               |
| Emulator             | ✅ In PATH (v36.6.11.0, gfxstream backend)       |
| Build-tools          | 35.0.0, 36.0.0, 36.1.0, 37.0.0                   |
| Platforms            | android-36                                       |
| cmdline-tools        | `...\cmdline-tools\latest\` (version unverified) |

✅ **ADB PATH Issue — FIXED**: ADB is now in system PATH and working globally.

### Java Installations

| Version             | Path                                 | Used For                                                   |
| ------------------- | ------------------------------------ | ---------------------------------------------------------- |
| JDK 8 (`1.8.0_333`) | `C:\Program Files\Java\jdk1.8.0_333` | sdkmanager.bat (requires `tools.jar`)                      |
| JDK 17              | `C:\Program Files\Java\jdk-17`       | Gradle toolchain (required by React Native gradle plugins) |
| JDK 21 (`21.0.5`)   | `C:\Program Files\Java\jdk-21`       | System JAVA_HOME (user preference)                         |

Also installed: jdk1.6.0_43, jdk1.8.0_261, jdk1.8.0_271 + corresponding JREs.

### Java Configuration

- **Gradle** uses JDK 17 via `android/gradle.properties`:
  ```properties
  org.gradle.java.home=C:\Program Files\Java\jdk-17
  ```
- **sdkmanager** requires JDK 8 with `tools.jar` (not available in JDK 9+)

### Android Virtual Device (AVD)

| Property     | Value                                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| Name         | `ExpoAVD`                                                                      |
| System Image | `system-images;android-36;google_apis_playstore;x86_64`                        |
| Config       | `C:\Users\USER\.android\avd\ExpoAVD.avd\config.ini`                            |
| Hardware     | x86_64, 4-core CPU, **2560MB RAM** (fixed from 96M), SwiftShader GPU (enabled) |
| LCD          | 320x640, density 160                                                           |
| Connection   | ⚠️ **NOT connected** (must start emulator manually)                            |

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

- **Debug APK:** `android/app/build/outputs/apk/debug/app-debug.apk` (~43 MB, 45,051,959 bytes)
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
"C:\Users\USER\AppData\Local\Android\Sdk\platform-tools\adb.exe" -s <device> install app-debug.apk  # Install on emulator
```

### 2. Run E2E Tests with Detox

```powershell
# Start emulator first (if not running)
"C:\Users\USER\AppData\Local\Android\Sdk\emulator\emulator.exe" -avd ExpoAVD -no-window

# Verify device connection
adb devices   # Should show: <device_id>  device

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

| Requirement                      | Status                                                          | Notes                                                    |
| -------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| Android SDK installed            | ✅                                                              | Path: `C:\Users\USER\AppData\Local\Android\Sdk`          |
| ADB available                    | ⚠️ Not in PATH                                                  | Use full path or add to system PATH                      |
| Emulator installed               | ✅ (v36.6.11.0)                                                 | Path: `C:\Users\USER\AppData\Local\Android\Sdk\emulator` |
| ADB connected to emulator        | ❌ Not connected                                                | Must start emulator manually before tests                |
| JDK for Gradle (17+)             | ✅ (`C:\Program Files\Java\jdk-17`)                             | Configured in `android/gradle.properties`                |
| JDK for sdkmanager (8.x)         | ✅ (`C:\Program Files\Java\jdk1.8.0_333`)                       | Also has jdk1.8.0_261, jdk1.8.0_271                      |
| Android system image (API 36)    | ✅ (`google_apis_playstore;x86_64`)                             | Located at `system-images\android-36`                    |
| AVD configured                   | ✅ (`ExpoAVD`)                                                  | Config: `C:\Users\USER\.android\avd\ExpoAVD.avd`         |
| Detox installed & configured     | ✅ v20.51.3, Windows build command already uses `.\gradlew.bat` | No fix needed                                            |
| Native Android project generated | ✅ (`expo prebuild --platform android`)                         | Generated at `android/`                                  |
| Debug APK builds successfully    | ✅ (~43 MB)                                                     | At `android/app/build/outputs/apk/debug/`                |
| MCP tools available              | ✅ (React Native Guide, Context7, Playwright)                   | expo-mcp npm package also installed                      |
| Emulator launchable by AI        | ✅ Verified                                                     | Can start/stop emulator programmatically via ADB         |

---

## Emulator Control (AI-Automated)

The AI can independently start and stop the Android emulator. Tested and verified working:

### Start Emulator (Headless)

```powershell
"C:\Users\USER\AppData\Local\Android\Sdk\emulator\emulator.exe" -avd ExpoAVD -no-window -no-audio -gpu swiftshader_indirect
```

- Boots in ~30 seconds (cold boot)
- Connects as `emulator-5554` via ADB
- Runs headless (no GUI window)

### Stop Emulator

```powershell
"C:\Users\USER\AppData\Local\Android\Sdk\platform-tools\adb.exe" -s emulator-5554 emu kill
```

### Verify Connection

```powershell
"C:\Users\USER\AppData\Local\Android\Sdk\platform-tools\adb.exe" devices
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

| Date       | File                                                                                                     | Fix                                                                                             |
| ---------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 2026-06-12 | [`C:/Users/USER/.android/avd/ExpoAVD.avd/config.ini`](C:/Users/USER/.android/avd/ExpoAVD.avd/config.ini) | Fixed `hw.ramSize` from `96M` → `2560M`, enabled GPU (`swiftshader_indirect`)                   |
| 2026-06-12 | [`detox/detox.config.js`](detox/detox.config.js)                                                         | Changed device type from `connected` to `emulator`, adbName pattern to `.*Emulator.*`           |
| 2026-06-12 | [`detox/runners/jest/runner.js`](detox/runners/jest/runner.js)                                           | Fixed duplicate `afterAll` hooks, added proper error handling, switched to `Detox.initModule()` |
| 2026-06-12 | [`App.tsx`](App.tsx)                                                                                     | Added `testID` and `accessibilityLabel` props for E2E element targeting                         |

## Known Issues & Fixes Needed

1. ~~**ADB not in PATH**~~ — FIXED: ADB is now in system PATH and working globally (`adb version` returns v1.0.41)
2. **NDK not configured**: `android/local.properties` has empty `ndk.dir=` — may be needed for some native modules
3. **Emulator not in PATH**: `emulator.exe` is at `C:\Users\USER\AppData\Local\Android\Sdk\emulator\emulator.exe` but not accessible via `emulator` command — use full path or add to PATH
