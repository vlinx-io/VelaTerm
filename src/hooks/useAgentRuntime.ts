//! Reactive hooks for VelaTerm's managed agent runtime status and installation progress.

import { useCallback, useEffect, useState } from "react";
import {
  agentRuntimeCatalog,
  agentRuntimeRefresh,
  agentRuntimeStatus,
  type AgentRuntimeStatus,
} from "../ipc/commands";
import { onAgentInstallChanged, onSettingsChanged } from "../ipc/events";

function isRuntimeStatus(value: unknown): value is AgentRuntimeStatus {
  return (
    !!value &&
    typeof value === "object" &&
    "agent" in value &&
    "method" in value &&
    "available" in value
  );
}

/** Subscribe to installation status and live download/extract/verify progress for one agent. */
export function useAgentRuntimeStatus(
  agent: string | null | undefined,
  probeVersion = false,
): {
  status: AgentRuntimeStatus | null;
  refresh: () => Promise<AgentRuntimeStatus | null>;
} {
  const [status, setStatus] = useState<AgentRuntimeStatus | null>(null);

  const refresh = useCallback(async () => {
    if (!agent || agent === "terminal" || agent === "browser") {
      setStatus(null);
      return null;
    }
    try {
      const next = await agentRuntimeStatus(agent, probeVersion);
      const valid = isRuntimeStatus(next) ? next : null;
      setStatus(valid);
      return valid;
    } catch {
      return null;
    }
  }, [agent, probeVersion]);

  useEffect(() => {
    let alive = true;
    setStatus(null);
    if (!agent || agent === "terminal" || agent === "browser") return;

    const load = (withVersion: boolean) => {
      void agentRuntimeStatus(agent, withVersion)
        .then((next) => {
          if (alive && isRuntimeStatus(next)) setStatus(next);
        })
        .catch(() => {});
    };

    load(probeVersion);

    let unlistenInstall: (() => void) | null = null;
    let unlistenSettings: (() => void) | null = null;

    void Promise.resolve(
      onAgentInstallChanged(() => {
        if (alive) load(false);
      }),
    )
      .then((fn) => {
        if (!alive) fn?.();
        else unlistenInstall = fn ?? null;
      })
      .catch(() => {});

    void Promise.resolve(
      onSettingsChanged(() => {
        if (alive) load(probeVersion);
      }),
    )
      .then((fn) => {
        if (!alive) fn?.();
        else unlistenSettings = fn ?? null;
      })
      .catch(() => {});

    return () => {
      alive = false;
      unlistenInstall?.();
      unlistenSettings?.();
    };
  }, [agent, probeVersion]);

  return { status, refresh };
}

/** Subscribe to the lightweight installation catalog across all local agents. */
export function useAgentRuntimeCatalog(enabled = true): {
  items: AgentRuntimeStatus[];
  loading: boolean;
  refresh: () => Promise<void>;
  refreshEnvironment: () => Promise<void>;
} {
  const [items, setItems] = useState<AgentRuntimeStatus[]>([]);
  const [loading, setLoading] = useState(enabled);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const next = await agentRuntimeCatalog();
      if (Array.isArray(next)) setItems(next.filter(isRuntimeStatus));
    } catch {
      /* Catalog lookup is best-effort. */
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  const refreshEnvironment = useCallback(async () => {
    if (!enabled) return;
    try {
      const next = await agentRuntimeRefresh();
      if (Array.isArray(next)) setItems(next.filter(isRuntimeStatus));
    } catch {
      await refresh();
    } finally {
      setLoading(false);
    }
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const load = () => {
      void agentRuntimeCatalog()
        .then((next) => {
          if (alive && Array.isArray(next)) setItems(next.filter(isRuntimeStatus));
        })
        .catch(() => {})
        .finally(() => {
          if (alive) setLoading(false);
        });
    };
    load();

    let unlistenInstall: (() => void) | null = null;
    let unlistenSettings: (() => void) | null = null;

    void Promise.resolve(
      onAgentInstallChanged(() => {
        if (alive) load();
      }),
    )
      .then((fn) => {
        if (!alive) fn?.();
        else unlistenInstall = fn ?? null;
      })
      .catch(() => {});

    void Promise.resolve(
      onSettingsChanged(() => {
        if (alive) load();
      }),
    )
      .then((fn) => {
        if (!alive) fn?.();
        else unlistenSettings = fn ?? null;
      })
      .catch(() => {});

    return () => {
      alive = false;
      unlistenInstall?.();
      unlistenSettings?.();
    };
  }, [enabled]);

  return { items, loading, refresh, refreshEnvironment };
}
