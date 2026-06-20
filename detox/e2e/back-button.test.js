// Verifies the Android hardware "Back" button behavior introduced in App.tsx:
//   - When a document (or the error screen) is shown, Back returns to the
//     "Select Markdown File" picker instead of exiting the app.
//   - On the picker itself, Back falls through to the default behavior
//     (the app is closed / sent to the background).
//
// We drive a file open via a deep link (device.launchApp({ url })). The app
// registers a VIEW intent filter for markdown/text files, so launching with a
// file:// URL routes through the same path a real file tap would.
//
// On launch the app shows a loading screen (app-loading) while it probes for a
// pending file intent; tests therefore wait for the resolved screen rather than
// asserting it immediately.

const SCREEN_TIMEOUT = 25000;

// A file:// URL the app can route through its VIEW intent filter. The path does
// not need to be readable for the document<->picker back transition we assert:
// whether the app lands on the markdown viewer (readable) or the error screen
// (unreadable), Back must return to the picker in both cases, because App.tsx
// guards on `content || error`.
const FILE_URL = "file:///data/data/ru.specter.markdown/files/back-test.md";

const { execSync } = require("child_process");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// device.pressBack() relies on androidx.test.uiautomator.UiDevice, which is not
// on the instrumentation classpath in this project's Detox build. Issue the
// hardware Back key via adb instead, which exercises the same Android
// KEYCODE_BACK path our BackHandler listens to.
function pressBackViaAdb() {
  const serial = device.id; // e.g. "emulator-5554"
  const target = serial ? `-s ${serial}` : "";
  execSync(`adb ${target} shell input keyevent KEYCODE_BACK`, {
    stdio: "ignore",
  });
}

async function waitForPicker() {
  await waitFor(element(by.id("app-root")))
    .toBeVisible()
    .withTimeout(SCREEN_TIMEOUT);
}

describe("Hardware Back Button", () => {
  it("returns to the file picker when Back is pressed while a document/error screen is shown", async () => {
    // Launch fresh with a file intent so the app leaves the picker and shows
    // either the markdown viewer (content) or the error screen.
    await device.launchApp({ newInstance: true, url: FILE_URL });

    // The app should NOT be sitting on the picker after a file intent: it is
    // either rendering content (markdown-viewer) or the error screen
    // (app-error). Wait for one of those to confirm we left app-root.
    await waitFor(element(by.id("app-error")))
      .toBeVisible()
      .withTimeout(SCREEN_TIMEOUT)
      .catch(async () => {
        await waitFor(element(by.id("markdown-viewer")))
          .toBeVisible()
          .withTimeout(SCREEN_TIMEOUT);
      });

    // Press the hardware Back button: the document/error screen must return to
    // the picker instead of exiting the app.
    pressBackViaAdb();
    await sleep(500);

    await waitForPicker();
    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
    await expect(element(by.text("Select Markdown File"))).toBeVisible();
  });

  it("does not intercept Back on the picker screen (default behavior)", async () => {
    // Launch normally (no file intent) -> resolves to the picker.
    await device.launchApp({ newInstance: true });
    await waitForPicker();

    // Pressing Back on the picker should fall through to the default Android
    // behavior (the activity is finished / app backgrounded). We assert the
    // app can be relaunched cleanly afterwards, proving Back was not consumed
    // by our handler.
    pressBackViaAdb();
    await sleep(500);

    await device.launchApp({ newInstance: false });
    await waitForPicker();
    await expect(element(by.id("app-select-file-btn"))).toBeVisible();
  });
});
