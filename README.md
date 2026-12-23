<p align="center"><img src="https://github.com/Spectralon/Markdown/blob/master/assets/icon-512-rounded.png" height="150"></p>

<h1 align="center">Markdown Reader - React Native Markdown Viewer</h1>

A cross-platform mobile application built with Expo/React Native for viewing Markdown files on Android devices. The app supports opening local `.md` files via the system file picker or deep links (e.g., when tapping a Markdown file from another app). It features dark/light mode theming, syntax-highlighted code blocks, GitHub-style Mermaid diagram rendering, LaTeX math formula rendering (block + inline, offline native SVG), native raw/inline HTML rendering (sanitized GitHub-style HTML mapped to real RN components — not a generic WebView — including `<details>` collapsibles and inline `<svg>`), and persistent theme preferences.

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Mermaid Diagrams](#mermaid-diagrams)
- [LaTeX Formulas](#latex-formulas)
- [HTML Rendering](#html-rendering)
- [Emoji Shortcodes](#emoji-shortcodes)
- [Virtualized Rendering](#virtualized-rendering)
- [Pinch Zoom](#pinch-zoom)
- [Dependencies](#dependencies)
- [System Requirements](#system-requirements)
- [Getting Started](#getting-started)
  - [Cloning the Repository](#cloning-the-repository)
  - [Installing Dependencies](#installing-dependencies)
  - [Running the App](#running-the-app)
  - [Building for Debug/Release](#building-for-debugrelease)
  - [Environment Variables](#environment-variables)
- [Testing](#testing)
  - [Unit Tests](#unit-tests-jest--swc)
- [Testing with Detox (E2E)](#testing-with-detox-e2e)
  - [Prerequisites](#prerequisites)
  - [Running Tests](#running-tests)
  - [Test Suites](#test-suites)
  - [Architecture Notes](#architecture-notes)
  - [Writing Tests](#writing-tests)
  - [Debugging Failed Tests](#debugging-failed-tests)
- [Adding New Functionality](#adding-new-functionality)
  - [Where Things Go (Layered Architecture)](#where-things-go-layered-architecture)
  - [Adding a New Component](#adding-a-new-component)
  - [Adding a New Use Case](#adding-a-new-use-case)
  - [Adding a New Dependency](#adding-a-new-dependency)
  - [Adding New Screens/Routes](#adding-new-screensroutes)
  - [Modifying Android-Specific Code](#modifying-android-specific-code)
- [Project Configuration](#project-configuration)

## Features

- Open and view Markdown files from local storage via file picker or deep links
- Support for deep links (open `.md` files directly from file managers, email, messaging apps)
- Syntax-highlighted code blocks using Prism.js themes
- GitHub-style Mermaid diagram rendering: fenced ` ```mermaid ` blocks render as actual diagrams (theme-aware light/dark), fully offline via a bundled `mermaid` build, with graceful fallback to the raw code + error message on parse failure
- LaTeX math formula rendering: block math `$$…$$` / `\[…\]` renders as centered, horizontally scrollable native SVG vectors; inline math `$…$` / `\(…\)` flows inline with text in wrapping paragraphs, headings and list items — fully offline via the bundled `mathjax-full` engine (TeX input → SVG output, no font files), theme-aware (light/dark), with graceful fallback to the raw LaTeX source + error message on parse failure
- Native raw/inline HTML rendering: GitHub-style HTML in markdown (e.g. `<p align>`, `<br>`, `<b>/<i>/<code>/<sub>/<sup>/<span>`, `<a href>`, `<img>`, `<h1..h6>`, lists, `<details>`/`<summary>` collapsibles, and inline `<svg>`) is parsed, sanitized, and mapped to real React Native components (theme-aware) instead of showing as literal tags — so patterns like `### Flowchart [ <a>docs</a> - <a>live editor</a> ]` render with working tappable anchors. Images and badges load reliably (SVG via `react-native-svg`, raster with a visible error placeholder instead of an endless spinner), shields.io/GitHub badges are tappable, and `<details>`/`<summary>` is a real collapsible with the summary acting as the clickable header
- GitHub-style `:emoji:` shortcodes (e.g. `:trophy:` → 🏆, `:rocket:` → 🚀) are replaced with their Unicode emoji in rendered text, while code blocks and URLs are left untouched
- **Virtualized document rendering**: the document is split into top-level segments by a pure domain splitter (CommonMark structures — fences, lists, blockquotes, `<details>`, tables, setext headings, multi-paragraph `$$` math runs — are never cut) and rendered as a memoized `FlatList`, so only the window around the viewport is mounted; large documents (200 KB+ samples with ~200 native SVG formulas) scroll smoothly instead of mounting the whole tree up front
- Two-finger pinch zoom on the document: pinch = focal zoom around the pinch centroid (scale clamped to 1–4×, the zoomed canvas always covers the viewport horizontally — no edge escape), two-finger pan while not zoomed / one-finger pan while zoomed = move the canvas (bounded; document scrolling off while zoomed, untouched at identity), double-tap = animate back to identity
- Render loading indicator (reacts to virtualization): a small top-left spinner (never blocks gestures) shows while ANY render unit is pending — newly mounted FlatList segments (until mounted AND laid out), staggered LaTeX formula mounts, and mermaid WebViews (until loaded) — and disappears when everything settles; scrolling into new regions flashes it on/off as new parts mount and settle
- In-document anchor links: tapping a Table-of-Contents link such as `[Features](#features)` scrolls the view to the matching heading (GitHub-style slugs); external `http(s)`/`mailto` links still open in the browser
- Dark/Light/Auto theme mode with persistent preferences via AsyncStorage
- Responsive layout that adapts to different screen sizes and orientations
- Automatic portrait/landscape rotation driven by the device sensors (gyroscope/accelerometer), honoring the system auto-rotate toggle; the layout uses safe-area insets on all edges so content clears side display cutouts and the navigation bar in landscape. On an orientation change the reader resets to the TOP of the document (deterministic, loop-free): with dynamic item heights and no `getItemLayout`, VirtualizedList cannot map the old scroll position onto re-laid-out content, and every position-preservation scheme tried (pixel ratio, debounced / two-pass segment-index anchors) kept landing in the wrong place while formula-dense regions re-virtualized for seconds. Losing the reading position on rotation is the accepted trade; the top region is the empirically stable cold-mount state
- Error handling with user-friendly error messages and retry option
- Deep history support (app correctly handles cold starts and hot starts from file intents)
- Loading screen shown on launch while probing for a pending file intent and while reading a file, so the "Select Markdown File" button never flashes before content resolves on a cold start

## Architecture

The app is organized into four layers with a strict, one-directional dependency rule: **presentation → app → domain ← data**. The inner `domain` layer is pure TypeScript and never imports React, React Native, or Expo; all platform/native access is isolated in `data`, wired together by a manual dependency-injection container in `app`.

```mermaid
flowchart TD
  P[Presentation - screens, components, hooks, Zustand state] --> A[App - composition root, DI container]
  A --> D[Domain - entities, value objects, services, use-cases, repository ports]
  DATA[Data - repository implementations, native/Expo data sources] --> D
  A --> DATA
```

| Layer        | Path               | Responsibility                                                                                           | May import                          |
| ------------ | ------------------ | -------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Domain       | `src/domain`       | Entities, value objects, pure services (slugify, theme resolution), repository **interfaces**, use-cases | Nothing platform-specific (pure TS) |
| Data         | `src/data`         | Implementations of the domain repository ports using native modules + Expo APIs                          | Domain, React Native, Expo          |
| Presentation | `src/presentation` | Screens, render-only components, hooks, and the consolidated Zustand state                               | Domain (types), App (container)     |
| App          | `src/app`          | Thin `App.tsx` composition root + `container.ts` DI wiring                                               | All layers                          |

Key principles applied: **SRP** (each store/component/use-case has one reason to change), **DIP** (presentation depends on use-cases, which depend on repository interfaces, not concrete native code), **DRY** (single source of truth for theme state, and one definition each of `slugify`/`extractText`/color palettes), and **Information Expert** (the domain owns the theme cycle order and heading-slug rules).

Imports use the `@/*` path alias (mapped to `src/*` in [`tsconfig.json`](tsconfig.json)). Metro resolves this automatically via `babel-preset-expo`.

## Project Structure

```
Markdown/
├── index.ts                         # Expo entry file (registerRootComponent -> src/app/App)
├── app.json                         # Expo configuration (app name, version, icons, plugins)
├── metro.config.js                  # Metro bundler configuration with polyfills
├── package.json                     # Project dependencies and scripts
├── tsconfig.json                    # TypeScript configuration (@/* -> src/* path alias)
├── jest.config.js                   # Jest config for Detox E2E tests
├── jest.unit.config.js              # Jest config for unit tests (@swc/jest, src/**)
│
├── assets/                          # Static assets (icons, images)
│   ├── icon.png
│   ├── favicon.png
│   ├── android-icon-foreground.png
│   ├── android-icon-background.png
│   ├── android-icon-monochrome.png
│   ├── SunIcon.png                  # Theme toggle light mode icon
│   └── MoonIcon.png                 # Theme toggle dark mode icon
│
├── src/                             # Application source (layered architecture)
│   │
│   ├── domain/                      # Pure business logic (no React/RN/Expo imports)
│   │   ├── entities/                # MarkdownDocument, OpenFileRequest
│   │   ├── value-objects/           # ThemeMode (+ nextMode), HeadingSlug (slugify)
│   │   ├── services/                # themeResolution, markdownAst (extractText), mermaid (+ mermaid.test.ts), latex (+ latex.test.ts), markdownSegments (virtualized-rendering splitter + heading anchor map, + markdownSegments.test.ts)
│   │   │   ├── html/                # parseHtmlToNodes, sanitize, attr/href/src/svg/isSvgUrl/githubRawUrl helpers (+ *.test.ts)
│   │   │   ├── emoji.ts             # :shortcode: → Unicode emoji (replaceEmojiShortcodes) (+ emoji.test.ts)
│   │   │   ├── latex.ts             # LaTeX math: markdown-it block/inline rules + mathjax-full TeX→SVG rendering (+ latex.test.ts)
│   │   │   └── zoom.ts              # pinch-zoom domain math: clampScale, focalZoomUpdate, boundedTranslate, resetTransform (+ zoom.test.ts)
│   │   ├── repositories/            # Repository interfaces (ports): MarkdownRepository, ThemeRepository
│   │   └── usecases/                # LoadMarkdown, ResolveInitialIntent, ToggleTheme, LoadTheme
│   │
│   ├── data/                        # Port implementations (native/Expo adapters)
│   │   ├── markdown/                # MarkdownRepositoryImpl + Intent/FileSystem/DocumentPicker/Linking sources
│   │   └── theme/                   # AsyncStorageThemeRepository (theme persistence)
│   │
│   ├── presentation/                # UI layer
│   │   ├── screens/                 # ViewerScreen, ErrorScreen, PickerScreen
│   │   ├── components/              # ThemeToggle, LoadingScreen, ZoomableView (pinch-zoom wrapper), markdown/ (MarkdownViewer (FlatList virtualized viewer), MarkdownSegment (one memoized segment = one FlatList item), segmentRenderRules (per-segment render-rule factory), MermaidDiagram, LatexFormula, renderLoadRegistry (+ .test.ts), mermaidSource.generated.ts, html/: HtmlRenderer, Collapsible, MarkdownImage, HtmlImage, HtmlSvg)
│   │   ├── hooks/                   # useTheme, useFileIntents, useBackToPickerHandler, usePickFile
│   │   ├── state/                   # Zustand stores: markdownStore, themeStore (delegate I/O to use-cases)
│   │   └── theme/                   # palettes.ts (dark/light color schemes)
│   │
│   └── app/                         # Composition root
│       ├── App.tsx                  # Thin root: hydrate theme, mount hooks, route by state
│       └── container.ts             # Manual DI: wires repositories into use-cases
│
├── plugins/                         # Expo config plugins
│   └── withMarkdownIntent.ts        # Custom plugin for Android Intent/MIME type configuration
│
├── scripts/                         # Build/codegen scripts
│   └── inline-mermaid.mjs           # Inlines mermaid's dist bundle into mermaidSource.generated.ts (npm run inline:mermaid)
│
├── test-support/                    # Jest test stubs/helpers
│   └── mermaidSourceStub.ts         # Lightweight stub for the ~3.27MB generated mermaid source in tests
│
├── android/                         # Native Android project (generated by Expo prebuild)
│   ├── app/
│   │   ├── build.gradle             # Android build configuration
│   │   └── src/main/
│   │       ├── AndroidManifest.xml  # Android manifest (with Markdown intent filters)
│   │       └── java/ru/specter/markdown/
│   │           ├── MainApplication.kt    # Application with Detox detection
│   │           ├── MainActivity.kt       # Activity with deep link handling
│   │           ├── IntentModule.kt       # Native module for file intent processing
│   │           └── IntentPackage.kt      # React Native package registration
│   └── ...
│
└── detox/                           # Detox E2E testing configuration
    ├── e2e/
    │   ├── init.test.js                 # Basic app initialization tests
    │   ├── markdown-file-open.test.js   # File picker, deep link, and loading screen tests (13 tests)
    │   ├── theme-toggle.test.js         # Theme toggle tests (4 tests)
    │   ├── orientation.test.js          # Auto-rotate tests (4 tests)
    │   ├── back-button.test.js          # Hardware Back button tests (2 tests)
    │   ├── jest.config.js               # Jest configuration for Detox tests
    │   ├── setup.js                     # Pre-test initialization
    │   └── custom-test-environment.js   # Custom Jest environment
    ├── detox.config.js                  # Detox configuration (devices, build settings)
    └── runners/jest/                    # Detox test runner utilities
        ├── runner.js                    # beforeEach/afterEach hooks for tests
        ├── globalSetup.js               # Detox environment setup
        ├── globalTeardown.js            # Detox cleanup
        └── custom-test-environment.js   # Test environment wrapper
```

> **Note**: Unit tests are co-located with the code they cover as `*.test.ts` files under `src/` (in `src/domain/` plus the pure presentation-level `renderLoadRegistry`).

## Mermaid Diagrams

Fenced ` ```mermaid ` code blocks render as live diagrams instead of plain syntax-highlighted code; every other language still goes through Prism as before. Fence interception lives in the per-segment rule factory [`segmentRenderRules.tsx`](src/presentation/components/markdown/segmentRenderRules.tsx) (`fenceRule`), and each mermaid block renders in its own WebView via [`MermaidDiagram.tsx`](src/presentation/components/markdown/MermaidDiagram.tsx) (testIDs `mermaid-diagram-<index>`, error fallback `mermaid-error-<index>`; `<index>` is LOCAL to the segment — see [Virtualized Rendering](#virtualized-rendering)). Off-window segments unmount, so a diagram scrolled far out of the window reloads its WebView when it scrolls back in (accepted tradeoff, limitations above).

The pure, platform-free helpers — `isMermaidFence`, `getMermaidTheme` (maps the resolved app theme → mermaid's `dark`/`default`), and `buildMermaidHtml` (escaped HTML, injection-safe) — live in [`mermaid.ts`](src/domain/services/mermaid.ts) and are unit-tested in [`mermaid.test.ts`](src/domain/services/mermaid.test.ts). Parse errors don't crash: the block falls back to the raw code plus the error message.

Rendering is fully **offline and deterministic**. [`react-native-webview`](https://github.com/react-native-webview/react-native-webview) hosts a [`mermaid`](https://mermaid.js.org/) build whose `dist/mermaid.min.js` is inlined at build time into [`mermaidSource.generated.ts`](src/presentation/components/markdown/mermaidSource.generated.ts) (~3.27 MB, committed) by [`scripts/inline-mermaid.mjs`](scripts/inline-mermaid.mjs). Regenerate it with:

```bash
npm run inline:mermaid
```

> **Tradeoff**: the inlined source adds ~3.27 MB to the JS bundle (the Android Hermes bundle is ~8.8 MB). In tests the generated file is swapped for the lightweight [`test-support/mermaidSourceStub.ts`](test-support/mermaidSourceStub.ts). Only mermaid's prebuilt `dist` bundle is consumed/inlined — `mermaid` is never imported into the React Native module graph.

## LaTeX Formulas

LaTeX math renders as **native SVG vectors** — no WebView, no font files, fully offline. Block math is centered and horizontally scrollable when wider than the screen; inline math flows with the surrounding text in wrapping paragraphs, headings, bullet/ordered list items and blockquotes.

| Syntax             | Example                        | Renders                                            |
| ------------------ | ------------------------------ | -------------------------------------------------- |
| `$$…$$` (block)    | `$$\int_0^\infty e^{-x^2}dx$$` | Centered display formula (own line, scrollable)    |
| `\[…\]` (block)    | `\[\sum_{i=1}^n i\]`           | Same as `$$…$$`                                    |
| `$…$` (inline)     | `Euler's identity: $e^{i\pi}+1=0$` | Formula inline with text                      |
| `\(…\)` (inline)   | `\(a+b\)`                      | Same as `$…$`                                      |

**How it works**: parsing is a small own markdown-it plugin in [`latex.ts`](src/domain/services/latex.ts) (pure domain code — no React/RN): a core rule registered *before* the built-in `inline` rule splits paragraph bodies into `math_block` tokens around `$$…$$` / `\[…\]` (remaining text keeps normal paragraph handling), and an inline rule registered *before* `escape` emits `math_inline` tokens for `$…$` / `\(…\)` (before-escape is required — markdown-it's escape rule consumes `\(` as a literal paren; `$` escapes (`\$`) and backtick code spans are still consumed as before, and the rule runs before emphasis so `$a_b_c$` is not eaten by `_` emphasis). Rendering uses [`mathjax-full`](https://www.mathjax.org/) (TeX input → SVG output, pure JS, exact pin `3.2.2`) through its low-level SSR API (`liteAdaptor` — no DOM, no fonts: glyph outlines are embedded as `<path>` data in `<defs>` + `<use xlink:href>`), rendered natively via `react-native-svg`'s `SvgXml` in [`LatexFormula.tsx`](src/presentation/components/markdown/LatexFormula.tsx). The math strokes/fills with `currentColor`, which resolves from the theme text colour passed as the Svg `color` prop — formulas are theme-aware without re-rendering the SVG. Sizing: MathJax's **natural** size (the `viewBox` is in 1000-units-per-em space, so `natural = viewBox / 1000 × bodyFontSize` per axis), **capped** per mode (inline 1.7×, display 2.4× of the 16px body font size — a cap, not a fixed height) and, in block mode, **shrunk uniformly to fit** the measured column width (the wrapper's `onLayout` feeds `computeFormulaSize`'s `maxWidth`; the horizontal ScrollView stays only as a safety net). The old fixed-height × aspect model blew short formulas up ~2× and pushed wide ones past the column edge (device-reported "масштаб кривой", fixed 2026-12-23). The engine is required lazily (first formula render), so formula-free documents pay nothing.

**Delimiter rules** (unit-tested in [`latex.test.ts`](src/domain/services/latex.test.ts)): an opening `$` must not be followed by whitespace or `$` (pandoc semantics — an opening digit IS allowed: `$0 \le x \le l_0 + l$` is real math; currency prose stays literal via the CLOSING guard), and a closing `$` must not be preceded by whitespace or followed by a digit (`$5 and $10` and `$x$5` stay literal); `$$` runs never produce inline math; unterminated `$…` stays literal text. `\$` escapes and `` `$x$` `` code spans are never math. Block delimiters may span lines and may also sit on their OWN paragraphs (the `$$` / formula / `$$` style common in real documents — the intermediate paragraphs are joined with newlines into one formula; merging only happens inside a single container, and empty runs stay literal). Escaped `\$\$` / `\\[` are not delimiters; empty formulas (`$$$$`) are not math.

**Inline-math flow approximation**: RN `<Text>` cannot host native SVG views, so a formula can never wrap mid-sentence like on the web. Paragraphs and list items containing inline math render their children into a wrapping flex row where each formula is GROUPED with the following text chunk into one shrinkable inner row (`_mathGroup`): the text continues on the formula's line and wraps at the right edge. Without the grouping, flex's atomic-rectangle items pushed a long text chunk wholly onto the next line (formula alone on a line — device-reported "переносы после формул"). Table cells without a math row still stack (documented limitation).

**Errors never crash**: TeX parse failures (e.g. `\frac{1}`) come back as a short message (MathJax marks them with `data-mjx-error`) and render a mermaid-style fallback — the raw LaTeX source in code-styled `Text` plus the error message (testID `latex-error-<index>`).

**testIDs** (additive): `latex-block-<index>` (block wrapper), `latex-inline-<index>` (inline wrapper), `latex-error-<index>` (error fallback), indices from a per-SEGMENT counter mirroring the mermaid one (see [Virtualized Rendering](#virtualized-rendering)).

**Limitations** (verified against the renderer's token pipeline):

- **Table cells**: inline math inside `td`/`th` cells does not flow inline — cells render as plain column views, so a formula stacks onto its own line within the cell; block math `$$…$$` inside a cell is not split and stays literal text.
- **`\[` / `\(` ambiguity**: with math enabled, `\[…\]` / `\(…\)` are always treated as math delimiters — an author writing a literal escaped bracket (`\[not math\]`) gets a formula instead; use a code span (`` `\[not math\]` ``) for literal brackets.
- **Block math inside `<details>` bodies**: the `<details>` token re-association runs after the block-math core rule, so `$$…$$` inside a re-associated `<details>` body stays literal (inline `$…$` still works there).
- **Multi-paragraph merging scope**: a run whose delimiters sit on their own paragraphs merges only within one container — a `$$` paragraph inside a blockquote will not merge with a closer `$$` outside it, and a `$$` paragraph directly followed by another `$$` paragraph (empty formula) stays literal.
- **Known dependency note**: `mathjax-full@3.2.2` carries an npm *install-time* deprecation notice (v4 replaces it with `@mathjax/src`); the notice is registry metadata only — requiring the module prints nothing and runtime is unaffected. v4 was evaluated and rejected: its Node SSR loader is broken on Windows (ESM absolute-path imports) and its component files are minified browser bundles, not importable module sources.
- **Bundle size**: the mathjax-full TeX+SVG module graph adds +1.53 MiB to the JS bundle (measured: 8,716,824 → 10,321,016 bytes; the largest contributor is embedded glyph-path metrics data) — same class of tradeoff as the inlined mermaid source above.

## HTML Rendering

Raw and inline HTML inside Markdown is rendered **natively** — parsed, sanitized, and mapped to real React Native components — rather than handed to a generic WebView. This makes GitHub-style HTML render properly (theme-aware) instead of leaking literal tags into the text.

[`MarkdownViewer.tsx`](src/presentation/components/markdown/MarkdownViewer.tsx) builds a memoized `MarkdownIt({ typographer, linkify, html: true })` (shared by every segment); the per-segment rule factory [`segmentRenderRules.tsx`](src/presentation/components/markdown/segmentRenderRules.tsx) adds the `html_block` + `html_inline` rules and applies the `textgroup` fragment-rejoin that reconstructs inline tags split across tokens. The HTML is parsed by [`htmlparser2`](https://github.com/fb55/htmlparser2) into a serializable node tree (pure helper [`parseHtmlToNodes`](src/domain/services/html/htmlNodes.ts)), sanitized against an allow-list ([`htmlSanitize.ts`](src/domain/services/html/htmlSanitize.ts)), then walked by [`HtmlRenderer.tsx`](src/presentation/components/markdown/html/HtmlRenderer.tsx) which maps each node to a native component.

| Tag                                                                  | Renders as                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<p>` (incl. `align`)                                                | Themed paragraph block, honoring `align`                                                                                                                                                                                                                                                                                                                                                                                                    |
| `<br>`                                                               | Line break                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `<b>`/`<strong>`, `<i>`/`<em>`, `<code>`, `<sub>`, `<sup>`, `<span>` | Inline-styled `Text` runs                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `<a href>`                                                           | Tappable link reusing existing behavior: anchor `#...` scrolls to heading, external opens in browser (`markdown-link-<slug>` testID)                                                                                                                                                                                                                                                                                                        |
| `<img>`                                                              | Loads via the shared [`MarkdownImage.tsx`](src/presentation/components/markdown/html/MarkdownImage.tsx) (through [`HtmlImage.tsx`](src/presentation/components/markdown/html/HtmlImage.tsx)): SVG URLs via `SvgUri`, raster with a loading→loaded→error state machine + visible error placeholder, GitHub `/blob/` rewritten to raw, nested `<a><img>` badges tappable; relative/unresolvable `src` → `alt` (`markdown-html-image-<index>`) |
| `<details>`/`<summary>`                                              | Tap-to-expand collapsible via [`Collapsible.tsx`](src/presentation/components/markdown/html/Collapsible.tsx); `<summary>` is the always-visible clickable header (GitHub semantics) with a rotating caret, honoring `open` (`markdown-details-<index>`, `markdown-summary-<index>`)                                                                                                                                                         |
| `<svg>` (inline)                                                     | Rendered by [`HtmlSvg.tsx`](src/presentation/components/markdown/html/HtmlSvg.tsx) via `react-native-svg` `SvgXml`, with a WebView fallback for complex SVG (`markdown-svg-<index>`)                                                                                                                                                                                                                                                        |
| `<h1>`–`<h6>`                                                        | Single-line HTML headings are mapped to their segment by the static anchor scan (anchor-scroll via `scrollToIndex`; multi-line html headings are not mapped — see Virtualized Rendering limitations)                                                                                                                                                                                                                                                                                                                                                                                                       |
| lists                                                                | Native list rendering                                                                                                                                                                                                                                                                                                                                                                                                                       |

**Security**: the sanitizer is an allow-list — it blocks `script`/`style`/`iframe`/`object`/`embed`/`form` (and more), strips all `on*` event handlers, and rejects `javascript:`/`file:`/`data:`/`vbscript:` URLs. This is unit-tested with a `</script>` + `javascript:` regression in [`htmlSanitize.test.ts`](src/domain/services/html/htmlSanitize.test.ts).

**Images & badges** are rendered by a single shared component, [`MarkdownImage.tsx`](src/presentation/components/markdown/html/MarkdownImage.tsx), used by **both** the HTML `<img>` path and a Markdown `image`-rule override in [`MarkdownViewer.tsx`](src/presentation/components/markdown/MarkdownViewer.tsx) (so the two never drift; they share one `markdown-html-image-<index>` counter). SVG URLs — detected by the pure helper [`isSvgUrl.ts`](src/domain/services/html/isSvgUrl.ts) — render through `react-native-svg`'s `SvgUri` with a WebView fallback; raster images run a `loading → loaded → error` state machine with a default width + `aspectRatio` (never 0×0), a spinner while loading, and a **visible error placeholder** instead of an endless spinner (this fixes shields.io badges and broken URLs). GitHub `…/blob/…` URLs are rewritten to `raw.githubusercontent.com` by the pure helper [`githubRawUrl.ts`](src/domain/services/html/githubRawUrl.ts), and nested badges (`[![alt](img)](link)` / `<a><img></a>`) wrap the image in a `Pressable` that opens the link.

The pure parse/sanitize/attr/href/svg/`isSvgUrl`/`githubRawUrl` helpers live (and are unit-tested) under [`src/domain/services/html/`](src/domain/services/html); the presentation components live under [`src/presentation/components/markdown/html/`](src/presentation/components/markdown/html).

## Emoji Shortcodes

GitHub-style `:emoji:` shortcodes are replaced with their Unicode emoji in rendered text — e.g. `:trophy:` → 🏆, `:rocket:` → 🚀, `:white_check_mark:` → ✅, `:warning:` → ⚠️. The pure helper [`replaceEmojiShortcodes`](src/domain/services/emoji.ts) (backed by an `EMOJI_SHORTCODES` map, regex `/:([a-z0-9_+-]+):/gi`) leaves **unknown** codes intact, and is unit-tested in [`emoji.test.ts`](src/domain/services/emoji.test.ts).

It is wired into [`MarkdownViewer.tsx`](src/presentation/components/markdown/MarkdownViewer.tsx) as a markdown-it **core ruler** that only mutates `text` tokens, so fenced/inline code and URLs are guaranteed untouched (the HTML path threads an `inCode` flag for the same guarantee).

## Virtualized Rendering

Large documents (a 205 KB chapter sample: 1,434 lines, ~213 block-math formulas) used to mount their ENTIRE view tree in one non-virtualized `Animated.ScrollView` — first paint and early scrolling janked. The viewer is now **virtualized**:

**How it works** — two pure-domain pieces ([`markdownSegments.ts`](src/domain/services/markdownSegments.ts), unit-tested with 53 cases + a real-document sanity check) and one presentation piece:

1. `splitMarkdownSegments(content)` splits the document into top-level **segments** WITHOUT breaking CommonMark structures. Split points are blank lines, EXCEPT inside: fenced code blocks (blank lines are content; closing fence = same char, ≥ opener length, no info string), lists (a blank line followed by a list marker or ≥2-space-indented content keeps LOOSE lists in ONE segment; a list ends at a blank line followed by non-list non-indented content), blockquotes (blank `>` lines included; a truly blank line keeps the quote only when the next non-blank line starts with `>` again), unbalanced `<details>` HTML runs (kept WHOLE until `</details>` — required for the `details_reassoc` core rule, which re-associates blank-line-split siblings within one parse), tables (never contain blank lines), setext headings (the underline is never separated from its text), and **multi-paragraph block-math runs** (`$$` / formula / `$$` as separate blank-line-separated paragraphs — the style real documents use — stay in ONE segment so `createMathBlockRule`'s look-ahead merge keeps producing `math_block` tokens; verified: a 205 KB sample re-parses to an identical token stream before/after splitting, 3,915 tokens, 213 math blocks). Rejoining segments with `"\n\n"` re-parses to an equivalent token stream (markdown-it equality tests). CRLF input is normalized to `\n` up front (documented behavior).
2. [`MarkdownSegment.tsx`](src/presentation/components/markdown/MarkdownSegment.tsx) (`React.memo`) renders ONE segment through `react-native-markdown-display` with the shared markdown-it instance and the shared per-theme rule factory [`segmentRenderRules.tsx`](src/presentation/components/markdown/segmentRenderRules.tsx) — every render rule from the legacy whole-document viewer (fence/mermaid/prism, math rows, `<details>`, HTML, images/badges, links, code) is preserved there verbatim. Rules are memoized on (theme, styles, segment index) and all props are referentially stable, so **unchanged segments never re-render on scroll**. Each segment gets an edge variant of the markdown styles (first/middle/last body padding) so the document-level `body` padding reproduces exactly.
3. `MarkdownViewer` renders a **`FlatList`** of memoized segments: `testID="markdown-viewer"` (unchanged, now on the FlatList), `contentContainerStyle paddingBottom: 32` (unchanged), `onScroll` Animated.event + 200 px scroll-to-top threshold logic (unchanged), `scrollEnabled={!isZoomed}` (unchanged, zoom feature), `keyExtractor = String(segmentIndex)`. Windowing: `initialNumToRender={10}`, `maxToRenderPerBatch={5}`, `windowSize={9}` (≈9 viewports mounted around the viewport — tuned so fast flings rarely outrun the window, which would unmount/remount segments and reload mermaid WebViews). `removeClippedSubviews` is explicitly `false` — windowing unmounts off-window items, and Android subtree clipping under the zoom transform had known edge cases (the old `hasMermaidFence` pre-scan mitigation is gone; see [report.md](report.md)).

**Anchor scrolling** — the legacy heading-position `onLayout` registry is replaced by `buildHeadingSegmentMap(segments)` (pure domain, unit-tested): a static slug → segmentIndex map built by scanning segments for top-level ATX/setext headings outside fences + single-line HTML headings (duplicate slugs resolve LAST-WINS, matching the legacy registry's overwrite order; heading text is stripped of common inline markdown before `slugify` — byte-identical for plain-text headings). `#anchor` links call `flatListRef.scrollToIndex({ index, animated: true, viewPosition: 0 })`. Targets that were never measured (no `getItemLayout` — variable heights) go through `onScrollToIndexFailed`: an estimated non-animated offset brings the region into view, then the exact jump is retried (capped at 3 attempts, each re-estimating from the updated average item length). Scroll-to-top: `scrollToOffset({ offset: 0, animated: true })`.

**Per-segment testID indices (ID-shape change)** — mermaid/latex/html testIDs keep their SHAPES (`mermaid-diagram-<n>`, `latex-block-<n>`, `latex-inline-<n>`, `latex-error-<n>`, `markdown-details-<n>`, `markdown-summary-<n>`, `markdown-html-image-<n>`, `markdown-svg-<n>`) but the counters are now LOCAL to each segment: values restart at 0 in every segment (previously unique document-wide). The Detox suite does not assert those indices.

**Loading indicator** — see the [Pinch Zoom](#pinch-zoom) section's *Render loading indicator* paragraph: the top-left spinner reacts to segment mounts (registered on mount, settled on the segment's first `onLayout` + a small settle tick, with a fallback timer), staggered formula mounts, and mermaid WebView loads.

**Limitations**:

- **Mermaid WebViews reload on scroll-back**: off-window items unmount (that IS the virtualization), so a diagram scrolled far out of the window reloads its WebView when it scrolls back in (a brief placeholder height while mermaid re-renders). Accepted tradeoff — keeping WebViews alive would defeat windowing.
- **HTML-embedded heading anchors**: `<h1>`–`<h6>` inside html blocks are mapped to their SEGMENT only when the heading sits on a single line inside the segment (cheap regex scan); multi-line html headings are not mapped (anchor = no-op). Headings nested inside blockquotes are also not mapped (the static scan only sees top-level ATX/setext) — both were position-based in the legacy registry but cannot resolve a FlatList item index reliably under windowing.
- **Huge atomic segments**: a segment is the smallest unsplittable unit — one giant list or one giant `<details>` is ONE FlatList item and mounts whole (the splitter must not cut CommonMark structures). Pathological documents with a single enormous list get no virtualization benefit inside it.
- **Anchor jump to a distant, never-measured segment** lands via the estimate+retry path (above) — visually exact after the retry window, but the first jump may briefly overshoot/undershoot by a few dozen pixels on very long documents.

## Pinch Zoom

The document viewer supports **two-finger pinch zoom** via the existing
`react-native-gesture-handler` (v3 hook API + RN `Animated` native-driver
transforms — no new dependencies). The gesture layer wraps the document list
(`FlatList` — virtualized, see [Virtualized Rendering](#virtualized-rendering))
in [`ZoomableView.tsx`](src/presentation/components/ZoomableView.tsx),
which adds an `Animated.View` transform (translate + scale) around it; the
list itself and all its scroll-to-top / anchor-scrolling logic are
untouched, and the floating scroll-to-top / theme toggles stay outside the
zoomable canvas.

| Gesture                        | Action                                                                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Pinch (2 fingers)              | Focal zoom around the pinch centroid — the content point under the centroid stays fixed. Scale clamped to **[1, 4]**.                     |
| Two-finger pan (not zoomed)    | Move the canvas; bounded (coverage clamp — at identity the clamp forces the canvas to the origin, so a stray two-finger drag can never offset it). A one-finger drag never activates it, so document scrolling is untouched.   |
| One-finger pan (while zoomed)  | Move the zoomed canvas in ALL directions. The document list's `scrollEnabled` is false meanwhile (toggled at zoom transitions only), so there is no vertical conflict; at identity the pan is disabled and can never compete with scrolling. |
| Double-tap                     | Animate back to identity (scale 1, translate 0) and re-enable scrolling immediately.                                                      |
| One finger (not zoomed)        | **Unchanged** — normal document scrolling (zero gesture conflicts by design).                                                            |

**Coverage guarantee (both axes)**: when zoomed, the canvas always covers the
viewport — the translate is clamped per axis to `t ∈ [−(k−1)·V, 0]` (forced
`0` at identity on BOTH axes), so no gap can ever open at any edge (the
"document escapes the edge" device bug), and a zoom round-trip (pinch in, pinch
out to 1×) always lands exactly at the origin (the "page clipped at the zoom
boundary" device bug — the old margin-based vertical bound allowed a ±(V−48 px)
shift at identity). Note what gets scaled is the FlatList VIEWPORT box (the
document height scrolls inside it), not the document height — so vertical
coverage of the scaled box is the correct invariant.

**How it works**: the pure zoom math lives in
[`zoom.ts`](src/domain/services/zoom.ts) (unit-tested in
[`zoom.test.ts`](src/domain/services/zoom.test.ts)): `clampScale` ([1, 4]),
`focalZoomUpdate` (`t₁ = c − (c − t₀)·(k₁/k₀)` — keeps the content point under
the centroid fixed), `boundedTranslate` (coverage clamp on BOTH axes, identity
forced to the origin), `compensateForCenterOrigin`/`uncompensateForCenterOrigin`
(origin-compensation round-trip) and `resetTransform`. The component captures
base values at gesture begin (pinch: scale/translate + centroid; pan:
translate) so updates are incremental and drift-free, and composes
simultaneous pinch + pan additively.

**Origin-independent rendering** (device-feedback fix): instead of relying on
`transformOrigin: "left top"` (uncertain on Android), the canvas is a nested
composition — an OUTER `Animated.View` translates (origin-independent) around
an INNER `Animated.View` that scales around its DEFAULT CENTER origin (stable).
The outer translate is compensated by `center·(k−1)` per axis (pure,
unit-tested math), so the rendered canvas follows the domain model
`screen = scale·q + translate` exactly. The two pan gestures (two-finger /
one-finger) are mutually exclusive via RNGH v3's per-gesture `enabled` option,
toggled from lightweight state at zoom transitions only. A
`GestureHandlerRootView` is mounted at the app root
([`App.tsx`](src/app/App.tsx)) — RNGH v3 requires it above every
`GestureDetector` on native.

**Render loading indicator** (reacts to virtualization): heavy documents mount
their LaTeX formulas in staggered chunks after first paint AND mount document
segments window-by-window; while ANY render unit is still pending — a newly
mounted segment (until mounted AND laid out), a staggered formula mount, or a
mermaid WebView (until loaded) — a small spinner (top-left of the viewer,
`pointerEvents="none"`, testID `formula-loading`, kept for Detox continuity)
shows via a tiny observable
([`renderLoadRegistry.ts`](src/presentation/components/markdown/renderLoadRegistry.ts),
consumed with `useSyncExternalStore`; renamed from `formulaLoadRegistry` with
the virtualization feature) and disappears when everything settles. First
open: the spinner runs until the initial segment batch + its formulas settle;
scrolling into new regions: it flashes on while new segments/formulas mount
and off when they settle. It NEVER blocks touches.

**Limitations**:

- **Web**: RNGH's web support for this hook/detector combination is limited in
  this stack — the gesture wrapper is guarded with `Platform.OS !== "web"` and
  web renders plain (non-zoomable) children.
- **Not device-verified here** (build/test environment only). Device-test
  caveats — list coexistence, nested horizontal ScrollViews inside the zoomed
  canvas, double-tap vs link taps — are recorded in [report.md](report.md).
  (`removeClippedSubviews` under a transformed parent is moot now: the
  virtualized FlatList runs with `removeClippedSubviews={false}`.)
- **Zoomed-state re-renders**: toggling `scrollEnabled` re-renders the document
  tree once per zoom TRANSITION (start/end of zoom, double-tap) — never per
  gesture frame.

## Dependencies

### Production Dependencies

| Package                                     | Version  | Purpose                                                                                              |
| ------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `expo`                                      | ~56.0.9  | Expo SDK for React Native development                                                                |
| `react`                                     | 19.2.3   | React core library                                                                                   |
| `react-native`                              | 0.85.3   | React Native framework                                                                               |
| `zustand`                                   | ^5.0.14  | Lightweight state management (global store)                                                          |
| `react-native-markdown-display`             | ^7.0.2   | Markdown rendering component for React Native                                                        |
| `prism-react-renderer`                      | ^2.4.1   | Syntax highlighting for code blocks using Prism.js                                                   |
| `expo-document-picker`                      | ^56.0.4  | File picker integration for opening local files                                                      |
| `expo-file-system`                          | ^56.0.8  | File system access for reading local Markdown files                                                  |
| `expo-linking`                              | ^56.0.14 | Deep linking support (handling URLs and file intents)                                                |
| `expo-status-bar`                           | ~56.0.4  | Status bar customization                                                                             |
| `expo-system-ui`                            | ^56.0.5  | System UI integration (theme, navigation bar)                                                        |
| `react-native-gesture-handler`              | ^3.0.1   | Gesture handling for native-like interactions                                                        |
| `react-native-safe-area-context`            | ^5.8.0   | Safe area insets for notched devices                                                                 |
| `@react-native-async-storage/async-storage` | ^3.1.1   | Persistent storage for theme preferences                                                             |
| `react-native-webview`                      | ^13.16.1 | WebView host for rendering Mermaid diagrams (Expo SDK 56-pinned)                                     |
| `mermaid`                                   | 11.15.0  | Diagram engine (exact pin); only its `dist` bundle is inlined, not imported into the RN module graph |
| `htmlparser2`                               | 9.1.0    | Pure-JS (Hermes-safe) HTML parser for native raw/inline HTML rendering                               |
| `mathjax-full`                              | 3.2.2    | TeX input → SVG output engine for LaTeX math formulas (exact pin; pure JS, offline, no font files — rendered natively via react-native-svg `SvgXml`) |
| `react-native-svg`                          | 15.15.4  | Renders inline `<svg>` via `SvgXml` and remote SVG images/badges via `SvgUri` (Expo SDK 56-pinned)   |
| `punycode`                                  | ^2.3.1   | Polyfill for Node.js core module (required by markdown-it)                                           |

### Development Dependencies

| Package                     | Version  | Purpose                                                   |
| --------------------------- | -------- | --------------------------------------------------------- |
| `detox`                     | ^20.51.3 | Gray-box E2E testing framework for React Native           |
| `jest`                      | ^30.4.2  | JavaScript testing framework                              |
| `jest-circus`               | ^30.4.2  | Jest test runner                                          |
| `@swc/core`                 | ^1.15.41 | Fast TypeScript/JavaScript compiler (unit-test transform) |
| `@swc/jest`                 | ^0.2.39  | SWC transform for the unit-test Jest config               |
| `jest-expo`                 | ^56.0.5  | Expo SDK 56 Jest preset (kept for future component tests) |
| `@react-native/jest-preset` | ^0.85.3  | RN Jest preset (kept for future component tests)          |
| `@types/react`              | ~19.2.2  | TypeScript types for React                                |
| `typescript`                | ~6.0.3   | TypeScript language support                               |
| `expo-mcp`                  | ~0.2.1   | Expo MCP (Model Context Protocol) integration             |

## System Requirements

- **Operating System**: Windows 10/11, macOS, or Linux
- **Node.js**: Version 20.x or later (LTS recommended)
- **npm** or **yarn**: Latest stable version
- **For Android development**:
  - Android SDK (API level 24+, target API 36)
  - Android Studio with Android Emulator
  - Java JDK 17 (Temurin recommended) - required by Gradle 9.x toolchain
  - Environment variables: `ANDROID_HOME`, `ANDROID_SDK_ROOT`
- **For iOS development** (macOS only):
  - Xcode 15+
  - CocoaPods

## Important Notes

- **Gradle 9.x**: Requires JDK-17 via the auto-provisioning system. If Gradle cannot find your JDK, set `JAVA_HOME` explicitly before running Gradle commands.
- **Expo SDK 56**: Uses React Native 0.85 with Bridgeless architecture enabled by default.

## Getting Started

### Cloning the Repository

```bash
# Clone the repository from GitHub
git clone https://github.com/<your-username>/<repository-name>.git

# Navigate to the project directory
cd <repository-name>
```

### Installing Dependencies

```bash
# Install all npm dependencies
npm install

# Or with yarn
yarn install
```

### Running the App

#### Development Mode (with Metro bundler)

```bash
# Start the Expo development server and Metro bundler
npx expo start

# Or using the npm script
npm start
```

This will open a terminal menu. Choose one of the following options:

- Press `a` to run on an Android emulator
- Press `i` to run on an iOS simulator (macOS only)
- Scan the QR code with the Expo Go app (physical device)

> **Note**: Before running, ensure your environment variables are set. See [Environment Variables](#environment-variables) below.

#### Running Directly on Android Emulator

```bash
# Build and run on connected Android emulator/device
npm run android

# Or using npx directly
npx expo run:android
```

#### Running on Web

```bash
# Start the web version
npm run web
```

### Building for Debug/Release

> **Product flavors**: This project declares a `distribution` flavor dimension with two flavors — `standard` (default) and `legal` — injected by the [`withLegalFlavor.ts`](plugins/withLegalFlavor.ts) config plugin. This **renames every Gradle variant task**: there is no plain `assembleDebug`/`assembleRelease` anymore — use `assembleStandard*` (normal app) or `assembleLegal*` (privacy-policy build). Output APKs gain a flavor segment in their path: `apk/<flavor>/<buildType>/`.

#### Debug Build (Android)

```bash
cd android
.\gradlew.bat assembleStandardDebug -x lint
# APK will be in android/app/build/outputs/apk/standard/debug/
```

> **Windows**: Use `.\gradlew.bat` instead of `./gradlew`. The `-x lint` flag skips linting to speed up builds.

#### Release Build (Android)

```bash
cd android
.\gradlew.bat assembleStandardRelease
# APK will be in android/app/build/outputs/apk/standard/release/

# Or via npm (returns to repo root afterwards):
npm run build:android
```

#### Legal Build (Android) — first-launch privacy-policy popup

A separate `legal` flavor builds the app with a **non-dismissible privacy-policy popup shown on first launch**. The popup links to the URL set in [`app.json`](app.json) → `expo.extra.privacyPolicyUrl` and persists acceptance via `AsyncStorage` (key `@legal/privacyPolicyAccepted/v1`) so it appears only once.

The popup is gated entirely in JS by the `EXPO_PUBLIC_SHOW_LEGAL` env var, which Metro inlines into the bundle at build time — **no native module**. The `build:legal` npm script sets it and runs the flavored Gradle task:

```bash
# Sets EXPO_PUBLIC_SHOW_LEGAL=1 and runs assembleLegalRelease
npm run build:legal
# APK will be in android/app/build/outputs/apk/legal/release/app-legal-release.apk
```

To change the link, edit `expo.extra.privacyPolicyUrl` in [`app.json`](app.json) and re-run the build (no code change needed). The `standard` flavor never sets `EXPO_PUBLIC_SHOW_LEGAL`, so the popup is always OFF there.

### Environment Variables

For Android development on Windows, set environment variables using cmd.exe syntax:

```cmd
:: Windows (cmd) - single command
set JAVA_HOME=C:\Program Files\Java\jdk-17&& set ANDROID_SDK_ROOT=C:\Users\<YourUser>\AppData\Local\Android\Sdk&& set ANDROID_HOME=C:\Users\<YourUser>\AppData\Local\Android\Sdk&& gradlew assembleStandardDebug

:: For persistent settings, add to System Environment Variables:
:: JAVA_HOME = C:\Program Files\Java\jdk-17
:: ANDROID_HOME = C:\Users\<YourUser>\AppData\Local\Android\Sdk
:: ANDROID_SDK_ROOT = C:\Users\<YourUser>\AppData\Local\Android\Sdk
```

For macOS/Linux:

```bash
export JAVA_HOME=/Library/Java/JavaVirtualMachines/temurin-17.jdk/Contents/Home
export ANDROID_SDK_ROOT=$HOME/Android/Sdk
export ANDROID_HOME=$HOME/Android/Sdk
```

## Testing

The project has two independent test layers, each with its own Jest config so they never interfere:

- **Unit tests** ([`jest.unit.config.js`](jest.unit.config.js)) — fast, device-free tests of the pure domain logic and use-cases, enabled by the layered architecture's dependency-inversion seams.
- **E2E tests** ([`jest.config.js`](jest.config.js) + Detox) — full app behavior on an Android emulator. See [Testing with Detox (E2E)](#testing-with-detox-e2e).

### Unit Tests (Jest + SWC)

Unit tests run in a plain Node environment via [`@swc/jest`](https://github.com/swc-project/jest) (no emulator, no Metro, no Expo runtime). They cover pure domain code — `slugify`, `nextMode`, theme resolution, `extractText`, the LaTeX parsing/rendering helpers (rules + `mathjax-full` TeX→SVG) — and the use-cases with **mocked repository ports** (the payoff of the DIP design: business logic is testable without any native modules).

```bash
# Run the unit suite once
npm run test:unit

# Watch mode
npm run test:unit:watch
```

The config maps the `@/*` alias to `src/*` (mirroring `tsconfig.json`) and matches `src/**/*.test.ts`. Tests are co-located next to the code they cover.

> **Note**: The Zustand stores and data-layer adapters are not unit-tested, because they import the DI container (which instantiates native data sources) at module load. Their behavior is exercised by the Detox E2E suite instead.

## Testing with Detox (E2E)

Detox is used for end-to-end testing of the Android application. It tests the app as a real user would interact with it, using gray-box testing via WebSocket IPC between the test runner and instrumented app.

### Prerequisites

1. **Android Emulator running**: Start an emulator before running tests

   ```bash
   # List available emulators
   avdmanager list avd

   # Start an emulator (ExpoAVD is the recommended name)
   emulator -avd ExpoAVD -no-window -no-audio -no-boot-anim
   ```

2. **Environment variables set** (required for Gradle and Detox):

   ```cmd
   :: Windows (cmd) - use single-command syntax to avoid backslash stripping
   set JAVA_HOME=C:\Program Files\Java\jdk-17&& set ANDROID_SDK_ROOT=C:\Users\<YourUser>\AppData\Local\Android\Sdk&& set ANDROID_HOME=C:\Users\<YourUser>\AppData\Local\Android\Sdk
   ```

### Running Tests

#### Full Test Run (Interactive)

```bash
# Build and run tests interactively
npm run test:e2e
```

This will:

1. Build the debug APK (skipping lint)
2. Install both app and test APK on the device/emulator
3. Launch the app via Detox instrumentation runner
4. Run all E2E tests against the running app

#### Headless Test Run (CI/CD)

```bash
# Run tests without UI interaction
npm run test:e2e:test
```

#### Verbose Output

```bash
# Get detailed logs for debugging
npx detox test -c android --headless --loglevel verbose 2>&1
```

### Test Suites

The project includes five test suites with **25 tests**:

| Test File                    | Tests | Description                                                                                                                                             |
| ---------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init.test.js`               | 2     | Basic app initialization and device setup                                                                                                               |
| `markdown-file-open.test.js` | 13    | File picker, deep links, MIME type handling, and the launch loading screen                                                                              |
| `theme-toggle.test.js`       | 4     | Theme mode switching and persistence                                                                                                                    |
| `orientation.test.js`        | 4     | Landscape/portrait auto-rotate (uses `device.setOrientation`); verifies the activity does not restart on rotation and the layout stays usable           |
| `back-button.test.js`        | 2     | Hardware Back button: returns to the "Select Markdown File" picker when a document/error screen is shown; falls through to default (exit) on the picker |

> **Note**: Because the app now shows a loading screen (`app-loading` testID) on launch while it probes for a pending file intent, tests wait for the file picker (`waitFor(element(by.id("app-root"))).toBeVisible()`) instead of asserting it immediately after `reloadReactNative()`. `markdown-file-open.test.js` relies on `device.reloadReactNative()` in its `beforeEach`, which can intermittently disconnect from the Detox server on a cold first run (the failing test varies between runs and only asserts `app-loading`/`app-root`/`app-select-file-btn` visibility). Re-running the suite clears it. The `orientation.test.js` suite avoids `reloadReactNative()` and uses the standard `launchApp` hook in `detox/runners/jest/runner.js`.

> **Note**: `back-button.test.js` drives a file open via `device.launchApp({ url: "file:///data/data/ru.specter.markdown/files/back-test.md" })`, so create that file in the app's internal storage before running the suite (e.g. `adb shell "run-as ru.specter.markdown sh -c 'printf \"# Back Test\n\" > files/back-test.md'"`). The suite issues the hardware Back key via `adb shell input keyevent KEYCODE_BACK` (helper `pressBackViaAdb()`) rather than `device.pressBack()`, because this project's instrumentation build does not bundle `androidx.test.uiautomator.UiDevice`, which `device.pressBack()` requires.

### Architecture Notes

The Detox setup uses a custom instrumentation runner (`DetoxInstrumentationRunner`) that:

- Sets a system property (`debug.detox.running=true`) via reflection before app startup
- The `MainApplication` detects this property to skip React Native auto-loading
- This prevents SoLoader crashes on x86_64 emulators and ensures proper Detox bootstrap

### Writing Tests

Tests are located in `detox/e2e/`. Each test file uses Jest syntax with Detox matchers:

```javascript
describe("Feature Name", () => {
  beforeEach(async () => {
    // Launch the app fresh before each test
    await device.launchApp({ appName: "android.apk" });
  });

  afterEach(async () => {
    // Clean up after each test
    await device.stopApp();
  });

  it("should do something", async () => {
    // Interact with elements by testID
    await element(by.id("my-button")).tap();

    // Assert on element visibility
    await expect(element(by.id("result-text"))).toBeVisible();
  });
});
```

**Important**: Always add `testID` props to components you want to test:

```tsx
<Pressable testID="my-button" onPress={handleAction}>
  <Text>Click me</Text>
</Pressable>
```

### Debugging Failed Tests

When tests fail, check these artifacts in the `artifacts/` directory:

- `screenshot/`: Screenshots of failed tests
- `logcat/`: Android logcat output
- `uiHierarchy/`: UI hierarchy dumps for error/crash cases

For deeper debugging, run with verbose logging and examine logcat:

```bash
adb -s emulator-5554 logcat -s ru.specter.markdown:R Detox:I *:S
```

## Adding New Functionality

### Where Things Go (Layered Architecture)

Decide which layer your change belongs to before writing code. The dependency rule is strict: `presentation → app → domain ← data`. Never import React/React Native/Expo from `domain`, and never import `data` from `presentation` (go through the `app` container / use-cases instead).

| You want to...                                         | Put it in                                                                                                                                                                                                                  |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add a pure rule, entity, or value object               | `src/domain/{entities,value-objects,services}/`                                                                                                                                                                            |
| Add an application operation (orchestrate I/O + rules) | `src/domain/usecases/` as a use-case class                                                                                                                                                                                 |
| Define a new external capability the app needs         | `src/domain/repositories/` (a port interface)                                                                                                                                                                              |
| Implement a port against Expo/native/storage           | `src/data/<feature>/` and wire it in `src/app/container.ts`                                                                                                                                                                |
| Add UI (screen, component, hook, Zustand slice)        | `src/presentation/{screens,components,hooks,state}/`                                                                                                                                                                       |
| Render a new fenced-block type (like Mermaid)          | Add a fence rule in [`segmentRenderRules.tsx`](src/presentation/components/markdown/segmentRenderRules.tsx) (the per-segment render-rule factory); keep pure parse/build helpers in `src/domain/services/`               |
| Render LaTeX math (block/inline)            | Pure markdown-it rules + engine helpers (mathjax-full TeX→SVG) in [`latex.ts`](src/domain/services/latex.ts); the native `SvgXml` component in [`LatexFormula.tsx`](src/presentation/components/markdown/LatexFormula.tsx); wire the markdown-it rules in [`MarkdownViewer.tsx`](src/presentation/components/markdown/MarkdownViewer.tsx) + the render rules in [`segmentRenderRules.tsx`](src/presentation/components/markdown/segmentRenderRules.tsx) |
| Support a new raw/inline HTML tag                      | Add it to the sanitizer allow-list in [`htmlSanitize.ts`](src/domain/services/html/htmlSanitize.ts), then map it to a native component in [`HtmlRenderer.tsx`](src/presentation/components/markdown/html/HtmlRenderer.tsx) |
| Change app wiring / composition                        | `src/app/App.tsx`, `src/app/container.ts`                                                                                                                                                                                  |

Import across layers using the `@/*` alias, e.g. `import { LoadMarkdownUseCase } from "@/domain";`.

### Adding a New Component

1. Create the file under `src/presentation/components/` (or a feature subfolder like `components/markdown/`):

   ```
   src/presentation/components/NewComponent.tsx
   ```

2. Export the component (keep it presentational — read state via hooks/stores, do no direct I/O):

   ```tsx
   export default function NewComponent({ prop }: Props) {
     return <View>{/* ... */}</View>;
   }
   ```

3. Import it via the `@/*` alias and consume state through hooks rather than calling Expo APIs directly:

   ```tsx
   import NewComponent from "@/presentation/components/NewComponent";
   import { useTheme } from "@/presentation/hooks/useTheme";
   ```

   If it should be part of the layer's public surface, re-export it from [`src/presentation/index.ts`](src/presentation/index.ts).

### Adding a New Use Case

Use cases live in [`src/domain/usecases/`](src/domain/usecases) and depend only on repository **ports** (interfaces), never on concrete data sources — this keeps them unit-testable with plain mocks.

1. If the operation needs a new external capability, define a port in [`src/domain/repositories/`](src/domain/repositories):

   ```typescript
   // src/domain/repositories/ExampleRepository.ts
   export interface ExampleRepository {
     fetch(id: string): Promise<string>;
   }
   ```

2. Add the use-case class with constructor injection:

   ```typescript
   // src/domain/usecases/DoSomethingUseCase.ts
   import type { ExampleRepository } from "@/domain/repositories/ExampleRepository";

   export class DoSomethingUseCase {
     constructor(private readonly repo: ExampleRepository) {}

     async execute(id: string): Promise<string> {
       return this.repo.fetch(id);
     }
   }
   ```

3. Export it from [`src/domain/index.ts`](src/domain/index.ts).

4. Implement the port in `src/data/` and wire the use case in [`src/app/container.ts`](src/app/container.ts):

   ```typescript
   const exampleRepo = new ExampleRepositoryImpl(/* deps */);
   const doSomething = new DoSomethingUseCase(exampleRepo);
   ```

5. Consume it from presentation via the container (typically inside a Zustand store action), and add a unit test next to it (`DoSomethingUseCase.test.ts`) that runs under `npm run test:unit`.

### Adding a New Dependency

```bash
# Install a new package
npm install <package-name>

# For TypeScript types (if needed)
npm install --save-dev @types/<package-name>
```

Then rebuild:

```bash
cd android && .\gradlew.bat clean && cd ..
npx expo prebuild  # If native code changes are needed
```

### Adding New Screens/Routes

State lives in Zustand slices under [`src/presentation/state/`](src/presentation/state). To add one, create a file there, keep all I/O behind a use-case obtained from the container, and consume it via a hook in [`src/presentation/hooks/`](src/presentation/hooks):

```typescript
// src/presentation/state/newStore.ts
import { create } from "zustand";

interface NewState {
  value: string;
  setValue: (v: string) => void;
}

export const useNewStore = create<NewState>((set) => ({
  value: "",
  setValue: (v) => set({ value: v }),
}));
```

The app currently uses conditional rendering in [`src/app/App.tsx`](src/app/App.tsx), which switches between [`PickerScreen`](src/presentation/screens/PickerScreen.tsx), [`ViewerScreen`](src/presentation/screens/ViewerScreen.tsx), and [`ErrorScreen`](src/presentation/screens/ErrorScreen.tsx) based on store state. For more complex navigation:

1. Install a navigation library:

   ```bash
   npm install @react-navigation/native @react-navigation/native-stack
   ```

2. Add screen components under [`src/presentation/screens/`](src/presentation/screens)

3. Set up the navigator in [`src/app/App.tsx`](src/app/App.tsx):

   ```tsx
   import { NavigationContainer } from "@react-navigation/native";
   import { createNativeStackNavigator } from "@react-navigation/native-stack";

   const Stack = createNativeStackNavigator();

   export default function App() {
     return (
       <NavigationContainer>
         <Stack.Navigator>
           <Stack.Screen name="Home" component={HomeScreen} />
           <Stack.Screen name="Detail" component={DetailScreen} />
         </Stack.Navigator>
       </NavigationContainer>
     );
   }
   ```

### Modifying Android-Specific Code

1. **After running `expo prebuild`**, native code is generated in the `android/` directory
2. To make persistent changes, use **Expo config plugins** (in `plugins/`) or edit directly in `android/app/src/main/`
3. After modifying native code:
   ```bash
   cd android
   .\gradlew.bat clean
   .\gradlew.bat assembleStandardDebug
   ```

> **Note**: The project uses a custom package name (`ru.specter.markdown`) with native modules for handling file intents (`IntentModule.kt`, `IntentPackage.kt`). These handle deep link processing and are registered via the standard React Native NativeModule interface. For Detox testing, a custom [`DetoxInstrumentationRunner`](android/app/src/androidTest/java/ru/specter/markdown/DetoxInstrumentationRunner.java) sets system properties before app startup to prevent SoLoader crashes on x86_64 emulators.

## Project Configuration

### Key Configuration Files

| File                    | Purpose                                                        |
| ----------------------- | -------------------------------------------------------------- |
| `app.json`              | Expo app metadata (name, version, icons, Android/iOS settings) |
| `package.json`          | Dependencies, scripts, and project metadata                    |
| `metro.config.js`       | Metro bundler configuration (resolver aliases, polyfills)      |
| `tsconfig.json`         | TypeScript compiler options                                    |
| `detox/detox.config.js` | Detox test configuration (devices, build commands)             |
| `.detoxrc.json`         | Alternative Detox config format                                |
| `AGENTS.md`             | Agent instructions (Expo SDK version requirements)             |

### Available npm Scripts

```json
{
  "start": "expo start", // Start development server
  "android": "expo run:android", // Build and run on Android
  "ios": "expo run:ios", // Build and run on iOS
  "web": "expo start --web", // Run web version
  "inline:mermaid": "node scripts/inline-mermaid.mjs", // Regenerate mermaidSource.generated.ts from mermaid's dist bundle
  "test:unit": "jest -c jest.unit.config.js", // Run domain unit tests (SWC, node env)
  "test:unit:watch": "jest -c jest.unit.config.js --watch", // Unit tests in watch mode
  "test:e2e:build": "detox build -c android", // Build for E2E tests only
  "test:e2e:test": "... detox test -c android --headless", // Headless E2E tests (CI/CD)
  "test:e2e": "... npx detox test -c android" // Interactive E2E tests
}
```

> **Note**: The `...` in scripts is cmd.exe syntax for setting environment variables before the command. On Windows, use `npx detox build -c android && npx detox test -c android --headless` directly.

---

For more information about Expo, React Native, and Detox, visit:

- [Expo SDK 56 Docs](https://docs.expo.dev/versions/v56.0.0/)
- [React Native Documentation](https://reactnative.dev/)
- [Detox Documentation](https://wix.github.io/Detox/)
