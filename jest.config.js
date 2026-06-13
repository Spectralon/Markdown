const path = require("path");

module.exports = {
  rootDir: ".",
  testMatch: ["**/detox/e2e/**/*.test.js"],
  testTimeout: 300000,
  maxWorkers: 1,
  workerThreads: false,
  injectGlobals: true,
  detectOpenHandles: false,
  setupFilesAfterEnv: [path.resolve(__dirname, "detox/runners/jest/runner.js")],
  globalSetup: require.resolve("detox/runners/jest/globalSetup"),
  globalTeardown: require.resolve("detox/runners/jest/globalTeardown"),
  testEnvironment: require.resolve("detox/runners/jest/testEnvironment"),
  verbose: true,
};
