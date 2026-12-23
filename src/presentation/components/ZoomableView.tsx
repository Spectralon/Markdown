/**
 * ZoomableView — pinch-zoom wrapper for the document viewer's ScrollView
 * (pinch-zoom feature; device-feedback fixes round 2).
 *
 * UX:
 *   - Pinch (2 fingers) = focal zoom around the pinch centroid, scale clamped
 *     to [1, 4] (domain math in `@/domain` → services/zoom.ts).
 *   - Two-finger PAN (while NOT zoomed) = bounded move of the canvas.
 *   - ONE-finger PAN (while zoomed) = move the zoomed canvas in ALL directions
 *     (the document ScrollView's `scrollEnabled` is false meanwhile — Markdown
 *     Viewer toggles it from the `onZoomedChange` callback, so there is no
 *     vertical conflict). At identity the one-finger pan is `enabled: false`
 *     and NEVER competes with document scrolling.
 *   - Double-tap = animate back to identity (scale 1, translate 0) and report
 *     zoomed=false immediately.
 *   - HORIZONTAL: the zoomed canvas always covers the viewport (domain
 *     `boundedTranslate` coverage clamp: tx ∈ [-(k-1)·W, 0], forced 0 at
 *     identity) — no left/right escape, no margin gap.
 *
 * ORIGIN-INDEPENDENT RENDER COMPOSITION (device-feedback fix 1b):
 *   Do NOT rely on `transformOrigin: "left top"` being honored on Android
 *   (RN's JS side processes it — `processTransformOrigin`, registered in
 *   `BaseViewConfig.android` — but the Fabric C++ path + device pivot behavior
 *   cannot be verified here; assume worst case). Instead:
 *     - OUTER Animated.View: `transform: [{translateX}, {translateY}]` —
 *       translate is origin-INDEPENDENT.
 *     - INNER Animated.View: `transform: [{scale}]` with the DEFAULT CENTER
 *       origin (stable across platforms).
 *   Center-origin scale renders `screen = c + k(q − c)`; with the outer
 *   translate `t` the composition is `k*q + (t − c(k−1))`. To follow the
 *   domain model `screen = k*q + tx` the outer translate is compensated by
 *   `c*(k−1)` per axis (`compensateForCenterOrigin`, unit-tested, with its
 *   inverse round-trip + render-equivalence sanity check). (cx, cy) = viewport
 *   center from the OUTER view's onLayout; the inner view fills the outer, so
 *   its center == the viewport center. A layout change (rotation) re-compensates
 *   the current transform. Same 3 Animated.Values as before, written per frame.
 *
 * ONE-FINGER PAN / SCROLL COEXISTENCE (device-feedback fix 1c):
 *   The INSTALLED RNGH 3.0.1 supports a per-gesture `enabled` config option —
 *   verified end-to-end: JS whitelist (`v3/hooks/utils/propsWhiteList.ts`
 *   CommonConfig includes 'enabled', passed through `configUtils` to native) →
 *   native `GestureHandler.Factory.updateConfig` reads `KEY_ENABLED = "enabled"`
 *   → `handler.isEnabled` setter (disabling an ACTIVE handler cancels it on the
 *   UI thread — a clean handoff, no transform jump). So TWO pan gestures are
 *   used, MUTUALLY EXCLUSIVE via `enabled`:
 *     - panTwoFinger: minPointers 2, `enabled: !zoomed` (round-1 behavior; at
 *       identity a one-finger drag never activates it → scrolling untouched).
 *     - panOneFinger: minPointers 1, `enabled: zoomed` (active only while the
 *       canvas is zoomed and scrollEnabled=false).
 *   They share the same begin/update/finalize logic + `panDelta` ref; mutual
 *   exclusion means never both active → no double-write conflict. `enabled`
 *   toggles via lightweight React state (`zoomed`) — only at zoom TRANSITIONS
 *   (scale crossing the 1.01 hysteresis threshold / returning to 1), never per
 *   frame; the hook's config effect pushes the change to native (no re-render
 *   path exists without reanimated SharedValues in this stack).
 *
 * GESTURE COMPOSITION (pinch + pan running together) — unchanged from round 1:
 *   `panDelta` holds the live pan translation. The pinch handler computes the
 *   focal transform from its begin-captured base and adds `panDelta`; the pan
 *   handler derives its base as `current − panDelta` (== the spec's
 *   begin-captured base between gestures, drift-free) and re-adds the fresh
 *   translation. Both write the full composed transform through
 *   `boundedTranslate`. `panDelta` is zeroed when the pan finalizes unless the
 *   pinch is still active (one finger lifting mid-pinch must not drop the pan).
 *
 * DOUBLE-TAP RESET: `Animated.parallel` of three `Animated.timing`s with
 * `useNativeDriver: true` back to identity (compensated identity == plain
 * identity, c·(1−1) = 0); the JS mirror snaps to identity immediately and
 * zoomed=false is reported at once. An in-flight animation is stopped on the
 * next gesture begin.
 *
 * WEB: RNGH's web support for this hook/detector combination is limited in
 * this stack — the wrapper is guarded with `Platform.OS !== "web"` and renders
 * plain children on web (no zoom gestures). Noted in README limitations.
 *
 * CLIPPING INTERACTION (device-test note): the markdown ScrollView uses
 * `removeClippedSubviews` (scroll-perf mitigation, see MarkdownViewer).
 * Android clipping of subtrees under a SCALED/TRANSLATED parent has known
 * edge cases (clipped children can disappear or mis-render while zoomed).
 * If clipping glitches appear during zoom, the first place to look is
 * MarkdownViewer's `removeClippedSubviews={!hasMermaidFence}` prop — forcing
 * it off while zoomed (or permanently) is the known workaround.
 */
import React, { useCallback, useRef, useState } from "react";
import { Animated, LayoutChangeEvent, Platform } from "react-native";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";

import {
  boundedTranslate,
  clampScale,
  compensateForCenterOrigin,
  focalZoomUpdate,
} from "@/domain";

/** Duration of the double-tap reset-to-identity animation (ms). */
const RESET_DURATION_MS = 250;

/**
 * Hysteresis thresholds for the zoomed state (component-level UX policy):
 * zoomed becomes true above 1.01 and false at (or below) 1 — the dead band
 * (1, 1.01] keeps the previous state, so microscopic scale changes can't flap
 * scrollEnabled/`enabled` back and forth.
 */
const ZOOM_ACTIVE_THRESHOLD = 1.01;

/** Structural subset of the RNGH pan update event used by the shared handler. */
type PanTranslation = { translationX: number; translationY: number };

interface ZoomableViewProps {
  /** The document ScrollView (and everything inside it). */
  children: React.ReactNode;
  /**
   * Called ONLY at zoomed-state transitions (never per frame): true when the
   * canvas becomes zoomed, false when it returns to identity (including the
   * double-tap reset). MarkdownViewer uses it to toggle the ScrollView's
   * `scrollEnabled`.
   */
  onZoomedChange?: (zoomed: boolean) => void;
}

export default function ZoomableView({
  children,
  onZoomedChange,
}: ZoomableViewProps) {
  // Animated transform values — written with the NATIVE driver. txAnim/tyAnim
  // hold the CENTER-ORIGIN-COMPENSATED translate (see header); scaleAnim the
  // raw scale.
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const txAnim = useRef(new Animated.Value(0)).current;
  const tyAnim = useRef(new Animated.Value(0)).current;

  // JS mirror of the current transform IN THE DOMAIN MODEL (uncompensated).
  // Source of truth every gesture base is captured from (reading values back
  // from native-driven Animated.Values is unreliable, and a setState per
  // gesture frame would re-render the whole document tree — refs keep this
  // component silent).
  const current = useRef({ scale: 1, tx: 0, ty: 0 }).current;
  // Viewport size (untransformed layout size) for boundedTranslate.
  const viewport = useRef({ w: 0, h: 0 }).current;
  // Viewport center — the compensation center (inner view fills the outer,
  // so its center == this).
  const center = useRef({ x: 0, y: 0 }).current;
  // Pinch base captured at gesture begin + the captured centroid. The
  // centroid data only exists from activation onward (Android's native pinch
  // handler resets its scale to 1.0 exactly at activation and reports
  // focalX/focalY on activate/update events), so `captured` guards the
  // first-event capture.
  const pinchBase = useRef({
    scale: 1,
    tx: 0,
    ty: 0,
    cx: 0,
    cy: 0,
    captured: false,
  }).current;
  // Live pan translation (0 between gestures — see composition notes above).
  const panDelta = useRef({ x: 0, y: 0 }).current;
  const pinchActive = useRef(false);
  const panActive = useRef(false);
  const resetAnim = useRef<Animated.CompositeAnimation | null>(null);

  // Zoomed state — drives the pan gestures' `enabled` configs (lightweight:
  // changes only at zoom transitions) and is reported to MarkdownViewer.
  const [zoomed, setZoomed] = useState(false);
  const reportedZoomed = useRef(false);
  const onZoomedChangeRef = useRef(onZoomedChange);
  onZoomedChangeRef.current = onZoomedChange;

  /** Report zoomed-state transitions with hysteresis (never per frame). */
  const reportZoomed = useCallback((scale: number) => {
    let next = reportedZoomed.current;
    if (scale > ZOOM_ACTIVE_THRESHOLD) {
      next = true;
    } else if (scale <= 1) {
      next = false;
    }
    if (next === reportedZoomed.current) return;
    reportedZoomed.current = next;
    setZoomed(next);
    onZoomedChangeRef.current?.(next);
  }, []);

  const write = useCallback(
    (scale: number, tx: number, ty: number) => {
      current.scale = scale;
      current.tx = tx;
      current.ty = ty;
      // Compensate for the inner view's center-origin scale: the outer
      // translate must pre-add c*(k−1) per axis so the rendered canvas
      // follows the domain model `screen = k*q + t`.
      const comp = compensateForCenterOrigin(tx, ty, scale, center.x, center.y);
      scaleAnim.setValue(scale);
      txAnim.setValue(comp.x);
      tyAnim.setValue(comp.y);
    },
    [current, scaleAnim, txAnim, tyAnim, center],
  );

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      viewport.w = e.nativeEvent.layout.width;
      viewport.h = e.nativeEvent.layout.height;
      const cx = viewport.w / 2;
      const cy = viewport.h / 2;
      if (center.x !== cx || center.y !== cy) {
        center.x = cx;
        center.y = cy;
        // Re-compensate the current transform against the new center (e.g.
        // rotation while zoomed) — no React state involved.
        write(current.scale, current.tx, current.ty);
      }
    },
    [viewport, center, write, current],
  );

  // ---------------------------------------------------------------- pinch
  const pinch = usePinchGesture({
    disableReanimated: true,
    onBegin: () => {
      // A new gesture takes over: cancel any in-flight reset animation.
      resetAnim.current?.stop();
      resetAnim.current = null;
      // Spec: capture base values at gesture begin (scale + translate). The
      // centroid is captured at activation (first event carrying it).
      pinchBase.scale = current.scale;
      pinchBase.tx = current.tx;
      pinchBase.ty = current.ty;
      pinchBase.captured = false;
      pinchActive.current = true;
      // Sync the zoomed state at begin (spec: "pinch begin when base > 1").
      reportZoomed(current.scale);
    },
    onActivate: (e) => {
      pinchBase.cx = e.focalX;
      pinchBase.cy = e.focalY;
      pinchBase.captured = true;
    },
    onUpdate: (e) => {
      if (!pinchBase.captured) {
        // Defensive: capture the centroid on the first event that has it.
        pinchBase.cx = e.focalX;
        pinchBase.cy = e.focalY;
        pinchBase.captured = true;
      }
      // e.scale is cumulative from activation (the native handler resets it
      // to 1.0 exactly at activation) → incremental and drift-free against
      // the begin-captured base.
      const nextScale = clampScale(pinchBase.scale * e.scale);
      const next = focalZoomUpdate(
        { scale: pinchBase.scale, tx: pinchBase.tx, ty: pinchBase.ty },
        { x: pinchBase.cx, y: pinchBase.cy },
        nextScale,
      );
      // Compose with the live pan translation, then bound (horizontal
      // coverage clamp + vertical margin bound).
      const composed = boundedTranslate(
        next.tx + panDelta.x,
        next.ty + panDelta.y,
        next.scale,
        viewport.w,
        viewport.h,
      );
      write(next.scale, composed.x, composed.y);
      // Transition-only zoomed-state reporting (hysteresis inside).
      reportZoomed(nextScale);
    },
    onFinalize: () => {
      pinchActive.current = false;
      // If the pan already finalized, its translation is baked into `current`
      // (every write stores the composed value) — clear the live delta. If
      // the pinch outlives the pan, keep panDelta so the remaining finger's
      // pinch updates don't drop the pan translation.
      if (!panActive.current) {
        panDelta.x = 0;
        panDelta.y = 0;
      }
      // Spec: "pinch finalize when back to 1" → report the settled state.
      reportZoomed(current.scale);
    },
  });

  // ------------------------------------------------------------------ pan
  // Shared logic for BOTH pan gestures (mutually exclusive via `enabled`, so
  // they are never active at the same time and the shared `panDelta`/refs are
  // safe).
  const handlePanBegin = useCallback(() => {
    resetAnim.current?.stop();
    resetAnim.current = null;
    panActive.current = true;
    reportZoomed(current.scale);
  }, [current, reportZoomed]);

  const handlePanUpdate = useCallback(
    (e: PanTranslation) => {
      // Spec: incremental from the base captured at gesture begin, drift-free.
      // Between gestures panDelta is 0, so `current − panDelta` IS the base
      // captured at pan begin. During a simultaneous pinch, `current` already
      // includes the previous panDelta, so subtracting it isolates the pinch's
      // focal translate before re-adding the fresh (cumulative) translation —
      // the correct composition of the two gestures.
      const baseTx = current.tx - panDelta.x;
      const baseTy = current.ty - panDelta.y;
      const composed = boundedTranslate(
        baseTx + e.translationX,
        baseTy + e.translationY,
        current.scale,
        viewport.w,
        viewport.h,
      );
      // Fold the (possibly clamped) delta back so later pinch updates compose
      // against the ACTUAL translate, not an over-panned one.
      panDelta.x = composed.x - baseTx;
      panDelta.y = composed.y - baseTy;
      write(current.scale, composed.x, composed.y);
    },
    [current, panDelta, viewport, write],
  );

  const handlePanFinalize = useCallback(() => {
    panActive.current = false;
    // Bake the translation into the absolute state (every write already
    // stored the composed value in `current`) and clear the live delta —
    // unless the pinch is still active (see the pinch onFinalize note).
    if (!pinchActive.current) {
      panDelta.x = 0;
      panDelta.y = 0;
    }
    // Spec: "pan finalize" → re-sync the zoomed state (scale unchanged, but
    // this is a transition checkpoint).
    reportZoomed(current.scale);
  }, [current, panDelta, pinchActive, reportZoomed]);

  // Two-finger pan — active ONLY while NOT zoomed (round-1 behavior). At
  // identity minPointers: 2 means a one-finger drag never activates it, so
  // normal document scrolling is untouched.
  const panTwoFinger = usePanGesture({
    minPointers: 2,
    enabled: !zoomed,
    disableReanimated: true,
    onBegin: handlePanBegin,
    onUpdate: handlePanUpdate,
    onFinalize: handlePanFinalize,
  });

  // One-finger pan — active ONLY while zoomed (scrollEnabled=false meanwhile,
  // so there is no vertical conflict). `enabled: false` at identity makes it
  // impossible to compete with document scrolling. With 2+ fingers down while
  // zoomed it tracks the last pointer — the same feel as the round-1
  // two-finger pan (averageTouches defaults to false on Android).
  const panOneFinger = usePanGesture({
    minPointers: 1,
    enabled: zoomed,
    disableReanimated: true,
    onBegin: handlePanBegin,
    onUpdate: handlePanUpdate,
    onFinalize: handlePanFinalize,
  });

  // ------------------------------------------------------------ double-tap
  const tap = useTapGesture({
    numberOfTaps: 2,
    disableReanimated: true,
    onActivate: () => {
      // Double-tap recognized → animate back to identity (spec). The JS
      // mirror snaps to identity immediately (a gesture starting mid-animation
      // captures identity as its base); the native values animate there.
      current.scale = 1;
      current.tx = 0;
      current.ty = 0;
      panDelta.x = 0;
      panDelta.y = 0;
      pinchBase.captured = false;
      // Spec: "double-tap reset sets zoomed=false immediately" (scale 1 →
      // hysteresis reports false at once, driving scrollEnabled back on).
      reportZoomed(1);
      const anim = Animated.parallel([
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: RESET_DURATION_MS,
          useNativeDriver: true,
        }),
        Animated.timing(txAnim, {
          toValue: 0,
          duration: RESET_DURATION_MS,
          useNativeDriver: true,
        }),
        Animated.timing(tyAnim, {
          toValue: 0,
          duration: RESET_DURATION_MS,
          useNativeDriver: true,
        }),
      ]);
      resetAnim.current = anim;
      anim.start(() => {
        resetAnim.current = null;
      });
    },
  });

  const zoomGesture = useSimultaneousGestures(
    pinch,
    panTwoFinger,
    panOneFinger,
    tap,
  );

  // Web guard: RNGH's web support for this hook/detector combination is
  // limited in this stack — render plain children on web (no zoom gestures).
  if (Platform.OS === "web") {
    return <>{children}</>;
  }

  return (
    <GestureDetector gesture={zoomGesture}>
      {/* OUTER: origin-independent translate, compensated for the inner
          view's center-origin scale. collapsable={false} keeps this a real
          native view so its transform layer is never merged into the parent. */}
      <Animated.View
        collapsable={false}
        style={{
          flex: 1,
          transform: [{ translateX: txAnim }, { translateY: tyAnim }],
        }}
        onLayout={handleLayout}
      >
        {/* INNER: scale around the view's DEFAULT center origin (stable —
            no transformOrigin reliance; see header). Its center == viewport
            center == the compensation center captured by onLayout. */}
        <Animated.View
          collapsable={false}
          style={{
            flex: 1,
            transform: [{ scale: scaleAnim }],
          }}
        >
          {children}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}