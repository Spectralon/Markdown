describe("Orientation auto-rotate", () => {
  beforeEach(async () => {
    // The app shows a loading screen first while probing for a file intent,
    // then resolves to the root file picker. Allow time for the hot-start
    // intent poll timers to drain so Detox can sync.
    await waitFor(element(by.id("app-root")))
      .toBeVisible()
      .withTimeout(25000);
    // Wait for theme store hydration / first render to settle.
    await sleep(1000);
  });

  afterEach(async () => {
    // Always reset back to portrait so other suites start from a known state.
    try {
      await device.setOrientation("portrait");
    } catch {}
  });

  it("should keep the root view visible after rotating to landscape", async () => {
    await device.setOrientation("landscape");
    await sleep(800);

    // The activity declares configChanges for orientation, so it must NOT
    // restart — the same root view should remain mounted and visible.
    await expect(element(by.id("app-root"))).toBeVisible();
  });

  it("should keep the theme toggle reachable in landscape", async () => {
    await device.setOrientation("landscape");
    await sleep(800);

    await expect(element(by.id("theme-toggle"))).toBeVisible();
    // It must still be interactive (clears side cutouts / nav bar).
    await element(by.id("theme-toggle")).tap();
    await sleep(300);
    await expect(element(by.id("theme-toggle"))).toBeVisible();
  });

  it("should keep the file picker button visible in landscape", async () => {
    await device.setOrientation("landscape");
    await sleep(800);

    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
  });

  it("should restore portrait layout after rotating back", async () => {
    await device.setOrientation("landscape");
    await sleep(800);
    await expect(element(by.id("app-root"))).toBeVisible();

    await device.setOrientation("portrait");
    await sleep(800);

    await expect(element(by.id("app-root"))).toBeVisible();
    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
  });
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
