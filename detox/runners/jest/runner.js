const Detox = require("detox");
const jestAdapter = require("detox/runners/jest/adapters/main.mjs");
const util = require("util");

jest.setTimeout(120000);
expect.addSnapshotSerializer(require("detox/build/utils/index.js"));

beforeAll(async () => {
  await Detox.runConfig();
});

afterAll(async () => {
  await Detox.device.stopApp();
});

afterEach(async (test) => {
  if (test.result && test.result.status === "failed") {
    await Detox.device.takeScreenshot("test-failed");
  }
});

afterAll(async () => {
  Detox.cleanup();
});
