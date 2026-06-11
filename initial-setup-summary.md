# Initial Setup Summary — React Native Expo Android Development & Testing Environment

## Project Overview

| Property        | Value                                    |
| --------------- | ---------------------------------------- |
| Framework       | Expo SDK v56.0.9 / React Native 0.85.3   |
| Language        | TypeScript ~6.0.3                        |
| Package Manager | npm                                      |
| Android Target  | API 36 (Android 14) — Google Play x86_64 |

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

- **Context7** — Documentation lookup for libraries/frameworks
- **Playwright** — Web browsing / internet search capability

---

## Android Development Environment

### SDK & Tools Location

| Component            | Path                                                  |
| -------------------- | ----------------------------------------------------- |
| SDK Root             | `C:\Users\USER\AppData\Local\Android\Sdk`             |
| Platform-tools (adb) | `...\platform-tools\adb.exe` (v1.0.41)                |
| Emulator             | `...\emulator\emulator.exe`                           |
| Build-tools          | 36.1.0, 37.0.0                                        |
| Platforms            | android-36.1                                          |
| cmdline-tools        | `...\cmdline-tools\latest\bin\sdkmanager.bat` (v12.0) |

### Java Installations

| Version             | Path                                 | Used For                                                   |
| ------------------- | ------------------------------------ | ---------------------------------------------------------- |
| JDK 8 (`1.8.0_333`) | `C:\Program Files\Java\jdk1.8.0_333` | sdkmanager.bat (requires `tools.jar`)                      |
| JDK 17              | `C:\Program Files\Java\jdk-17`       | Gradle toolchain (required by React Native gradle plugins) |
| JDK 21 (`21.0.5`)   | `C:\Program Files\Java\jdk-21`       | System JAVA_HOME (user preference)                         |

### Java Configuration

- **Gradle** uses JDK 17 via `android/gradle.properties`:
  ```properties
  org.gradle.java.home=C:\Program Files\Java\jdk-17
  ```
- **sdkmanager** requires JDK 8 with `tools.jar` (not available in JDK 9+)

### Android Virtual Device (AVD)

| Property     | Value                                                   |
| ------------ | ------------------------------------------------------- |
| Name         | `ExpoAVD`                                               |
| System Image | `system-images;android-36;google_apis_playstore;x86_64` |
| Connection   | `emulator-5554` (connected via ADB)                     |
| Launch Mode  | Headless (`-no-window -no-audio`)                       |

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
| [`detox/detox.config.js`](detox/detox.config.js)               | Main Detox config — targets connected Android device (API 36)                         |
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

### Build Output

- **Debug APK:** `android/app/build/outputs/apk/debug/app-debug.apk` (~45 MB)
- Built with architecture: `x86_64` (for emulator compatibility)

---

## Workflow for Independent Development & Testing

### 1. Run App on Emulator

```bash
# Start Expo dev server (auto-detects connected emulator)
npm run android

# Or build and install directly
npx expo prebuild --platform android --clean   # Generate native project
cd android && ./gradlew assembleDebug          # Build APK
adb -s emulator-5554 install app-debug.apk     # Install on emulator
```

### 2. Run E2E Tests with Detox

```bash
# Ensure emulator is running and connected
adb devices   # Should show: emulator-5554  device

# Build debug APK (if not already built)
npm run test:e2e:build

# Run headless E2E tests
npm run test:e2e:test
```

### 3. Write New E2E Tests

Create new test files in `detox/e2e/` following the pattern of `init.test.js`:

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

| Requirement                      | Status                                    |
| -------------------------------- | ----------------------------------------- |
| Android Studio installed         | ✅ (SDK + cmdline-tools)                  |
| ADB connected to emulator        | ✅ (`emulator-5554`)                      |
| JDK for Gradle (17+)             | ✅ (`C:\Program Files\Java\jdk-17`)       |
| JDK for sdkmanager (8.x)         | ✅ (`C:\Program Files\Java\jdk1.8.0_333`) |
| Android system image (API 36)    | ✅ (`google_apis_playstore;x86_64`)       |
| AVD configured                   | ✅ (`ExpoAVD`)                            |
| Detox installed & configured     | ✅ (v20.51.3)                             |
| Native Android project generated | ✅ (`expo prebuild --platform android`)   |
| Debug APK builds successfully    | ✅ (~45 MB)                               |
| MCP tools available              | ✅ (Expo MCP, Context7, Playwright)       |
