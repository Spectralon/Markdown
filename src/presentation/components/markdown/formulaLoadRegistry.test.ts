/**
 * Unit tests for the formula-load registry (formula loading indicator).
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
import { formulaLoadRegistry } from "./formulaLoadRegistry";

describe("formulaLoadRegistry", () => {
  beforeEach(() => {
    // Every test below settles all of its own registrations, so the module-
    // level count must be back at 0 here (fail-fast if a test leaked).
    expect(formulaLoadRegistry.getPendingCount()).toBe(0);
  });

  it("register increments the pending count", () => {
    const settle = formulaLoadRegistry.register();
    expect(formulaLoadRegistry.getPendingCount()).toBe(1);
    const settle2 = formulaLoadRegistry.register();
    expect(formulaLoadRegistry.getPendingCount()).toBe(2);
    settle();
    settle2();
    expect(formulaLoadRegistry.getPendingCount()).toBe(0);
  });

  it("settle decrements exactly once (idempotent — StrictMode safe)", () => {
    const settle = formulaLoadRegistry.register();
    settle();
    expect(formulaLoadRegistry.getPendingCount()).toBe(0);
    // Second call (e.g. React StrictMode effect cleanup after manual settle,
    // or unmount-after-settle) must NOT drive the count negative.
    settle();
    settle();
    expect(formulaLoadRegistry.getPendingCount()).toBe(0);
  });

  it("StrictMode double-invocation pattern nets one registration", () => {
    // React 19 StrictMode: mount effect → cleanup → effect again.
    const settle1 = formulaLoadRegistry.register();
    settle1(); // cleanup of the first (discarded) effect run
    const settle2 = formulaLoadRegistry.register(); // second effect run
    expect(formulaLoadRegistry.getPendingCount()).toBe(1);
    settle2();
    expect(formulaLoadRegistry.getPendingCount()).toBe(0);
  });

  it("notifies subscribers on register and settle", () => {
    const snapshots: number[] = [];
    const unsubscribe = formulaLoadRegistry.subscribe(() => {
      snapshots.push(formulaLoadRegistry.getPendingCount());
    });

    const settle = formulaLoadRegistry.register();
    expect(snapshots).toEqual([1]);
    settle();
    expect(snapshots).toEqual([1, 0]);

    // Idempotent settle must not re-notify.
    settle();
    expect(snapshots).toEqual([1, 0]);

    unsubscribe();
    const settle2 = formulaLoadRegistry.register();
    expect(snapshots).toEqual([1, 0]); // no notification after unsubscribe
    settle2();
    expect(formulaLoadRegistry.getPendingCount()).toBe(0);
  });

  it("supports multiple independent subscribers", () => {
    let a = 0;
    let b = 0;
    const unA = formulaLoadRegistry.subscribe(() => {
      a += 1;
    });
    const unB = formulaLoadRegistry.subscribe(() => {
      b += 1;
    });
    const settle = formulaLoadRegistry.register();
    expect(a).toBe(1);
    expect(b).toBe(1);
    settle();
    expect(a).toBe(2);
    expect(b).toBe(2);
    unA();
    unB();
  });
});