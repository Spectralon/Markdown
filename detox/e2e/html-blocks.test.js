// HTML-in-markdown block fidelity (Android native) — verifies the native
// counterpart of the web fixes for `examples/README.md`'s top block:
//
//   <p align="center"><img src="...favicon.svg" height="150"></p>
//   <h1 align="center">Mermaid</h1>
//   <p align="center"><a href="..."><b>Live Editor!</b></a></p>
//
// THREE regressions are covered (matching the web Playwright assertions):
//   P1b — an SVG `<img height="150">` must render at ~150px tall on native
//         (NOT collapse to a ~20px dimensionless-badge box). The old
//         `!(width && height)` check misclassified the height-only favicon as a
//         badge; the fix (`!(width || height)` + aspect-derived width) honors
//         the explicit height and derives the missing width from the SVG ratio.
//   P1a — `align="center"` on the enclosing `<p>` must actually CENTER the image
//         horizontally inside the content column (Yoga `alignItems:center` +
//         `alignSelf:stretch/width:100%` on the block). We prove it by checking
//         the favicon's left/right gaps to the viewer column are ~equal.
//   P3  — `align="center"` on `<h1>` must center the heading too.
//
// Frames come from Detox `getAttributes()` (Android frames: {x,y,width,height}
// in dp). The fixture is pushed into the app's private files dir and opened via
// a file:// VIEW intent — the same readable path the badge-rendering test uses.

const path = require("node:path");
const { execSync } = require("child_process");
// Detox replaces the GLOBAL `expect` with its native matcher; use Jest's own
// `expect` (via @jest/globals) for plain numeric assertions.
const { expect: jestExpect } = require("@jest/globals");

const PKG = "ru.specter.markdown";
const REMOTE_FILE = `/data/data/${PKG}/files/html-blocks.md`;
const FILE_URL = `file://${REMOTE_FILE}`;
const TMP_PUSH = "/data/local/tmp/html-blocks.md";
const LOCAL_FIXTURE = path.resolve(__dirname, "fixtures", "html-blocks.md");

const SCREEN_TIMEOUT = 25000;
// favicon: <img height="150">. Allow rounding/dp slack; the old badge bug
// produced ~20px, so a >100px floor cleanly distinguishes the fix.
const FAVICON_MIN_HEIGHT = 100;
const FAVICON_MAX_HEIGHT = 200;
const FAVICON_EXPECTED_HEIGHT = 150;
const HEIGHT_TOL = 20; // px — dp rounding slack around 150
// Horizontal-centering tolerance: |leftGap - rightGap| must be small relative
// to the column. A LEFT-aligned image (the old bug) has rightGap ≫ leftGap.
const CENTER_TOL = 24; // px

function adb(cmd) {
  const serial = device.id;
  const target = serial ? `-s ${serial}` : "";
  return execSync(`adb ${target} ${cmd}`, { encoding: "utf8" });
}

function pushFixtureToAppSandbox() {
  adb(`push "${LOCAL_FIXTURE}" "${TMP_PUSH}"`);
  adb(`shell run-as ${PKG} mkdir -p /data/data/${PKG}/files`);
  adb(`shell run-as ${PKG} cp ${TMP_PUSH} ${REMOTE_FILE}`);
}

function frameOf(attrs) {
  return attrs.frame ?? (attrs.elements && attrs.elements[0]?.frame);
}

async function readFrame(id) {
  const attrs = await element(by.id(id)).getAttributes();
  return frameOf(attrs);
}

async function readViewerFrame() {
  return readFrame("markdown-viewer");
}

describe("HTML block fidelity (native)", () => {
  beforeAll(() => {
    pushFixtureToAppSandbox();
  });

  it("renders <img height=150> at ~150px, centers it and the <h1 align=center>", async () => {
    const launchAndWait = async () => {
      await device.launchApp({ newInstance: true, url: FILE_URL });
      await waitFor(element(by.id("markdown-viewer")))
        .toBeVisible()
        .withTimeout(SCREEN_TIMEOUT);
    };
    try {
      await launchAndWait();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.log("[html-blocks] first launch raced, retrying:", e.message);
      await launchAndWait();
    }

    // Let the SVG XML fetch (fetchText → svgAspectRatio) resolve so the favicon
    // SvgXml mounts at its final 150px×(150*ratio) box.
    await waitFor(element(by.id("markdown-html-image-0")))
      .toBeVisible()
      .withTimeout(SCREEN_TIMEOUT);

    const viewerFrame = await readViewerFrame();
    const favicon = await readFrame("markdown-html-image-0");
    const h1 = await readFrame("markdown-html-h1");

    // eslint-disable-next-line no-console
    console.log(
      "[html-blocks] viewer:",
      JSON.stringify(viewerFrame),
      "favicon:",
      JSON.stringify(favicon),
      "h1:",
      JSON.stringify(h1),
    );

    // ---- P1b: favicon honors explicit height=150 (not a ~20px badge) ----
    jestExpect(favicon).toBeTruthy();
    jestExpect(favicon.height).toBeGreaterThanOrEqual(FAVICON_MIN_HEIGHT);
    jestExpect(favicon.height).toBeLessThanOrEqual(FAVICON_MAX_HEIGHT);
    jestExpect(
      Math.abs(favicon.height - FAVICON_EXPECTED_HEIGHT),
    ).toBeLessThanOrEqual(HEIGHT_TOL);
    // width derived from the SVG aspect ratio — favicon is ~square, so > 0 and
    // not a full-column-wide raster box.
    jestExpect(favicon.width).toBeGreaterThan(0);
    jestExpect(favicon.width).toBeLessThan(viewerFrame.width);

    // ---- P1a: favicon horizontally centered in the content column ----
    const colLeft = viewerFrame.x;
    const colRight = viewerFrame.x + viewerFrame.width;
    const favLeftGap = favicon.x - colLeft;
    const favRightGap = colRight - (favicon.x + favicon.width);
    // eslint-disable-next-line no-console
    console.log("[html-blocks] favicon gaps L/R:", favLeftGap, favRightGap);
    jestExpect(favLeftGap).toBeGreaterThan(0);
    jestExpect(favRightGap).toBeGreaterThan(0);
    jestExpect(Math.abs(favLeftGap - favRightGap)).toBeLessThanOrEqual(
      CENTER_TOL,
    );

    // ---- P3: <h1 align="center"> centered too ----
    jestExpect(h1).toBeTruthy();
    const h1LeftGap = h1.x - colLeft;
    const h1RightGap = colRight - (h1.x + h1.width);
    // eslint-disable-next-line no-console
    console.log("[html-blocks] h1 gaps L/R:", h1LeftGap, h1RightGap);
    // The h1 block stretches full width; its centered text sits in the middle.
    // Either the block is full-width (both gaps ~0) AND its inner text is
    // centered, OR (if it shrink-wraps) gaps are balanced. We assert the block
    // spans (near) the full column so centered textAlign can take effect.
    jestExpect(h1.width).toBeGreaterThan(viewerFrame.width * 0.6);
    jestExpect(Math.abs(h1LeftGap - h1RightGap)).toBeLessThanOrEqual(
      CENTER_TOL,
    );
  });
});
