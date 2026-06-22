import path from "node:path";
import { test, expect, type Page, type ConsoleMessage } from "@playwright/test";

/**
 * Web (RN-web / Expo) end-to-end smoke + interaction suite.
 *
 * Verifies the browser build of the Markdown viewer that was just made
 * web-compatible. Runs against the live Expo web dev server on :8084
 * (see playwright.config.ts). RN-web renders `testID` as the `data-testid`
 * DOM attribute, so we key off `[data-testid="..."]` plus accessible text.
 *
 * The web document picker (DocumentPickerDataSource.web.ts) creates a transient
 * `<input type="file">`, appends it to <body>, and calls `.click()`. That click
 * surfaces in Playwright as a `filechooser` event, which we intercept to feed
 * the `test.md` fixture without touching a native OS dialog.
 */

const FIXTURE = path.resolve(__dirname, "..", "test.md");

// Stable strings present in test.md (headings rendered as plain text on web).
const PICKER_TEXT = "Select Markdown File";

/** Attach pageerror + console-error capture. Returns a getter for collected errors. */
function captureErrors(page: Page): () => string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on("console", (msg: ConsoleMessage) => {
    if (msg.type() === "error") {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  return () => errors;
}

/**
 * Open the picker and supply the fixture file via the filechooser the RN web
 * picker triggers. Returns once the viewer has rendered.
 */
async function openFixture(page: Page): Promise<void> {
  const selectBtn = page.locator('[data-testid="app-select-file-btn"]');
  await expect(selectBtn).toBeVisible();

  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    selectBtn.click(),
  ]);
  await chooser.setFiles(FIXTURE);

  await expect(page.locator('[data-testid="markdown-viewer"]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("app boots without page errors or uncaught console errors", async ({
  page,
}) => {
  const getErrors = captureErrors(page);
  // Reload under capture so we catch load-time errors (regression guard for the
  // old `Cannot read properties of undefined (reading 'copyAsync')` crash).
  await page.reload();
  await expect(page.locator('[data-testid="app-root"]')).toBeVisible();
  await page.waitForTimeout(500);

  expect(getErrors(), getErrors().join("\n")).toEqual([]);
});

test("picker screen shows the Select Markdown File control", async ({
  page,
}) => {
  const selectBtn = page.locator('[data-testid="app-select-file-btn"]');
  await expect(selectBtn).toBeVisible();
  await expect(selectBtn).toContainText(PICKER_TEXT);
});

test("selecting test.md navigates to the viewer and renders content", async ({
  page,
}) => {
  const getErrors = captureErrors(page);

  await openFixture(page);

  const viewer = page.locator('[data-testid="markdown-viewer"]');
  // Headings / text from test.md.
  await expect(viewer).toContainText("Mermaid Diagram");
  await expect(viewer).toContainText("Features");
  await expect(viewer).toContainText("HTML Rendering");

  // No errors surfaced during the open + render.
  expect(getErrors(), getErrors().join("\n")).toEqual([]);
});

test("mermaid diagram renders via DOM", async ({ page }) => {
  await openFixture(page);

  // MermaidDiagram.web renders an <svg> produced by mermaid into the DOM.
  // mermaid assigns ids prefixed with "mermaid" and emits an <svg> element.
  const mermaidSvg = page
    .locator('[data-testid="markdown-viewer"] svg')
    .first();
  await expect(mermaidSvg).toBeVisible({ timeout: 20_000 });
});

test("theme toggle changes the theme (background changes)", async ({
  page,
}) => {
  const root = page.locator('[data-testid="app-root"]');
  await expect(root).toBeVisible();

  const toggle = page.locator('[data-testid="theme-toggle"]');
  await expect(toggle).toBeVisible();

  const bgOf = () =>
    root.evaluate((el) => getComputedStyle(el).backgroundColor);

  const initial = await bgOf();

  // Cycle theme (auto -> dark -> light ...). Click until the background changes
  // (the auto resolution may already match the current scheme, so up to 2 clicks).
  let changed = false;
  for (let i = 0; i < 2 && !changed; i += 1) {
    await toggle.click();
    await page.waitForTimeout(300);
    changed = (await bgOf()) !== initial;
  }

  expect(changed, "root background should change after toggling theme").toBe(
    true,
  );
});

test("full-width banner link wrapper spans the content column (regression)", async ({
  page,
}) => {
  // Regression lock for the zero-width banner bug: a linked full-width raster
  // banner (`<a href><img>`, no dims) must render its `role="link"` wrapper at
  // ~full content-column width instead of collapsing to ~0 (the shrink-wrapped
  // ancestor chain bug). We assert on the WRAPPER box width (web `width:100%`),
  // NOT on the remote image bytes loading, so the check is network-independent
  // and non-flaky.
  await openFixture(page);
  const viewer = page.locator('[data-testid="markdown-viewer"]');
  await expect(viewer).toBeVisible();

  // Find the link wrapper whose anchored target is the banner href and which
  // contains the banner image (alt="Full-width banner"). RN-web renders the
  // Pressable as a `role="link"` element and the alt onto the image node.
  const result = await viewer.evaluate((root) => {
    const viewerWidth = (root as HTMLElement).getBoundingClientRect().width;
    // The banner image carries alt="Full-width banner" (RN <Image> →
    // aria-label / alt, or background-image with an a11y label). Walk up from
    // any node referencing that label to the nearest role="link" ancestor.
    const all = Array.from(root.querySelectorAll<HTMLElement>("*"));
    const imgish = all.find(
      (el) =>
        el.getAttribute("alt") === "Full-width banner" ||
        el.getAttribute("aria-label") === "Full-width banner",
    );
    let node: HTMLElement | null = imgish ?? null;
    let link: HTMLElement | null = null;
    while (node && node !== root) {
      if (node.getAttribute("role") === "link") {
        link = node;
        break;
      }
      node = node.parentElement;
    }
    return {
      viewerWidth,
      linkFound: !!link,
      linkWidth: link ? link.getBoundingClientRect().width : 0,
    };
  });

  expect(result.linkFound, "banner link wrapper should exist").toBe(true);
  // Wrapper should occupy most of the content column (allow padding/margins),
  // i.e. clearly non-zero and near full width — not the ~0 collapse of the bug.
  expect(
    result.linkWidth,
    `banner link width ${result.linkWidth} vs viewer ${result.viewerWidth}`,
  ).toBeGreaterThan(result.viewerWidth * 0.5);
});

test("blank-line-split <details> nests its body inside the collapsible (not a sibling below)", async ({
  page,
}) => {
  // Regression lock for the markdown-it HTML-block split bug: a `<details>` with
  // a `<summary>` followed by a blank line then body content tokenizes as THREE
  // flat siblings (details-open html_block / body blocks / details-close
  // html_block). Without re-association the body renders BELOW the collapsible
  // instead of inside it. test.md (lines 29-35) has exactly this shape with a
  // body anchor: <a href="https://example.com">link</a>.
  await openFixture(page);
  const viewer = page.locator('[data-testid="markdown-viewer"]');
  await expect(viewer).toBeVisible();

  // First collapsible wrapper + its summary header.
  const details = viewer.locator('[data-testid="markdown-details-0"]');
  await expect(details).toBeVisible();
  const summary = viewer.locator('[data-testid="markdown-summary-0"]');
  await expect(summary).toBeVisible();

  // Default-closed: body link not yet mounted.
  // Expand so the body renders, then assert STRUCTURAL containment.
  await summary.click();

  const nested = await details.evaluate((wrapper) => {
    // Find an anchor (role="link" on RN-web) whose text is the body link, and
    // confirm it is a DOM DESCENDANT of the details wrapper — i.e. the body was
    // re-parented INTO the collapsible, not left as a sibling below it.
    const links = Array.from(
      wrapper.querySelectorAll<HTMLElement>('[role="link"], a'),
    );
    const bodyLink = links.find((el) =>
      (el.textContent ?? "").trim().toLowerCase().includes("link"),
    );
    return {
      summaryStillVisible: !!wrapper.querySelector(
        '[data-testid="markdown-summary-0"]',
      ),
      bodyLinkInside: !!bodyLink,
    };
  });

  expect(
    nested.summaryStillVisible,
    "summary header stays in the wrapper",
  ).toBe(true);
  expect(
    nested.bodyLinkInside,
    "body anchor must be a descendant of the collapsible, not a sibling below it",
  ).toBe(true);
});

test("browser Back returns from viewer to picker", async ({ page }) => {
  await openFixture(page);
  await expect(page.locator('[data-testid="markdown-viewer"]')).toBeVisible();

  await page.goBack();

  const selectBtn = page.locator('[data-testid="app-select-file-btn"]');
  await expect(selectBtn).toBeVisible();
  await expect(selectBtn).toContainText(PICKER_TEXT);
});
