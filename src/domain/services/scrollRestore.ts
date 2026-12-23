/**
 * scrollRestore — pure math for preserving a list's scroll position across a
 * viewport dimension change (device-reported rotation bug, 2026-12-23).
 *
 * On rotation the document column gets wider, paragraphs wrap less and the
 * content becomes SHORTER; the FlatList keeps its old pixel offset, which can
 * now be past the end of the content → the window shows BLANK until the user
 * scrolls (the "документ пропал/трясётся после поворота" reports). Preserving
 * the RELATIVE position (offset / contentHeight) and re-applying it against
 * the new content height keeps the reader at the same passage.
 *
 * Pure TS — no React/RN imports; unit-tested in scrollRestore.test.ts.
 */

/**
 * Target offset after a viewport width change: `ratio * newHeight` where
 * `ratio = offset / oldHeight` clamped to [0, 1]. Defensive: non-finite or
 * non-positive heights fall back to 0 (a blank restore is worse than losing
 * the position); the result is clamped into [0, max(newHeight - 1, 0)].
 */
export function scrollRestoreOffset(
  offset: number,
  oldContentHeight: number,
  newContentHeight: number,
): number {
  if (
    !Number.isFinite(offset) ||
    !Number.isFinite(oldContentHeight) ||
    !Number.isFinite(newContentHeight) ||
    oldContentHeight <= 0 ||
    newContentHeight <= 0
  ) {
    return 0;
  }
  const ratio = Math.min(1, Math.max(0, offset / oldContentHeight));
  const target = ratio * newContentHeight;
  const maxOffset = Math.max(newContentHeight - 1, 0);
  return Math.min(Math.max(target, 0), maxOffset);
}