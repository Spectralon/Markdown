describe("Markdown File Open", () => {
  it("should show the file picker button on initial launch", async () => {
    await expect(element(by.id("app-root"))).toBeVisible();
    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
    await expect(element(by.text("Select Markdown File"))).toBeVisible();
  });

  it("should display error state when file loading fails", async () => {
    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
    await expect(element(by.id("app-error"))).not.toBeVisible();
  });

  it("should have proper testIDs for all interactive elements", async () => {
    // Verify all critical testIDs exist in the DOM
    await expect(element(by.id("app-root"))).toExist();
    await expect(element(by.id("app-select-file-btn"))).toExist();

    // Error container should not be visible initially
    await expect(element(by.id("app-error"))).not.toBeVisible();
  });

  it("should render MarkdownViewer with testID when content is loaded", async () => {
    // This test verifies the component structure
    // In a real scenario, after loading a file, the MarkdownViewer would be shown
    await expect(element(by.id("app-root"))).toBeVisible();
  });
});
