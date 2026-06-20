const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DETOX_NODE_MODULE = path.join(PROJECT_ROOT, "node_modules/detox");

module.exports = {
  rootDir: PROJECT_ROOT,
  testMatch: ["**/detox/e2e/**/*.test.js"],
  testTimeout: 600000,
  maxWorkers: 1,
  workerThreads: false,
  injectGlobals: true,
  detectOpenHandles: false,
  setupFilesAfterEnv: [path.join(PROJECT_ROOT, "detox/runners/jest/runner.js")],
  globalSetup: path.join(DETOX_NODE_MODULE, "runners/jest/globalSetup"),
  globalTeardown: path.join(DETOX_NODE_MODULE, "runners/jest/globalTeardown"),
  testEnvironment: "detox/e2e/custom-test-environment.js",
  verbose: true,
};
