/** @type {import('detox/DetoxConfig')} */
module.exports = {
  testAppFolder: "android/app",
  configurations: {
    android: {
      name: "android-emulator",
      type: "android.apk",
      binaryPath: "android/app/build/outputs/apk/debug/app-debug.apk",
      build:
        "cd android && .\\gradlew.bat assembleDebug -x lint --info && cd ..",
      device: {
        type: "emulator",
        config: {
          adbName: ".*Emulator.*",
          useAdbArgs: "-e",
        },
      },
    },
  },
  testSettings: {
    id: "detox-android",
    runnerConfig: "detox/runners/jest/runner.js",
    config: {
      android: {
        type: "emulator",
        deviceProperties: {
          adbName: ".*Emulator.*",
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
