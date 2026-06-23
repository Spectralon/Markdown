// Badge-row rendering (Android native) — verifies the native counterpart of the
// web badge-row fix: the badge row must genuinely WRAP onto multiple lines and
// must NOT overflow the content column.
//
// PROBLEM (native): the fixture is a markdown paragraph of 10 consecutive nested
// image-links `[![alt](svg)](href)` (dimensionless shields.io SVGs). markdown-it
// groups the whole run into ONE `textgroup`, which the viewer rendered as a
// single <RNText>; the per-badge <MarkdownImage> Views/Pressables thus became
// CHILDREN OF A <Text>. On native, flex layout — including `flexWrap` — does NOT
// apply to Views nested inside a <Text>, so all 10 badges laid out on ONE line
// and overflowed past the screen width. (Web wrapped via a different path.)
//
// FIX (MarkdownViewer.tsx `textgroup` rule + markdownStyles `_badgeRow`): a
// badge/image-link-only run is now rendered into a bounded-width
// `flexDirection:row, flexWrap:wrap, width:100%` <View> (NOT a <Text>); each
// badge keeps `flexShrink:0` (inlineBadgeWrap) so it holds its natural width and
// the row wraps onto new lines once it exceeds the column.
//
// THIS TEST drives a real file open of that doc, reads each badge's on-screen
// frame via Detox `getAttributes()` (Android frames: {x,y,width,height} in dp)
// and asserts REAL wrapping:
//   1. a meaningful number of badges are visible,
//   2. heights are UNIFORM and ~20px (not the old ~150px fallback box),
//   3. badges occupy ≥2 DISTINCT y row-bands → the row actually wrapped,
//   4. NO badge's right edge (x+width) exceeds the content column width → the
//      row does not overflow off-screen.
// The OLD bug (single overflowing row) FAILS (3) and (4); a vertical stack of
// full-width boxes (a different regression) FAILS the uniform-height/width and
// the multi-band-with-side-by-side checks.
//
// The fixture must be READABLE by the app, so we push it into the app's private
// files dir (file:///data/data/<pkg>/files/...) via `adb push` + `run-as cp`,
// the same readable path the app's IntentModule.readFileContent() consumes.
//
// LAUNCH: we launch the app WITHOUT a `url` first and wait for Detox to sync
// (this avoids a Fabric/bridgeless `ReactContext is null!` idling-resource race
// that intermittently fires when launching `newInstance:true` together with a
// deep-link url), THEN deliver the VIEW intent via `device.openURL()`.

const path = require("node:path");
const { execSync } = require("child_process");
// Detox replaces the GLOBAL `expect` with its native/web element matcher. Use
// Jest's own `expect` (via @jest/globals) for the plain numeric/array assertions
// below, otherwise Detox throws "expected a native or web matcher, but got number".
const { expect: jestExpect } = require("@jest/globals");

const PKG = "ru.specter.markdown";
const REMOTE_FILE = `/data/data/${PKG}/files/badge-test.md`;
const FILE_URL = `file://${REMOTE_FILE}`;
const TMP_PUSH = "/data/local/tmp/badge-test.md";
const LOCAL_FIXTURE = path.resolve(__dirname, "fixtures", "badge-row.md");

// Heading-with-inline-badges fixture (the `## Contributors […]` path). Distinct
// remote file so the two suites don't clobber each other's pushed doc.
const HEADING_REMOTE_FILE = `/data/data/${PKG}/files/heading-badge-test.md`;
const HEADING_FILE_URL = `file://${HEADING_REMOTE_FILE}`;
const HEADING_TMP_PUSH = "/data/local/tmp/heading-badge-test.md";
const HEADING_LOCAL_FIXTURE = path.resolve(
  __dirname,
  "fixtures",
  "heading-badge-row.md",
);

// shields.io badges render ~20px tall. Allow a generous band: anything under
// MAX_BADGE_HEIGHT is "uniform small badge"; the OLD bug produced ~150px boxes
// which this comfortably excludes. UNIFORM_SPREAD_TOL bounds max-min height.
const MAX_BADGE_HEIGHT = 40; // px — well below the old 150px default box
const UNIFORM_SPREAD_TOL = 8; // px — max(height)-min(height) tolerance
const ROW_BAND = 10; // px — y values within this band count as the same row
// The viewer body has paddingHorizontal:16, so the usable content column is
// viewerWidth - 2*16. A badge's right edge may not exceed it (+ a small subpixel
// tolerance for rounding / the row's columnGap).
const CONTENT_PADDING = 16;
const OVERFLOW_TOL = 4; // px — subpixel/rounding slack on the right edge

const SCREEN_TIMEOUT = 25000;
const BADGE_COUNT = 10;

function adb(cmd) {
  const serial = device.id; // e.g. "emulator-5554"
  const target = serial ? `-s ${serial}` : "";
  return execSync(`adb ${target} ${cmd}`, { encoding: "utf8" });
}

// Push the fixture into the app's private files dir so file:// reads succeed.
// `adb push` can't write to /data/data directly; stage in /data/local/tmp then
// `run-as <pkg> cp` into the (debuggable) app sandbox.
//
// NOTE: we deliberately do NOT wrap the remote command in `sh -c "..."`. Running
// through Windows cmd -> adb -> device shell mangles the nested quoting, so the
// device `sh -c` receives only the first token (`mkdir`/`cp`) and drops its args
// ("Needs 1 argument"). `run-as` forwards its trailing argv straight to exec, so
// we pass the command + args as plain unquoted tokens instead. The app's private
// `files/` dir already exists for an installed app, so no mkdir is needed.
function pushFixtureToAppSandbox(localFixture, tmpPush, remoteFile) {
  adb(`push "${localFixture}" "${tmpPush}"`);
  // run-as runs as the app uid (works because the debug build is debuggable).
  adb(`shell run-as ${PKG} mkdir -p /data/data/${PKG}/files`);
  adb(`shell run-as ${PKG} cp ${tmpPush} ${remoteFile}`);
}

// Pairwise rectangle-intersection check across all badge frames. The user-
// reported symptom is badges "stacked on top of one another"; this asserts NO
// two badge rectangles overlap (allowing a tiny tolerance for subpixel/columnGap
// rounding). Returns the list of overlapping index pairs (empty == good).
function findOverlappingPairs(frames, tol = 2) {
  const overlaps = [];
  for (let a = 0; a < frames.length; a++) {
    for (let b = a + 1; b < frames.length; b++) {
      const A = frames[a];
      const B = frames[b];
      const ix = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x);
      const iy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y);
      if (ix > tol && iy > tol) {
        overlaps.push([A.index, B.index]);
      }
    }
  }
  return overlaps;
}

// Frame of the scroll container (content column) so we can bound the badges'
// right edge against the actual on-device width rather than a hard-coded number.
async function readViewerFrame() {
  const attrs = await element(by.id("markdown-viewer")).getAttributes();
  return attrs.frame ?? (attrs.elements && attrs.elements[0]?.frame);
}

// Collect {index,x,y,w,h} for every rendered badge image. Each badge has a
// unique testID, so we query them one by one. Missing trailing badges (scrolled
// out) are tolerated — we assert on the set we could read + a minimum count.
async function readBadgeFrames() {
  const frames = [];
  for (let i = 0; i < BADGE_COUNT; i++) {
    const id = `markdown-html-image-${i}`;
    try {
      const attrs = await element(by.id(id)).getAttributes();
      // Single-match → {frame:{x,y,width,height},...}; multi → {elements:[...]}.
      const f = attrs.frame ?? (attrs.elements && attrs.elements[0]?.frame);
      if (f) frames.push({ index: i, x: f.x, y: f.y, w: f.width, h: f.height });
    } catch (e) {
      // Badge not present/visible (e.g. scrolled out) — skip.
    }
  }
  return frames;
}

describe("Badge Row Rendering (native)", () => {
  beforeAll(() => {
    pushFixtureToAppSandbox(LOCAL_FIXTURE, TMP_PUSH, REMOTE_FILE);
  });

  it("renders dimensionless SVG badges at a uniform ~20px height, wraps onto ≥2 rows, and does not overflow", async () => {
    // Launch with the VIEW-intent deep link. A Fabric/bridgeless launch can
    // intermittently hit a `ReactContext is null!` idling-resource race; if the
    // first launch fails to surface the viewer, relaunch once (the JS bundle is
    // already cached so the retry connects cleanly).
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
      console.log("[badge-rendering] first launch raced, retrying:", e.message);
      await launchAndWait();
    }

    // Give the badge XML fetches (fetchText → svgAspectRatio) a moment to
    // resolve so SvgXml mounts at its final 20px×(20*ratio) box.
    await waitFor(element(by.id("markdown-html-image-0")))
      .toBeVisible()
      .withTimeout(SCREEN_TIMEOUT);

    const viewerFrame = await readViewerFrame();
    const frames = await readBadgeFrames();
    // eslint-disable-next-line no-console
    console.log(
      "[badge-rendering] viewer:",
      JSON.stringify(viewerFrame),
      "frames:",
      JSON.stringify(frames, null, 2),
    );

    // 1) We resolved a meaningful number of badges.
    jestExpect(frames.length).toBeGreaterThanOrEqual(4);

    // 2) Uniform, small height (NOT the old ~150px box).
    const heights = frames.map((f) => f.h);
    const maxH = Math.max(...heights);
    const minH = Math.min(...heights);
    // eslint-disable-next-line no-console
    console.log("[badge-rendering] heights:", heights, { minH, maxH });
    jestExpect(maxH).toBeLessThanOrEqual(MAX_BADGE_HEIGHT);
    jestExpect(maxH - minH).toBeLessThanOrEqual(UNIFORM_SPREAD_TOL);

    // Cluster frames into row bands by y.
    const byY = [...frames].sort((a, b) => a.y - b.y);
    const bands = [];
    for (const f of byY) {
      const last = bands[bands.length - 1];
      if (last && Math.abs(f.y - last.y) <= ROW_BAND) last.items.push(f);
      else bands.push({ y: f.y, items: [f] });
    }
    bands.forEach((b) => b.items.sort((a, c) => a.x - c.x));
    const bandSummary = bands.map((b) => ({ y: b.y, count: b.items.length }));
    // eslint-disable-next-line no-console
    console.log("[badge-rendering] row bands:", JSON.stringify(bandSummary));

    // 3) REAL WRAPPING: badges span ≥2 distinct y row-bands. The OLD single-row
    //    overflow bug produces exactly ONE band → this fails it.
    jestExpect(bands.length).toBeGreaterThanOrEqual(2);

    // 3a) TIGHT VERTICAL PITCH (Problem 1b regression lock): consecutive wrapped
    //     rows must sit CLOSE together (~20px badge + small rowGap). The old bug
    //     left each badge box measuring its SVG's intrinsic ~150px height, so the
    //     wrapped rows were ~160px apart and overlapped underlying content. The
    //     fix clamps each row item to 20px (+overflow:hidden), collapsing the
    //     pitch to ~24-30px. Bound consecutive band y-gaps to MAX_ROW_PITCH; this
    //     fails the ~160px regression but leaves comfortable slack for the real
    //     20px+rowGap layout so it does not become flaky.
    const bandYs = bands.map((b) => b.y);
    const rowPitches = bandYs.slice(1).map((y, i) => y - bandYs[i]);
    // eslint-disable-next-line no-console
    console.log("[badge-rendering] row pitches:", rowPitches);
    const MAX_ROW_PITCH = 40; // px — far below the old ~160px; above 20+rowGap
    rowPitches.forEach((pitch) =>
      jestExpect(pitch).toBeLessThanOrEqual(MAX_ROW_PITCH),
    );

    // 3b) The badges are laid out left-to-right within rows (not a vertical
    //     stack): at least one band holds ≥2 side-by-side badges with strictly
    //     increasing x. This rejects a 1-per-row full-width-box regression.
    const widestBand = bands.reduce((a, b) =>
      b.items.length > a.items.length ? b : a,
    );
    jestExpect(widestBand.items.length).toBeGreaterThanOrEqual(2);
    const xs = widestBand.items.map((f) => f.x);
    const strictlyIncreasing = xs.every((x, i) => i === 0 || x > xs[i - 1]);
    // eslint-disable-next-line no-console
    console.log("[badge-rendering] widest-band xs:", xs);
    jestExpect(strictlyIncreasing).toBe(true);

    // 4) NO OVERFLOW: every badge's right edge (x+width) stays within the
    //    content column (viewer width minus horizontal padding). The OLD bug let
    //    badges run off the right edge → this fails it.
    const contentRight =
      viewerFrame.x + viewerFrame.width - CONTENT_PADDING + OVERFLOW_TOL;
    const rightEdges = frames.map((f) => ({
      index: f.index,
      right: f.x + f.w,
    }));
    const overflowing = rightEdges.filter((r) => r.right > contentRight);
    // eslint-disable-next-line no-console
    console.log(
      "[badge-rendering] contentRight:",
      contentRight,
      "rightEdges:",
      rightEdges,
    );
    jestExpect(overflowing).toEqual([]);

    // 5) NO OVERLAP: no two badge rectangles intersect (the reported symptom was
    //    badges "stacked on top of one another").
    const overlaps = findOverlappingPairs(frames);
    // eslint-disable-next-line no-console
    console.log(
      "[badge-rendering] overlapping pairs:",
      JSON.stringify(overlaps),
    );
    jestExpect(overlaps).toEqual([]);
  });
});

// Heading-with-inline-badges (the `## Contributors […]` path). This is a
// SEPARATE render path from the paragraph badge run above: the badges are inline
// children of an H2 heading routed through `makeHeadingRule`. Before the fix the
// heading `<View>` had no flexDirection/flexWrap, so on native the inline badges
// crammed onto one line and overflowed off-screen (no wrap, overlapping). This
// suite locks that path: it would PASS with the old paragraph-only fix in place
// (closing the false-positive gap where the heading path was never exercised).
describe("Heading Badge Row Rendering (native)", () => {
  beforeAll(() => {
    pushFixtureToAppSandbox(
      HEADING_LOCAL_FIXTURE,
      HEADING_TMP_PUSH,
      HEADING_REMOTE_FILE,
    );
  });

  it("renders inline-badge HEADING badges at uniform ~20px height, wraps onto ≥2 rows, no overflow, no overlap", async () => {
    const launchAndWait = async () => {
      await device.launchApp({ newInstance: true, url: HEADING_FILE_URL });
      await waitFor(element(by.id("markdown-viewer")))
        .toBeVisible()
        .withTimeout(SCREEN_TIMEOUT);
    };
    try {
      await launchAndWait();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.log(
        "[heading-badge-rendering] first launch raced, retrying:",
        e.message,
      );
      await launchAndWait();
    }

    await waitFor(element(by.id("markdown-html-image-0")))
      .toBeVisible()
      .withTimeout(SCREEN_TIMEOUT);

    const viewerFrame = await readViewerFrame();
    const frames = await readBadgeFrames();
    // eslint-disable-next-line no-console
    console.log(
      "[heading-badge-rendering] viewer:",
      JSON.stringify(viewerFrame),
      "frames:",
      JSON.stringify(frames, null, 2),
    );

    // 1) A meaningful number of heading badges resolved.
    jestExpect(frames.length).toBeGreaterThanOrEqual(4);

    // 2) Uniform, small height (NOT the old ~150px intrinsic-SVG box).
    const heights = frames.map((f) => f.h);
    const maxH = Math.max(...heights);
    const minH = Math.min(...heights);
    // eslint-disable-next-line no-console
    console.log("[heading-badge-rendering] heights:", heights, { minH, maxH });
    jestExpect(maxH).toBeLessThanOrEqual(MAX_BADGE_HEIGHT);
    jestExpect(maxH - minH).toBeLessThanOrEqual(UNIFORM_SPREAD_TOL);

    // Cluster into y row bands.
    const byY = [...frames].sort((a, b) => a.y - b.y);
    const bands = [];
    for (const f of byY) {
      const last = bands[bands.length - 1];
      if (last && Math.abs(f.y - last.y) <= ROW_BAND) last.items.push(f);
      else bands.push({ y: f.y, items: [f] });
    }
    bands.forEach((b) => b.items.sort((a, c) => a.x - c.x));
    // eslint-disable-next-line no-console
    console.log(
      "[heading-badge-rendering] row bands:",
      JSON.stringify(bands.map((b) => ({ y: b.y, count: b.items.length }))),
    );

    // 3) REAL WRAPPING: ≥2 distinct y bands. The old single-overflowing-row
    //    heading bug produces ONE band → fails here.
    jestExpect(bands.length).toBeGreaterThanOrEqual(2);

    // 3a) Tight vertical pitch (no ~150px boxes).
    const bandYs = bands.map((b) => b.y);
    const rowPitches = bandYs.slice(1).map((y, i) => y - bandYs[i]);
    // eslint-disable-next-line no-console
    console.log("[heading-badge-rendering] row pitches:", rowPitches);
    const MAX_ROW_PITCH = 40;
    rowPitches.forEach((pitch) =>
      jestExpect(pitch).toBeLessThanOrEqual(MAX_ROW_PITCH),
    );

    // 3b) Side-by-side within a row (not a 1-per-row vertical stack).
    const widestBand = bands.reduce((a, b) =>
      b.items.length > a.items.length ? b : a,
    );
    jestExpect(widestBand.items.length).toBeGreaterThanOrEqual(2);
    const xs = widestBand.items.map((f) => f.x);
    const strictlyIncreasing = xs.every((x, i) => i === 0 || x > xs[i - 1]);
    // eslint-disable-next-line no-console
    console.log("[heading-badge-rendering] widest-band xs:", xs);
    jestExpect(strictlyIncreasing).toBe(true);

    // 4) NO OVERFLOW past the content column.
    const contentRight =
      viewerFrame.x + viewerFrame.width - CONTENT_PADDING + OVERFLOW_TOL;
    const overflowing = frames
      .map((f) => ({ index: f.index, right: f.x + f.w }))
      .filter((r) => r.right > contentRight);
    // eslint-disable-next-line no-console
    console.log(
      "[heading-badge-rendering] contentRight:",
      contentRight,
      "overflowing:",
      JSON.stringify(overflowing),
    );
    jestExpect(overflowing).toEqual([]);

    // 5) NO OVERLAP: no two heading badges intersect.
    const overlaps = findOverlappingPairs(frames);
    // eslint-disable-next-line no-console
    console.log(
      "[heading-badge-rendering] overlapping pairs:",
      JSON.stringify(overlaps),
    );
    jestExpect(overlaps).toEqual([]);
  });
});
