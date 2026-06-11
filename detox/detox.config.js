/** @type {import('detox/DetoxConfig')} */
module.exports = {
  testAppFolder: "android/app",
  configurations: {
    android: {
      name: "android",
      type: "android.apk",
      binaryPath: "android/app/build/outputs/apk/debug/app-debug.apk",
      build:
        "export JAVA_HOME=$JAVA_HOME && cd android && ./gradlew assembleDebug -x lint --info && cd ..",
      device: {
        type: "connected",
        config: {
          adbName: ".*36.*",
        },
      },
    },
  },
  testSettings: {
    id: "detox-android",
    runnerConfig: "detox/runners/jest/runner.js",
    config: {
      android: {
        type: "connected.device",
        deviceProperties: {
          adbName: ".*36.*",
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
