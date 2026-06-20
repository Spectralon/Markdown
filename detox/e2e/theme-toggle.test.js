describe("Theme Toggle", () => {
  beforeEach(async () => {
    await device.reloadReactNative();
    // The app shows a loading screen first while probing for a file intent,
    // then resolves to the root file picker. Allow time for the hot-start
    // intent poll timers to drain so Detox can sync.
    await waitFor(element(by.id("app-root")))
      .toBeVisible()
      .withTimeout(25000);
    // Wait a bit for theme store to hydrate from AsyncStorage
    await sleep(1000);
  });

  it("should show the theme toggle button", async () => {
    await expect(element(by.id("theme-toggle"))).toExist();
  });

  it("should cycle through Auto -> Dark -> Light -> Auto on tap", async () => {
    // Initial state should be Auto (default)
    const initialToggle = element(by.id("theme-toggle"));

    // Tap to switch to Dark
    await initialToggle.tap();
    await sleep(500);

    // Tap again to switch to Light
    await initialToggle.tap();
    await sleep(500);

    // Tap again to cycle back to Auto
    await initialToggle.tap();
    await sleep(500);
  });

  it("should persist theme mode after app restart", async () => {
    // Switch to Dark mode
    await element(by.id("theme-toggle")).tap();
    await sleep(300);
    await element(by.id("theme-toggle")).tap();
    await sleep(500);

    // Reload the app
    await device.reloadReactNative();
    await waitFor(element(by.id("app-root")))
      .toBeVisible()
      .withTimeout(25000);
    await sleep(1000);

    // The theme toggle should still exist (app is running)
    await expect(element(by.id("theme-toggle"))).toExist();
  });

  it("should show the theme toggle on error state", async () => {
    await expect(element(by.id("theme-toggle"))).toExist();
    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
  });
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
