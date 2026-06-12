module.exports = {
  rootDir: "..",
  testMatch: ["<rootDir>/e2e/**/*.test.js"],
  testTimeout: 300000,
  maxWorkers: 1,
  workerThreads: false,
  injectGlobals: true,
  detectOpenHandles: false,
  testEnvironment: "detox/runners/jest/testEnvironment",
  setupFilesAfterEnv: ["<rootDir>/e2e/setup.js"],
  verbose: true,
};
