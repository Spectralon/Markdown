describe("init", () => {
  it("should launch app and show root view", async () => {
    // The app shows a loading screen first while probing for a file intent,
    // then resolves to the root file picker. Allow time for the hot-start
    // intent poll timers to drain so Detox can sync.
    await waitFor(element(by.id("app-root")))
      .toBeVisible()
      .withTimeout(25000);
  });

  it("should initialize device properly", async () => {
    // Simple verification that Detox is working - just check the app is visible
    await waitFor(element(by.id("app-root")))
      .toBeVisible()
      .withTimeout(25000);
  });
});
