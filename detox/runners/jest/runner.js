jest.setTimeout(300000);
expect.addSnapshotSerializer(require("detox/build/utils/index.js"));

beforeEach(async () => {
  await detox.device.launchApp({ appName: "android.apk" });
});

afterEach(async () => {
  try {
    await detox.device.stopApp();
  } catch {}
});

afterAll(async () => {
  try {
    await detox.device.stopApp();
  } catch {}
  await detox.cleanup();
});
