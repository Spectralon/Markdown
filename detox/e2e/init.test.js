describe("init", () => {
  it("should launch app and show root view", async () => {
    await expect(element(by.id("app-root"))).toBeVisible();
  });

  it("should initialize device properly", async () => {
    // Simple verification that Detox is working - just check the app is visible
    await expect(element(by.id("app-root"))).toBeVisible();
  });
});
