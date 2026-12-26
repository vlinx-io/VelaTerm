//! Unified mobile terminal touch layer for scrolling (with momentum), opening the keyboard,
//! Mirror-mode pinch zoom + 2D viewport panning, long-press selection with edge auto-scroll,
//! and synchronous tap-to-detect terminal links.
//!
//! One hook exclusively owns capture listeners on the wrapper and suppresses all synthetic mouse
//! reporting to prevent competing gesture layers. Normal taps execute `onTap` synchronously inside
//! `touchend` with zero `setTimeout` delay so iOS Safari / WKWebView soft keyboard focus works.

import { useCallback, useEffect, useRef, useState } from "react";
import { focusTerminal, getTerminal } from "../terminal/registry";
import { copyText } from "../ipc/info";
import {
  handleAnchors,
  linkAt,
  order,
  pointToCell,
  screenOf,
  selectionRects,
  selectionText,
  wordAt,
  type HandleAnchor,
  type Pt,
  type Rect,
} from "./touchSelect";

/** Pixel movement threshold before a gesture becomes scrolling or viewport panning. */
const PAN_SLOP = 8;
/** Long-press duration before entering selection mode, in milliseconds. */
const LONG_PRESS_MS = 450;
/** Wrapper-relative hit radius in pixels for grabbing a selection handle. */
const HANDLE_HIT = 30;
/** Momentum scrolling velocity window, threshold, clamp, and friction constants. */
const MOMENTUM_WINDOW_MS = 100;
const MOMENTUM_MIN_VELOCITY = 0.22;
const MOMENTUM_STOP_VELOCITY = 0.03;
const MOMENTUM_MAX_VELOCITY = 4.5;
const MOMENTUM_FRICTION = 0.94;
/** Selection-handle edge auto-scroll hot zone height and max step per frame in pixels. */
const EDGE_ZONE_PX = 36;
const EDGE_MAX_STEP_PX = 12;

/** Overlay data returned for rendering selection mode. */
export interface SelectionOverlay {
  rects: Rect[];
  start: HandleAnchor | null;
  end: HandleAnchor | null;
}

export interface MirrorZoomState {
  scale: number;
  tx: number;
  ty: number;
}

export interface TouchTerminalApi {
  /** Selection overlay, or null outside selection mode. */
  overlay: SelectionOverlay | null;
  /** Copy the current selection and exit selection mode. */
  copy: () => void;
  /** Exit selection mode without copying. */
  cancel: () => void;
  /** Mirror-mode pinch-to-zoom viewport transform (`scale` in `[1, 3.5]`). */
  zoom: MirrorZoomState;
  /** Programmatically zoom to a target scale (used by the quick 2x pill in Mirror mode). */
  zoomTo: (scale: number, tx?: number, ty?: number) => void;
  /** Reset pinch zoom and pan back to 1x overview. */
  resetZoom: () => void;
  /** URL hit by a clean tap, or null when no link action bar is open. */
  activeLink: string | null;
  /** Dismiss the active link action bar. */
  dismissLink: () => void;
}

const IDENTITY_ZOOM: MirrorZoomState = { scale: 1, tx: 0, ty: 0 };

function clampZoomState(
  scale: number,
  tx: number,
  ty: number,
  width: number,
  height: number,
): MirrorZoomState {
  const clampedScale = Math.max(1, Math.min(3.5, scale));
  if (clampedScale <= 1.02) return IDENTITY_ZOOM;
  const minTx = width > 0 ? width * (1 - clampedScale) : 0;
  const minTy = height > 0 ? height * (1 - clampedScale) : 0;
  return {
    scale: clampedScale,
    tx: Math.max(minTx, Math.min(0, tx)),
    ty: Math.max(minTy, Math.min(0, ty)),
  };
}

export function useTouchTerminal(
  wrapRef: React.RefObject<HTMLDivElement | null>,
  sessionId: string,
  /** Replaces the default tap action of focusing the terminal. */
  onTap?: () => void,
  /** Enable two-finger pinch-to-zoom and zoomed 1-finger 2D pan (used in Mirror mode). */
  enablePinchZoom = false,
): TouchTerminalApi {
  const [overlay, setOverlay] = useState<SelectionOverlay | null>(null);
  const [zoom, setZoom] = useState<MirrorZoomState>(IDENTITY_ZOOM);
  const [activeLink, setActiveLink] = useState<string | null>(null);

  // Refs provide synchronous gesture and inclusive endpoint state inside listener closures; rendered data uses state.
  const startRef = useRef<Pt | null>(null);
  const endRef = useRef<Pt | null>(null);
  const overlayRef = useRef<SelectionOverlay | null>(null);
  const activeLinkRef = useRef<string | null>(null);
  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;
  const onTapRef = useRef(onTap);
  onTapRef.current = onTap;
  const pinchEnabledRef = useRef(enablePinchZoom);
  pinchEnabledRef.current = enablePinchZoom;
  const zoomRef = useRef<MirrorZoomState>(IDENTITY_ZOOM);
  const stopAnimationsRef = useRef<() => void>(() => {});

  const dismissLink = useCallback(() => {
    if (activeLinkRef.current === null) return;
    activeLinkRef.current = null;
    setActiveLink(null);
  }, []);

  const resetZoom = useCallback(() => {
    stopAnimationsRef.current();
    zoomRef.current = IDENTITY_ZOOM;
    setZoom(IDENTITY_ZOOM);
  }, []);

  const zoomTo = useCallback(
    (targetScale: number, tx = 0, ty = 0) => {
      stopAnimationsRef.current();
      const wrap = wrapRef.current;
      const r = wrap?.getBoundingClientRect();
      const next = clampZoomState(targetScale, tx, ty, r?.width ?? 0, r?.height ?? 0);
      zoomRef.current = next;
      setZoom(next);
      if (activeLinkRef.current !== null) {
        activeLinkRef.current = null;
        setActiveLink(null);
      }
    },
    [wrapRef],
  );

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const term = () => getTerminal(sessionRef.current);
    const screen = () => screenOf(wrap);

    let lastX = 0;
    let lastY = 0;
    let accX = 0;
    let accY = 0;
    let panMode: null | "scroll" | "viewport" = null;
    let longPressAt: number | null = null;
    let lpTimer: ReturnType<typeof setTimeout> | undefined;
    let dragging: "start" | "end" | null = null;
    let dragPt: { x: number; y: number } | null = null;
    let edgeSpeed = 0;
    let edgeRaf: number | null = null;
    let momentumRaf: number | null = null;
    let samples: { y: number; t: number }[] = [];
    let pinch: {
      dist: number;
      midX: number;
      midY: number;
      startScale: number;
      startTx: number;
      startTy: number;
    } | null = null;

    const stopMomentum = () => {
      if (momentumRaf !== null) {
        cancelAnimationFrame(momentumRaf);
        momentumRaf = null;
      }
    };

    const stopEdgeScroll = () => {
      edgeSpeed = 0;
      if (edgeRaf !== null) {
        cancelAnimationFrame(edgeRaf);
        edgeRaf = null;
      }
    };

    stopAnimationsRef.current = () => {
      stopMomentum();
      stopEdgeScroll();
    };

    const wrapRel = (clientX: number, clientY: number) => {
      const r = wrap.getBoundingClientRect();
      return { x: clientX - r.left, y: clientY - r.top };
    };

    /** Dispatch a synthetic wheel event scaled by the inner `.m-term-host` mirror CSS factor `k`. */
    const dispatchWheel = (deltaY: number, clientX: number, clientY: number) => {
      const xtermEl = wrap.querySelector<HTMLElement>(".xterm");
      if (!xtermEl || deltaY === 0) return;
      let k = 1;
      const tf = xtermEl.parentElement
        ? getComputedStyle(xtermEl.parentElement).transform
        : "none";
      if (tf && tf !== "none") {
        const m = tf.match(/matrix\(([^,]+),/);
        const parsed = m ? parseFloat(m[1]) : NaN;
        if (Number.isFinite(parsed) && parsed > 0) k = parsed;
      }
      xtermEl.dispatchEvent(
        new WheelEvent("wheel", {
          deltaY: deltaY / k,
          deltaMode: 0,
          bubbles: true,
          cancelable: true,
          clientX,
          clientY,
        }),
      );
    };

    /** Recompute the overlay from current endpoints and synchronize state. */
    const refresh = () => {
      const t = term();
      const sc = screen();
      const s = startRef.current;
      const e = endRef.current;
      if (!t || !sc || !s || !e) {
        overlayRef.current = null;
        setOverlay(null);
        return;
      }
      const { start, end } = order(s, e);
      const ov: SelectionOverlay = {
        rects: selectionRects(t, sc, wrap, start, end),
        ...handleAnchors(t, sc, wrap, start, end),
      };
      overlayRef.current = ov;
      setOverlay(ov);
    };

    const exitSelect = () => {
      stopEdgeScroll();
      startRef.current = null;
      endRef.current = null;
      dragging = null;
      dragPt = null;
      overlayRef.current = null;
      setOverlay(null);
    };

    const updateDragSelection = (clientX: number, clientY: number) => {
      if (!dragging) return;
      const t = term();
      const sc = screen();
      if (!t || !sc) return;
      const pt = pointToCell(t, sc, clientX, clientY);
      if (!pt) return;
      if (dragging === "start") startRef.current = pt;
      else endRef.current = pt;
      // When endpoints cross, refresh orders them and swaps the dragged identity for continuity.
      const s = startRef.current!;
      const en = endRef.current!;
      if (s[0] > en[0] || (s[0] === en[0] && s[1] > en[1])) {
        startRef.current = en;
        endRef.current = s;
        dragging = dragging === "start" ? "end" : "start";
      }
      refresh();
    };

    const updateEdgeAutoScroll = (clientX: number, clientY: number) => {
      dragPt = { x: clientX, y: clientY };
      const r = wrap.getBoundingClientRect();
      if (r.height <= 0) {
        stopEdgeScroll();
        return;
      }
      const relY = clientY - r.top;
      if (relY < EDGE_ZONE_PX) {
        const depth = (EDGE_ZONE_PX - Math.max(0, relY)) / EDGE_ZONE_PX;
        edgeSpeed = -Math.max(1.5, depth * EDGE_MAX_STEP_PX);
      } else if (relY > r.height - EDGE_ZONE_PX) {
        const depth = (EDGE_ZONE_PX - Math.max(0, r.height - relY)) / EDGE_ZONE_PX;
        edgeSpeed = Math.max(1.5, depth * EDGE_MAX_STEP_PX);
      } else {
        stopEdgeScroll();
        return;
      }
      if (edgeRaf === null) {
        const step = () => {
          if (!dragging || !dragPt || edgeSpeed === 0) {
            edgeRaf = null;
            return;
          }
          dispatchWheel(edgeSpeed, dragPt.x, dragPt.y);
          updateDragSelection(dragPt.x, dragPt.y);
          edgeRaf = requestAnimationFrame(step);
        };
        edgeRaf = requestAnimationFrame(step);
      }
    };

    const enterSelectAt = (clientX: number, clientY: number) => {
      stopMomentum();
      const t = term();
      const sc = screen();
      if (!t || !sc) return;
      const pt = pointToCell(t, sc, clientX, clientY);
      if (!pt) return;
      if (activeLinkRef.current !== null) {
        activeLinkRef.current = null;
        setActiveLink(null);
      }
      const w = wordAt(t, pt);
      startRef.current = w.start;
      endRef.current = w.end;
      dragging = null;
      refresh();
    };

    /** Whether a touch lies within a handle's hit radius. */
    const nearHandle = (clientX: number, clientY: number): "start" | "end" | null => {
      const ov = overlayRef.current;
      if (!ov) return null;
      const p = wrapRel(clientX, clientY);
      const hit = (a: HandleAnchor | null) =>
        !!a && Math.hypot(p.x - a.x, p.y - a.y) <= HANDLE_HIT;
      // Prefer the more commonly used end handle, then the start handle.
      if (hit(ov.end)) return "end";
      if (hit(ov.start)) return "start";
      return null;
    };

    const clearLongPress = () => {
      if (lpTimer) clearTimeout(lpTimer);
      lpTimer = undefined;
      longPressAt = null;
    };

    const startMomentum = (anchorX: number, anchorY: number) => {
      const now = performance.now();
      const recent = samples.filter((s) => now - s.t <= MOMENTUM_WINDOW_MS);
      if (recent.length < 2) return;
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = last.t - first.t;
      if (dt < 8) return;
      // Finger moving up (last.y < first.y) corresponds to positive wheel deltaY (scrolling down).
      let vy = (first.y - last.y) / dt;
      vy = Math.max(-MOMENTUM_MAX_VELOCITY, Math.min(MOMENTUM_MAX_VELOCITY, vy));
      if (Math.abs(vy) < MOMENTUM_MIN_VELOCITY) return;

      let prevT = now;
      const tick = (frameT: number) => {
        const stepDt = frameT > prevT ? Math.min(64, frameT - prevT) : 16.67;
        prevT = frameT > prevT ? frameT : prevT + stepDt;
        const stepY = vy * stepDt;
        if (Math.abs(stepY) > 0.01) {
          dispatchWheel(stepY, anchorX, anchorY);
        }
        vy *= Math.pow(MOMENTUM_FRICTION, stepDt / 16.67);
        if (Math.abs(vy) < MOMENTUM_STOP_VELOCITY) {
          momentumRaf = null;
          return;
        }
        momentumRaf = requestAnimationFrame(tick);
      };
      momentumRaf = requestAnimationFrame(tick);
    };

    const onTouchStart = (e: TouchEvent) => {
      stopMomentum();
      if (e.touches.length === 2 && pinchEnabledRef.current) {
        clearLongPress();
        stopEdgeScroll();
        panMode = null;
        samples = [];
        if (activeLinkRef.current !== null) {
          activeLinkRef.current = null;
          setActiveLink(null);
        }
        const a = e.touches[0];
        const b = e.touches[1];
        const dist = Math.max(1, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY));
        const r = wrap.getBoundingClientRect();
        const midX = (a.clientX + b.clientX) / 2 - r.left;
        const midY = (a.clientY + b.clientY) / 2 - r.top;
        pinch = {
          dist,
          midX,
          midY,
          startScale: zoomRef.current.scale,
          startTx: zoomRef.current.tx,
          startTy: zoomRef.current.ty,
        };
        return;
      }
      if (e.touches.length !== 1) {
        clearLongPress();
        return;
      }
      const target = e.target as HTMLElement | null;
      // Yield completely to toolbar controls; their onClick handlers perform copy/cancel/link/zoom actions.
      if (target?.closest("[data-ctl]")) return;

      const { clientX, clientY } = e.touches[0];
      lastX = clientX;
      lastY = clientY;
      accX = 0;
      accY = 0;
      panMode = null;
      samples = [{ y: clientY, t: performance.now() }];

      if (overlayRef.current) {
        // In selection mode, grab a handle to drag it; touching elsewhere exits and continues normally.
        const h = nearHandle(clientX, clientY);
        if (h) {
          dragging = h;
          dragPt = { x: clientX, y: clientY };
          return;
        }
        exitSelect();
      }
      // If movement stays below threshold, long press selects a word and turns the still-down finger
      // into an end-handle drag. The user can extend immediately, then fine-tune handles after release.
      longPressAt = clientY;
      lpTimer = setTimeout(() => {
        if (longPressAt !== null) {
          enterSelectAt(clientX, clientY);
          if (overlayRef.current) {
            dragging = "end";
            dragPt = { x: clientX, y: clientY };
          }
        }
        lpTimer = undefined;
      }, LONG_PRESS_MS);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinch && pinchEnabledRef.current) {
        e.preventDefault();
        e.stopPropagation();
        const a = e.touches[0];
        const b = e.touches[1];
        const dist = Math.max(1, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY));
        const r = wrap.getBoundingClientRect();
        const midX = (a.clientX + b.clientX) / 2 - r.left;
        const midY = (a.clientY + b.clientY) / 2 - r.top;
        const nextScale = Math.max(1, Math.min(3.5, pinch.startScale * (dist / pinch.dist)));
        const ratio = nextScale / pinch.startScale;
        const nextTx = midX - (pinch.midX - pinch.startTx) * ratio;
        const nextTy = midY - (pinch.midY - pinch.startTy) * ratio;
        const next = clampZoomState(nextScale, nextTx, nextTy, r.width, r.height);
        zoomRef.current = next;
        setZoom(next);
        return;
      }
      if (e.touches.length !== 1) return;
      const { clientX, clientY } = e.touches[0];

      // Update the corresponding endpoint while dragging a handle, plus edge auto-scrolling.
      if (dragging) {
        e.preventDefault();
        e.stopPropagation();
        updateDragSelection(clientX, clientY);
        updateEdgeAutoScroll(clientX, clientY);
        return;
      }

      // Do not scroll in selection mode unless a handle is being dragged.
      if (overlayRef.current) return;

      const dx = clientX - lastX;
      const dy = clientY - lastY;
      lastX = clientX;
      lastY = clientY;

      const canViewportPan = pinchEnabledRef.current && zoomRef.current.scale > 1.01;
      let moveX = dx;
      let moveY = dy;

      if (!panMode) {
        accX += dx;
        accY += dy;
        if (canViewportPan) {
          if (Math.hypot(accX, accY) < PAN_SLOP) return;
          panMode = "viewport";
          clearLongPress();
          moveX = accX;
          moveY = accY;
        } else {
          if (Math.abs(accY) < PAN_SLOP) return;
          panMode = "scroll";
          clearLongPress();
          moveY = accY;
        }
      }

      // Prevent native pan/bounce and xterm touch handling, also suppressing synthetic mouse events.
      e.preventDefault();
      e.stopPropagation();

      if (panMode === "viewport") {
        const r = wrap.getBoundingClientRect();
        const cur = zoomRef.current;
        const next = clampZoomState(cur.scale, cur.tx + moveX, cur.ty + moveY, r.width, r.height);
        zoomRef.current = next;
        setZoom(next);
        return;
      }

      // Vertical scroll mode: upward swipe (negative moveY) dispatches positive wheel deltaY.
      const now = performance.now();
      samples.push({ y: clientY, t: now });
      while (samples.length > 2 && now - samples[0].t > MOMENTUM_WINDOW_MS) {
        samples.shift();
      }
      dispatchWheel(-moveY, clientX, clientY);
    };

    const onTouchEnd = (e: TouchEvent) => {
      clearLongPress();
      stopEdgeScroll();
      const cancelled = e.type === "touchcancel";
      if (pinch) {
        if (e.touches.length < 2) pinch = null;
        return;
      }
      if (dragging) {
        dragging = null;
        dragPt = null;
        return;
      }
      if (panMode) {
        const prevMode = panMode;
        panMode = null;
        if (prevMode === "scroll" && !cancelled) {
          startMomentum(lastX, lastY);
        }
        samples = [];
        return;
      }
      samples = [];
      if (cancelled) return;
      if (overlayRef.current) return; // Stray touches during selection do not claim focus.
      // A clean tap checks for links synchronously and otherwise opens the keyboard immediately.
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-ctl]")) return;

      const touch = e.changedTouches?.[0];
      if (touch) {
        const t = term();
        const sc = screen();
        if (t && sc) {
          const pt = pointToCell(t, sc, touch.clientX, touch.clientY);
          const url = pt ? linkAt(t, pt) : null;
          if (url) {
            activeLinkRef.current = url;
            setActiveLink(url);
            return;
          }
        }
      }

      if (activeLinkRef.current !== null) {
        activeLinkRef.current = null;
        setActiveLink(null);
      }
      if (onTapRef.current) onTapRef.current();
      else focusTerminal(sessionRef.current);
    };

    // Consume synthetic mouse events so coordinate-encoded ghost clicks cannot trigger agent menus.
    const swallowMouse = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-ctl]")) return; // Allow toolbar button clicks.
      e.preventDefault();
      e.stopPropagation();
    };

    wrap.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    wrap.addEventListener("touchmove", onTouchMove, { capture: true, passive: false });
    wrap.addEventListener("touchend", onTouchEnd, { capture: true, passive: true });
    wrap.addEventListener("touchcancel", onTouchEnd, { capture: true, passive: true });
    for (const type of ["mousedown", "mousemove", "mouseup", "contextmenu"] as const) {
      wrap.addEventListener(type, swallowMouse, { capture: true });
    }
    return () => {
      clearLongPress();
      stopMomentum();
      stopEdgeScroll();
      wrap.removeEventListener("touchstart", onTouchStart, { capture: true });
      wrap.removeEventListener("touchmove", onTouchMove, { capture: true });
      wrap.removeEventListener("touchend", onTouchEnd, { capture: true });
      wrap.removeEventListener("touchcancel", onTouchEnd, { capture: true });
      for (const type of ["mousedown", "mousemove", "mouseup", "contextmenu"] as const) {
        wrap.removeEventListener(type, swallowMouse, { capture: true });
      }
    };
    // wrapRef is stable and sessionRef carries sessionId without reinstalling listeners.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrapRef]);

  // Clear stale selection, link bar, and animations on session changes.
  useEffect(() => {
    stopAnimationsRef.current();
    startRef.current = null;
    endRef.current = null;
    overlayRef.current = null;
    setOverlay(null);
    activeLinkRef.current = null;
    setActiveLink(null);
  }, [sessionId]);

  const cancel = useCallback(() => {
    stopAnimationsRef.current();
    startRef.current = null;
    endRef.current = null;
    overlayRef.current = null;
    setOverlay(null);
  }, []);

  const copy = useCallback(() => {
    const t = getTerminal(sessionId);
    const s = startRef.current;
    const e = endRef.current;
    if (t && s && e) {
      const { start, end } = order(s, e);
      const text = selectionText(t, start, end);
      if (text) void copyText(text);
    }
    cancel();
  }, [cancel, sessionId]);

  return { overlay, copy, cancel, zoom, zoomTo, resetZoom, activeLink, dismissLink };
}
