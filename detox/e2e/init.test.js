const detox = require("detox");
const config = require("../../detox.config.js");
const adapter = require("detox/runners/jest/adapter");

beforeAll(async () => {
  await adapter.launchApp();
});

afterAll(async () => {
  await adapter.clearWaits();
  await detox.cleanup();
});

describe("init", () => {
  it("should launch app", async () => {
    await expect(element(by.id("app-root"))).toBeVisible();
  });
});
