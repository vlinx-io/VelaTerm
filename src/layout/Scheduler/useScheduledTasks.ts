//! Shared reactive hooks for scheduled tasks and live running count.

import { useCallback, useEffect, useState } from "react";
import {
  listScheduledRuns,
  listScheduledTasks,
  onSchedulerChanged,
  type ScheduledTask,
  type ScheduledTaskRun,
} from "../../ipc/scheduler";

export function useScheduledTasks(enabled = true) {
  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await listScheduledTasks();
      setTasks(list);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    let active = true;
    let unlisten: (() => void) | undefined;
    void onSchedulerChanged(() => {
      if (active) void refresh();
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});
    return () => {
      active = false;
      unlisten?.();
    };
  }, [enabled, refresh]);

  return { tasks, loading, error, refresh };
}

export function useRecentScheduledRuns(taskId?: string | null, limit = 30, enabled = true) {
  const [runs, setRuns] = useState<ScheduledTaskRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await listScheduledRuns(taskId, limit);
      setRuns(list);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [taskId, limit]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    let active = true;
    let unlisten: (() => void) | undefined;
    void onSchedulerChanged((payload) => {
      if (!active) return;
      if (taskId && payload.taskId && payload.taskId !== taskId) return;
      void refresh();
    })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => {});
    return () => {
      active = false;
      unlisten?.();
    };
  }, [enabled, refresh, taskId]);

  return { runs, loading, error, refresh };
}
