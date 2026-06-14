jest.setTimeout(300000);

beforeEach(async () => {
  await device.launchApp({ appName: "android.apk" });
});

afterEach(async () => {
  try {
    await device.stopApp();
  } catch {}
});

afterAll(async () => {
  try {
    await device.stopApp();
  } catch {}
});
