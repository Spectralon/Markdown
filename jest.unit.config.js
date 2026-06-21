/**
 * Unit-test Jest config (Phase 7 — testing alignment).
 *
 * SEPARATE from the Detox config in `jest.config.js` (which is gray-box e2e and
 * matches only `**​/detox/e2e/**​/*.test.js`). This config NEVER runs Detox specs
 * and the Detox config never runs these — they are invoked by distinct `-c`
 * flags, so `detox test` keeps loading `jest.config.js` unchanged.
 *
 * Transform: `@swc/jest` (already a devDependency in this repo, alongside
 * `@swc/core`). The current unit specs are PURE TypeScript — domain
 * value-objects/services plus use-cases exercised through MOCKED ports — with
 * ZERO Expo / React Native imports. We therefore deliberately do NOT use the
 * `jest-expo` preset: its test environment installs Expo's "winter" global
 * runtime (expo/src/winter/installGlobal.ts) whose lazy `require()`s violate
 * Jest's module scope and crash pure-node tests. `@swc/jest` gives us fast
 * TS/TSX transpilation without dragging in any RN/Expo native surface.
 *
 * `testEnvironment: 'node'` — no jsdom/React renderer needed for pure logic.
 *
 * The `@/*` alias mirrors tsconfig.json `paths` ({ "@/*": ["./src/*"] }) so
 * `import ... from "@/domain"` resolves in tests exactly as under TypeScript.
 *
 * NOTE: Component tests would need `jest-expo` + `@testing-library/react-native`
 * and a jsdom-style environment; that is intentionally out of scope here and
 * deferred (see ARCHITECTURE.md §7). Adding it later means a second preset block
 * or a dedicated config, leaving this pure-TS suite fast and native-free.
 */
const path = require("path");

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  // Only look under src/ for unit specs; never touch detox/.
  roots: ["<rootDir>/src"],
  testMatch: [
    "<rootDir>/src/**/*.test.ts",
    "<rootDir>/src/**/__tests__/**/*.test.ts",
  ],
  // Mirror tsconfig.json paths ({ "@/*": ["./src/*"] }).
  moduleNameMapper: {
    // Stub the ~3.3 MB inlined mermaid UMD source so unit tests stay fast and
    // never load it. Matched ahead of the `@/` alias (it's a relative require).
    "mermaidSource\\.generated$": path.join(
      "<rootDir>",
      "test-support",
      "mermaidSourceStub.ts",
    ),
    "^@/(.*)$": path.join("<rootDir>", "src", "$1"),
  },
  // Fast, native-free TS/TSX transform via SWC (already in devDependencies).
  transform: {
    "^.+\\.(t|j)sx?$": [
      "@swc/jest",
      {
        jsc: {
          parser: { syntax: "typescript", tsx: true },
          target: "es2021",
        },
      },
    ],
  },
  clearMocks: true,
  verbose: true,
};
