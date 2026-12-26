//! Browser connection-loss banner with a clear message and immediate reconnect action.
//!
//! wsClient broadcasts status and shows this only after at least two consecutive failures, avoiding
//! transient flicker. It disappears immediately on recovery; reconnectNow bypasses backoff. Tauri IPC
//! desktop never renders it because it does not use WebSockets.
//!
//! SSH remote windows connect through a local forwarded port, so WebSocket retries cannot recover a
//! dead tunnel. ssh_remote::watch_tunnel reports rebuilding/failure through `ssh://tunnel-state`.
//! Manual reconnect also emits `vlx://ssh-reconnect` for the host, since remote contexts cannot invoke
//! app commands directly. After the tunnel returns, forceReconnect replaces any half-open old socket.

import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import {
  emitNative,
  isTauri,
  isRemoteWindow,
  listenNative,
  remoteSshSession,
  remoteConnectionKind,
} from "../ipc/transport";
import { wsClient } from "../ipc/wsClient";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";

/** Failure count before showing the banner; the first may be transient, the second is considered disconnected. */
const SHOW_AFTER_ATTEMPTS = 2;

/** Host tunnel status for SSH remote windows: reconnecting during automatic recovery, down after
 * recovery is abandoned, server-stopped when the remote headless service exited, or null when healthy. */
type TunnelState = "reconnecting" | "down" | "server-stopped" | null;

export function ConnectionBanner() {
  const t = useT();
  const [visible, setVisible] = useState(false);
  // Disable the manual action and show progress until the attempt either connects or fails again.
  const [retrying, setRetrying] = useState(false);
  const [tunnel, setTunnel] = useState<TunnelState>(null);
  // Read by the WebSocket listener, which is subscribed once and would otherwise see a stale value.
  const tunnelRef = useRef<TunnelState>(null);

  useEffect(() => {
    if (isTauri) return;
    return wsClient.onConnState((state, attempts) => {
      setVisible(state === "offline" && attempts >= SHOW_AFTER_ATTEMPTS);
      // Any resulting status settles the manual attempt, whether connected or disconnected again. With
      // the tunnel down, the socket retry fails at once; the tunnel event settles the attempt instead.
      if (tunnelRef.current === null) setRetrying(false);
    });
  }, []);

  // SSH remote windows subscribe to app-wide host tunnel events and filter by their connection session.
  useEffect(() => {
    if (!isRemoteWindow || !remoteSshSession) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void (async () => {
      try {
        // Native rather than the regular transport listen: this window's WebSocket goes to the remote
        // server, which knows nothing about the local tunnel carrying it.
        const un = await listenNative<{ session: string; state: string; password?: string }>(
          remoteConnectionKind === "wsl" ? "wsl://connection-state" : "ssh://tunnel-state",
          (payload) => {
            if (payload.session !== remoteSshSession) return;
            const s = payload.state;
            if (s === "up") {
              tunnelRef.current = null;
              setTunnel(null);
              if (payload.password) {
                (window as unknown as { __VLX_AUTOLOGIN__?: { password?: string } }).__VLX_AUTOLOGIN__ = {
                  password: payload.password,
                };
                void wsClient.reauthenticateWithPassword(payload.password);
              } else {
                // Replace the old potentially half-open socket immediately after tunnel recovery.
                wsClient.forceReconnect();
              }
            } else if (s === "reconnecting" || s === "down" || s === "server-stopped") {
              tunnelRef.current = s;
              setTunnel(s);
            }
            setRetrying(false);
          },
        );
        if (disposed) un();
        else unlisten = un;
      } catch {
        /* If the event channel is unavailable, retain the basic WebSocket banner. */
      }
    })();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  // Tunnel failures must show the banner even before a half-open WebSocket detects them.
  if (!visible && tunnel === null) return null;

  const onReconnect = () => {
    setRetrying(true);
    // Ask the host to rebuild an SSH tunnel or restart a stopped remote server in place.
    if (isRemoteWindow && remoteSshSession) {
      const eventName =
        remoteConnectionKind === "wsl"
          ? "vlx://wsl-reconnect"
          : tunnelRef.current === "server-stopped"
            ? "vlx://ssh-restart-server"
            : "vlx://ssh-reconnect";
      void (async () => {
        try {
          await emitNative(eventName, { session: remoteSshSession });
        } catch {
          // Continue with WebSocket reconnection if emitting fails; no tunnel event will settle it then.
          if (tunnelRef.current !== null) setRetrying(false);
        }
      })();
      if (tunnelRef.current === "server-stopped") return;
    }
    wsClient.reconnectNow();
  };

  const message =
    tunnel === "server-stopped"
      ? t("conn.sshServerStopped")
      : tunnel === "down"
        ? t(remoteConnectionKind === "wsl" ? "conn.wslDown" : "conn.sshDown")
        : tunnel === "reconnecting"
          ? t(remoteConnectionKind === "wsl" ? "conn.wslReconnecting" : "conn.sshReconnecting")
          : t("conn.reconnecting");

  const actionLabel = retrying
    ? t("conn.retrying")
    : tunnel === "server-stopped"
      ? t("conn.restartServer")
      : t("conn.reconnectNow");

  return (
    <Alert
      variant="destructive"
      className="fixed inset-x-0 top-0 z-[10000] items-center justify-center gap-3 rounded-none border-x-0 border-t-0 bg-destructive px-3 py-1.5 text-ui font-semibold text-destructive-foreground"
    >
      <span>{message}</span>
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={onReconnect}
        disabled={retrying}
        className="border-destructive-foreground/70 bg-transparent text-destructive-foreground hover:bg-white/15 hover:text-destructive-foreground"
      >
        {actionLabel}
      </Button>
    </Alert>
  );
}
