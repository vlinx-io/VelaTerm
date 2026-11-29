//! Touch pull-to-refresh controller for scrollable mobile lists.
//!
//! Activates only when a single touch begins at `scrollTop <= 0` and drags downward with vertical
//! dominance. Applies damped resistance, fires a single haptic tick when crossing the release
//! threshold, and triggers `onRefresh` on touch release.

import { useCallback, useRef, useState, type TouchEvent } from "react";
import { triggerHaptic } from "./haptics";

export const PULL_THRESHOLD_PX = 56;
const MAX_PULL_PX = 92;
const DAMPING = 0.45;

export function usePullToRefresh({
  enabled = true,
  loading = false,
  onRefresh,
}: {
  enabled?: boolean;
  loading?: boolean;
  onRefresh?: () => Promise<unknown> | void;
}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const gesture = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    crossed: boolean;
  }>({ active: false, startX: 0, startY: 0, crossed: false });

  const reset = useCallback(() => {
    gesture.current.active = false;
    gesture.current.crossed = false;
    setPullDistance(0);
  }, []);

  const onTouchStart = useCallback(
    (e: TouchEvent<HTMLElement>) => {
      if (!enabled || !onRefresh || loading || refreshing || e.touches.length !== 1) {
        gesture.current.active = false;
        return;
      }
      if (e.currentTarget.scrollTop > 0) {
        gesture.current.active = false;
        return;
      }
      const touch = e.touches[0];
      gesture.current = {
        active: true,
        startX: touch.clientX,
        startY: touch.clientY,
        crossed: false,
      };
    },
    [enabled, loading, onRefresh, refreshing],
  );

  const onTouchMove = useCallback(
    (e: TouchEvent<HTMLElement>) => {
      if (!gesture.current.active || e.touches.length !== 1) return;
      if (e.currentTarget.scrollTop > 0) {
        reset();
        return;
      }
      const touch = e.touches[0];
      const dx = touch.clientX - gesture.current.startX;
      const dy = touch.clientY - gesture.current.startY;
      if (dy <= 0) {
        if (pullDistance > 0) setPullDistance(0);
        gesture.current.crossed = false;
        return;
      }
      if (Math.abs(dx) > dy * 0.85 && pullDistance === 0) {
        gesture.current.active = false;
        return;
      }
      const damped = Math.min(MAX_PULL_PX, Math.round(dy * DAMPING));
      const nextCrossed = damped >= PULL_THRESHOLD_PX;
      if (nextCrossed && !gesture.current.crossed) {
        gesture.current.crossed = true;
        triggerHaptic("selection");
      } else if (!nextCrossed && gesture.current.crossed) {
        gesture.current.crossed = false;
      }
      setPullDistance(damped);
    },
    [pullDistance, reset],
  );

  const onTouchEnd = useCallback(() => {
    if (!gesture.current.active) return;
    const shouldRefresh = gesture.current.crossed && Boolean(onRefresh) && !loading && !refreshing;
    reset();
    if (!shouldRefresh || !onRefresh) return;
    setRefreshing(true);
    void Promise.resolve(onRefresh()).finally(() => {
      setRefreshing(false);
    });
  }, [loading, onRefresh, refreshing, reset]);

  return {
    pullDistance,
    armed: pullDistance >= PULL_THRESHOLD_PX,
    refreshing: refreshing || (loading && pullDistance > 0),
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: reset,
    },
  };
}
