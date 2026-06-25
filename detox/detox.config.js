/** @type {import('detox/DetoxConfig')} */
module.exports = {
  testAppFolder: "android/app",
  configurations: {
    android: {
      name: "android-emulator",
      type: "android.apk",
      binaryPath:
        "android/app/build/outputs/apk/standard/debug/app-standard-debug.apk",
      testBinaryPath:
        "android/app/build/outputs/apk/androidTest/standard/debug/app-standard-debug-androidTest.apk",
      build:
        "cd android && .\\gradlew.bat assembleStandardDebug assembleStandardDebugAndroidTest -x lint && cd ..",
      launchArgs: {
        packagerPort: 8081,
        // Android emulator uses 10.0.2.2 to reach host loopback
        ramDiskPath: "10.0.2.2",
      },
      device: {
        type: "emulator",
        config: {
          adbName: "emulator-5554",
        },
      },
      // Use 10.0.2.2 for Android emulator to reach host Metro bundler
      debugServerAlignment: "10.0.2.2:8081",
    },
  },
  testSettings: {
    id: "detox-android",
    runnerConfig: "detox/runners/jest/runner.js",
    config: {
      android: {
        type: "emulator",
        deviceProperties: {
          adbName: "emulator-5554",
          avdName: "ExpoAVD",
        },
      },
    },
  },
  artifacts: {
    plugins: {
      uiHierarchy: "{errorOnly,crash}",
      screenshot: "failures",
      video: "never",
      logcat: "failures",
      debuggableLaunch: "failures",
    },
  },
};
