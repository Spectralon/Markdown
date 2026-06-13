// This file runs in the Jest VM context after environment setup() completes.
// The detox worker is already initialized by custom-test-environment.js,
// so we just need to set up test-level hooks.

beforeEach(async () => {
  await device.launchApp({ appName: "android.apk" });
});

afterEach(async () => {
  try {
    await device.stopApp();
  } catch (e) {
    // ignore
  }
});

afterAll(async () => {
  try {
    await device.stopApp();
  } catch (e) {
    // ignore
  }
});
