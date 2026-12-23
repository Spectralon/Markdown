/**
 * formulaLoadRegistry — presentation-level observable counting formulas that
 * are still PENDING their staggered native mount (formula loading indicator).
 *
 * Why a plain module instead of a zustand store: it carries no container/DI
 * dependencies, so unlike the app stores it stays unit-testable in the pure
 * node-env jest suite (see `formulaLoadRegistry.test.ts`), and React consumes
 * it directly via `useSyncExternalStore` — no provider, no re-render churn.
 *
 * Semantics (all unit-tested):
 *  - `register()` increments the pending count and returns an IDEMPOTENT
 *    settle function. Callers (LatexFormula) invoke it when the formula's
 *    staggered mount flips (effect cleanup on the `mounted` dep change) or on
 *    unmount while still pending. The idempotency guard makes the React 19
 *    StrictMode double-invocation (mount → cleanup → mount) net exactly one
 *    registration, and guarantees the count can never go negative.
 *  - `subscribe(listener)` / `getPendingCount()` form a
 *    `useSyncExternalStore` pair (stable module-level identities).
 *
 * Pure TS — no React/RN imports.
 */

type Listener = () => void;

let pendingCount = 0;
const listeners = new Set<Listener>();

function notify(): void {
  // Copy before iterating: a listener may (un)subscribe during notification.
  for (const listener of Array.from(listeners)) {
    listener();
  }
}

/**
 * Register one pending formula. Returns the settle function — call it exactly
 * when the formula stops being pending (mounted or unmounted); calling it
 * more than once is a safe no-op.
 */
function register(): () => void {
  pendingCount += 1;
  notify();
  let settled = false;
  return () => {
    if (settled) return;
    settled = true;
    pendingCount -= 1;
    notify();
  };
}

/** Current number of pending formulas (useSyncExternalStore snapshot). */
function getPendingCount(): number {
  return pendingCount;
}

/** Subscribe to count changes; returns the unsubscribe function. */
function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const formulaLoadRegistry = {
  register,
  getPendingCount,
  subscribe,
};