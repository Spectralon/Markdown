const { device, expect, element } = require("detox");

describe("init", () => {
  beforeAll(async () => {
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
    await require("detox").cleanup();
  });

  it("should launch app and show root view", async () => {
    await expect(element(by.id("app-root"))).toBeVisible();
  });

  it("should show select file button", async () => {
    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
    await expect(element(by.text("Select Markdown File"))).toBeVisible();
  });
});
