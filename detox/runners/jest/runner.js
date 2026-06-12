const Detox = require("detox");

jest.setTimeout(120000);
expect.addSnapshotSerializer(require("detox/build/utils/index.js"));

beforeAll(async () => {
  await Detox.initModule();
  await Detox.runConfig();
});

afterEach(async (test) => {
  if (test.result && test.result.status === "failed") {
    try {
      await Detox.device.takeScreenshot("test-failed");
    } catch {}
  }
});

afterAll(async () => {
  try {
    await Detox.device.stopApp();
  } catch {}
  await Detox.cleanup();
});
