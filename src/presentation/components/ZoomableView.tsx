/**
 * ZoomableView — pinch-zoom wrapper for the document viewer's ScrollView
 * (pinch-zoom feature).
 *
 * UX (fixed spec):
 *   - Pinch (2 fingers) = focal zoom around the pinch centroid, scale clamped
 *     to [1, 4] (domain math in `@/domain` → services/zoom.ts).
 *   - Two-finger PAN = moves the zoomed canvas, bounded so a margin-sized
 *     strip of content always stays visible (boundedTranslate).
 *   - Double-tap = animates back to identity (scale 1, translate 0).
 *   - ONE-finger behavior is UNCHANGED: normal document scrolling. The pan
 *     handler requires minPointers: 2 and the pinch handler needs two fingers,
 *     so neither can activate during a one-finger scroll — zero gesture
 *     conflicts by design (scrollEnabled is never toggled).
 *
 * ARCHITECTURE (installed RNGH 3.0.1 + RN 0.85.3 — verified against the
 * package sources; see report.md for the full native-side findings):
 *   - RNGH v3 HOOK API (`usePinchGesture` / `usePanGesture` / `useTapGesture`
 *     composed with `useSimultaneousGestures`, attached via `GestureDetector`).
 *     The legacy `Gesture.Pinch().handler(...)` builder API still exists in
 *     3.0.1 but is deprecated; the hook API is the v3-blessed pattern (RNGH's
 *     own example app uses exactly this, incl. `disableReanimated: true` with
 *     plain RN `Animated` + `useNativeDriver` transforms — reanimated is NOT
 *     a dependency here and must not be added).
 *   - `disableReanimated: true` routes every callback through the JS-thread
 *     event handler (v3 `eventHandler.ts` → `runCallback`), so the handlers
 *     below are plain JS functions writing `Animated.Value.setValue` — the
 *     native driver then animates/updates the transform off the JS thread.
 *   - `GestureDetector` must live inside a `GestureHandlerRootView` (it throws
 *     in DEV otherwise) — that root view is mounted at the app root in
 *     `src/app/App.tsx`.
 *   - COEXISTENCE CAVEAT (device-test note): the native detector view is a
 *     `ReactViewGroup` styled `display: contents` (RNGH `nativeDetectorStyles`),
 *     so its child participates in the grandparent's layout — the animated
 *     view's `flex: 1` resolves against MarkdownViewer's root View. The
 *     detector never carries user transforms and RNGH reports gesture
 *     coordinates in its single child's layout space; because RN Android
 *     applies transform styles via setScaleX/setTranslationX (NOT
 *     View.setMatrix), RNGH's orchestrator never inverse-transforms the event
 *     coordinates through the live zoom transform — focal/translation values
 *     are stable screen-space numbers (verified in the RN 0.85.3 + RNGH 3.0.1
 *     sources; cannot be device-verified here).
 *
 * COORDINATE MODEL (why the domain formulas work as-is):
 *   - The animated view pins `transformOrigin: "left top"`, so RN renders the
 *     canvas as `screen = scale * q + translate` (scale around the TOP-LEFT,
 *     translate in screen px) — exactly the model `focalZoomUpdate` assumes.
 *     (RN's DEFAULT origin is "center"; with the default, Android decomposes
 *     the matrix into translation + scale-around-center and the plain focal
 *     formula would drift by ~(1 - k) * center/2. `left top` cancels that.)
 *   - RNGH pinch `focalX/focalY` and pan `translationX/Y` arrive in that same
 *     screen space (see coexistence caveat above).
 *
 * GESTURE COMPOSITION (pinch + pan running together):
 *   `panDelta` holds the live two-finger pan translation. The pinch handler
 *   computes the focal transform from its begin-captured base and adds
 *   `panDelta`; the pan handler derives its base as `current - panDelta`
 *   (which, between gestures where panDelta is 0, is exactly the spec's
 *   "base captured at pan begin" + `translationX`, drift-free) and re-adds
 *   the fresh translation. Both write the full composed transform, clamped by
 *   `boundedTranslate`, so simultaneous pinch+pan and pinch-then-pan both stay
 *   consistent. `panDelta` is zeroed when the pan finalizes unless the pinch
 *   is still active (one finger lifting mid-pinch must not drop the pan).
 *
 * DOUBLE-TAP RESET: `Animated.parallel` of three `Animated.timing`s with
 * `useNativeDriver: true` back to identity; the JS mirror (`current`) is set
 * to identity immediately so a gesture starting mid-animation captures the
 * identity base (a tiny visual jump is possible in that rare race — the
 * in-flight animation is stopped on the next gesture begin).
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
import React, { useCallback, useRef } from "react";
import {
  Animated,
  LayoutChangeEvent,
  Platform,
} from "react-native";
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
  focalZoomUpdate,
} from "@/domain";

/** Duration of the double-tap reset-to-identity animation (ms). */
const RESET_DURATION_MS = 250;

interface ZoomableViewProps {
  /** The document ScrollView (and everything inside it). */
  children: React.ReactNode;
}

export default function ZoomableView({ children }: ZoomableViewProps) {
  // Animated transform values — written with the NATIVE driver.
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const txAnim = useRef(new Animated.Value(0)).current;
  const tyAnim = useRef(new Animated.Value(0)).current;

  // JS mirror of the current transform. This is the source of truth every
  // gesture base is captured from (reading values back from native-driven
  // Animated.Values is unreliable, and a setState per gesture frame would
  // re-render the whole document tree — refs keep this component silent).
  const current = useRef({ scale: 1, tx: 0, ty: 0 }).current;
  // Viewport size (untransformed layout size) for boundedTranslate.
  const viewport = useRef({ w: 0, h: 0 }).current;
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
  // Live two-finger pan translation (0 between gestures — see composition
  // notes in the header).
  const panDelta = useRef({ x: 0, y: 0 }).current;
  const pinchActive = useRef(false);
  const panActive = useRef(false);
  const resetAnim = useRef<Animated.CompositeAnimation | null>(null);

  const write = useCallback(
    (scale: number, tx: number, ty: number) => {
      current.scale = scale;
      current.tx = tx;
      current.ty = ty;
      scaleAnim.setValue(scale);
      txAnim.setValue(tx);
      tyAnim.setValue(ty);
    },
    [current, scaleAnim, txAnim, tyAnim],
  );

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      viewport.w = e.nativeEvent.layout.width;
      viewport.h = e.nativeEvent.layout.height;
    },
    [viewport],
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
      // Compose with the live two-finger pan translation, then bound.
      const composed = boundedTranslate(
        next.tx + panDelta.x,
        next.ty + panDelta.y,
        next.scale,
        viewport.w,
        viewport.h,
      );
      write(next.scale, composed.x, composed.y);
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
    },
  });

  // ------------------------------------------------------------------ pan
  const pan = usePanGesture({
    // TWO-finger pan only: a one-finger drag never activates this handler,
    // so normal document scrolling is untouched (minPointers: 2).
    minPointers: 2,
    disableReanimated: true,
    onBegin: () => {
      resetAnim.current?.stop();
      resetAnim.current = null;
      panActive.current = true;
    },
    onUpdate: (e) => {
      // Spec: incremental from the base captured at gesture begin, drift-free.
      // Between gestures panDelta is 0, so `current - panDelta` IS the base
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
    onFinalize: () => {
      panActive.current = false;
      // Bake the translation into the absolute state (every write already
      // stored the composed value in `current`) and clear the live delta —
      // unless the pinch is still active (see the pinch onFinalize note).
      if (!pinchActive.current) {
        panDelta.x = 0;
        panDelta.y = 0;
      }
    },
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

  const zoomGesture = useSimultaneousGestures(pinch, pan, tap);

  // Web guard: RNGH's web support for this hook/detector combination is
  // limited in this stack — render plain children on web (no zoom gestures).
  if (Platform.OS === "web") {
    return <>{children}</>;
  }

  return (
    <GestureDetector gesture={zoomGesture}>
      <Animated.View
        style={{
          flex: 1,
          // Scale around the TOP-LEFT so the rendered canvas is exactly
          // `screen = scale * q + translate` — the coordinate model the
          // domain focal-zoom math assumes (RN's default origin is "center",
          // which would add a ~(1 - k) * center/2 drift to the plain
          // formula; see report.md).
          transformOrigin: "left top",
          // Translate first in the array = applied last to the point (CSS
          // semantics): translate values stay in unscaled screen px at any
          // zoom, matching the pan/focal math.
          transform: [
            { translateX: txAnim },
            { translateY: tyAnim },
            { scale: scaleAnim },
          ],
        }}
        onLayout={handleLayout}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
