import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config for the WEB build of the Expo Markdown viewer.
 *
 * Targets the running Expo web dev server on :8084 (Terminal 4 in this repo:
 * `npx expo start --web --port 8084`). `reuseExistingServer: true` means we
 * attach to that already-running server instead of spawning a second Expo
 * instance. The `webServer.command` is intentionally a no-op (`exit 0`) so that
 * if the server is already up (the normal case here) Playwright just reuses it;
 * we never try to (re)launch Expo from Playwright, which is fragile on Windows.
 */
const BASE_URL = "http://localhost:8084/";

export default defineConfig({
  testDir: "./e2e-web",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  expect: { timeout: 15_000 },

  use: {
    baseURL: BASE_URL,
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  // Reuse the already-running Expo web server. The command is a harmless no-op
  // (Windows-safe) because the server is started out-of-band (Terminal 4).
  webServer: {
    command: process.platform === "win32" ? "cmd /c exit 0" : "true",
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
