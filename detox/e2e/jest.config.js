module.exports = {
  rootDir: "..",
  testMatch: ["<rootDir>/e2e/**/*.test.js"],
  testTimeout: 300000,
  maxWorkers: 1,
  workerThreads: false,
  injectGlobals: true,
  detectOpenHandles: false,
  setupFilesAfterEnv: ["<rootDir>/runners/jest/runner.js"],
  globalSetup: "detox/runners/jest/globalSetup",
  globalTeardown: "detox/runners/jest/globalTeardown",
  testEnvironment: "detox/runners/jest/testEnvironment",
  verbose: true,
};
