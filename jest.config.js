const path = require("path");

module.exports = {
  testMatch: ["**/detox/e2e/**/*.test.js"],
  testTimeout: 300000,
  maxWorkers: 1,
  verbose: true,
  globalSetup: path.resolve(
    __dirname,
    "node_modules/detox/runners/jest/globalSetup",
  ),
  globalTeardown: path.resolve(
    __dirname,
    "node_modules/detox/runners/jest/globalTeardown",
  ),
  testEnvironment: path.resolve(
    __dirname,
    "node_modules/detox/runners/jest/testEnvironment",
  ),
  setupFilesAfterEnv: [path.resolve(__dirname, "detox/runners/jest/runner.js")],
};
