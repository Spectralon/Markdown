/**
 * Unit tests for the render-load registry (virtualization-reactive loading
 * indicator; renamed from formulaLoadRegistry — the pending set now covers
 * staggered formulas, mermaid WebViews AND newly mounted FlatList segments).
 *
 * Semantics under test:
 *  - `register()` increments the pending count and returns an IDEMPOTENT
 *    settle function (decrements exactly once per registration — StrictMode
 *    double-effect-invocation safe).
 *  - subscribers are notified on every count change and stop after
 *    unsubscribing.
 *  - the count can never go negative.
 */
import { describe, it, expect, beforeEach } from "@jest/globals";
import { renderLoadRegistry } from "./renderLoadRegistry";

describe("renderLoadRegistry", () => {
  beforeEach(() => {
    // Every test below settles all of its own registrations, so the module-
    // level count must be back at 0 here (fail-fast if a test leaked).
    expect(renderLoadRegistry.getPendingCount()).toBe(0);
  });

  it("register increments the pending count", () => {
    const settle = renderLoadRegistry.register();
    expect(renderLoadRegistry.getPendingCount()).toBe(1);
    const settle2 = renderLoadRegistry.register();
    expect(renderLoadRegistry.getPendingCount()).toBe(2);
    settle();
    settle2();
    expect(renderLoadRegistry.getPendingCount()).toBe(0);
  });

  it("settle decrements exactly once (idempotent — StrictMode safe)", () => {
    const settle = renderLoadRegistry.register();
    settle();
    expect(renderLoadRegistry.getPendingCount()).toBe(0);
    // Second call (e.g. React StrictMode effect cleanup after manual settle,
    // or unmount-after-settle) must NOT drive the count negative.
    settle();
    settle();
    expect(renderLoadRegistry.getPendingCount()).toBe(0);
  });

  it("StrictMode double-invocation pattern nets one registration", () => {
    // React 19 StrictMode: mount effect → cleanup → effect again.
    const settle1 = renderLoadRegistry.register();
    settle1(); // cleanup of the first (discarded) effect run
    const settle2 = renderLoadRegistry.register(); // second effect run
    expect(renderLoadRegistry.getPendingCount()).toBe(1);
    settle2();
    expect(renderLoadRegistry.getPendingCount()).toBe(0);
  });

  it("notifies subscribers on register and settle", () => {
    const snapshots: number[] = [];
    const unsubscribe = renderLoadRegistry.subscribe(() => {
      snapshots.push(renderLoadRegistry.getPendingCount());
    });

    const settle = renderLoadRegistry.register();
    expect(snapshots).toEqual([1]);
    settle();
    expect(snapshots).toEqual([1, 0]);

    // Idempotent settle must not re-notify.
    settle();
    expect(snapshots).toEqual([1, 0]);

    unsubscribe();
    const settle2 = renderLoadRegistry.register();
    expect(snapshots).toEqual([1, 0]); // no notification after unsubscribe
    settle2();
    expect(renderLoadRegistry.getPendingCount()).toBe(0);
  });

  it("supports multiple independent subscribers", () => {
    let a = 0;
    let b = 0;
    const unA = renderLoadRegistry.subscribe(() => {
      a += 1;
    });
    const unB = renderLoadRegistry.subscribe(() => {
      b += 1;
    });
    const settle = renderLoadRegistry.register();
    expect(a).toBe(1);
    expect(b).toBe(1);
    settle();
    expect(a).toBe(2);
    expect(b).toBe(2);
    unA();
    unB();
  });

  it("mixed unit kinds share one count (formula + mermaid + segment)", () => {
    // The three pending-unit kinds are indistinguishable to the registry —
    // the spinner condition is simply pendingCount > 0.
    const formula = renderLoadRegistry.register();
    const mermaid = renderLoadRegistry.register();
    const segment = renderLoadRegistry.register();
    expect(renderLoadRegistry.getPendingCount()).toBe(3);
    segment(); // segment laid out first
    expect(renderLoadRegistry.getPendingCount()).toBe(2);
    mermaid(); // webview loaded
    expect(renderLoadRegistry.getPendingCount()).toBe(1);
    formula(); // last formula mounted
    expect(renderLoadRegistry.getPendingCount()).toBe(0);
  });
});