/**
 * renderLoadRegistry — presentation-level observable counting render units
 * that are still PENDING (the virtualization-reactive loading indicator).
 *
 * Renamed from `formulaLoadRegistry` with the virtualized-rendering feature:
 * the pending set is no longer just staggered LaTeX formulas — it now counts
 * THREE kinds of unit:
 *  1. staggered formula mounts (LatexFormula — the original registration),
 *  2. mermaid WebViews (MermaidDiagram — registered on mount, settled on the
 *     WebView `onLoadEnd`/`onError` or unmount),
 *  3. newly mounted FlatList segments (MarkdownSegment — registered on mount,
 *     settled on the segment's FIRST `onLayout` (mounted AND laid out) plus a
 *     small settle tick, with a fallback timer in case layout never fires).
 *
 * The spinner in MarkdownViewer shows while `getPendingCount() > 0`: on first
 * open it runs until the initial batch (+ its formulas) settles; scrolling
 * into new regions flashes it on while new segments/formulas mount and off
 * when they settle. It NEVER blocks touches (`pointerEvents="none"`).
 *
 * Why a plain module instead of a zustand store: it carries no container/DI
 * dependencies, so unlike the app stores it stays unit-testable in the pure
 * node-env jest suite (see `renderLoadRegistry.test.ts`), and React consumes
 * it directly via `useSyncExternalStore` — no provider, no re-render churn.
 *
 * Semantics (all unit-tested):
 *  - `register()` increments the pending count and returns an IDEMPOTENT
 *    settle function. Callers invoke it when the unit stops being pending
 *    (mounted/laid out, loaded, or unmounted while still pending). The
 *    idempotency guard makes the React 19 StrictMode double-invocation
 *    (mount → cleanup → mount) net exactly one registration, and guarantees
 *    the count can never go negative.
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
 * Register one pending render unit (formula mount / mermaid WebView / newly
 * mounted segment). Returns the settle function — call it exactly when the
 * unit stops being pending; calling it more than once is a safe no-op.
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

/** Current number of pending render units (useSyncExternalStore snapshot). */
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

export const renderLoadRegistry = {
  register,
  getPendingCount,
  subscribe,
};