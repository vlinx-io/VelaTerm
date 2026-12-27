//! Login gate for browser remote access:
//! - Desktop Tauri clients render the application directly.
//! - Browser clients use token authentication. A successful response supplies a session token stored in
//!   this window's sessionStorage, sent as `?token=` for WebSocket and an Authorization header for HTTP.
//!   Cookies are intentionally unused because they are shared across windows by domain, ignore ports,
//!   and previously caused one SSH window to overwrite another's credentials. `/api/me` likewise accepts
//!   only this window's token.
//! - If credentials expire and a submitted or injected password is available, silently log in again and
//!   reconnect. Return to the login page only when the password is rejected, usually after a server restart.
//!
//! This gate must wrap App because App calls loadTree over WebSocket as soon as it mounts, while the
//! WebSocket upgrade requires authentication. Mount App only after obtaining a token.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "../i18n";
import { recordRequestError } from "../ipc/reqLog";
import { apiUrl, isShareSurface } from "../ipc/shareBase";
import { remoteText } from "../sharing/remoteApi";
import {
  emitNative,
  isRemoteWindow,
  isTauri,
  listenNative,
  remoteConnectionKind,
  remoteSshSession,
} from "../ipc/transport";
import { wsClient } from "../ipc/wsClient";
import { isMobileView } from "../mobile/detect";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Checkbox } from "../components/ui/checkbox";
import { Input } from "../components/ui/input";
import "./login-gate.css";

type NativeLogin = { savePassword(password: string): Promise<void>; back(): void };
function nativeLogin() {
  return (window as { __VELATERM_LOGIN__?: NativeLogin }).__VELATERM_LOGIN__;
}

type Phase =
  | "checking"
  | "need-login"
  | "need-pairing"
  | "auth-failed"
  | "share-unavailable"
  | "ready";

/** Extract a session token from a login response and give it to wsClient. It is this window's sole
 * credential, persisted in sessionStorage across refreshes and sent in WebSocket URLs and HTTP headers.
 * Response-body tokens avoid unreadable HttpOnly cookies, cross-window sharing, and WKWebView cookie
 * timing races. A 200 response without a token is a login failure because no cookie fallback remains. */
async function captureSessionToken(r: Response): Promise<boolean> {
  try {
    const body = (await r.json()) as { token?: string };
    if (body && typeof body.token === "string" && body.token) {
      wsClient.setSessionToken(body.token);
      return true;
    }
  } catch {
    /* Fall through to common failure handling. */
  }
  // A successful response without a token indicates an outdated or faulty server. Since tokens are the
  // only credential, log the diagnostic and keep the caller on the login page.
  recordRequestError("login", "server did not return a session token (server too old?)");
  return false;
}

export function LoginGate({ children }: { children: ReactNode }) {
  const t = useT();
  // Desktop clients and passwordless E2EE pairing links (`#pair=` with `np: true`) enter immediately;
  // password-protected E2EE pairing links proceed to the password page for second-factor verification.
  const [phase, setPhase] = useState<Phase>(
    isTauri || wsClient.isPasswordlessPairing()
      ? "ready"
      : wsClient.isPairingMode()
        ? "need-login"
        : "checking",
  );
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [remember, setRemember] = useState(true);
  const [visible, setVisible] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const pendingPassword = useRef<string | null>(null);
  const failedPassword = useRef<string | null>(null);
  const native = nativeLogin();
  const nativeMenu = (window as { __VELATERM_CONNECTION_MENU__?: boolean }).__VELATERM_CONNECTION_MENU__;
  const canBack = !!native || !!nativeMenu || window.history.length > 1;
  const [narrow, setNarrow] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const resize = () => setNarrow(window.innerWidth < 768);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const persistPassword = async (value: string) => {
    setSaving(true);
    try {
      await nativeLogin()?.savePassword(value);
      failedPassword.current = null;
      setSaveError(false);
    } catch {
      failedPassword.current = value;
      setSaveError(true);
    } finally { setSaving(false); }
  };
  useEffect(() => {
    if (!nativeLogin() || isTauri) return;
    // Pairing is authenticated only after the encrypted handshake succeeds.
    return wsClient.onConnState(state => {
      if (state !== "online" || pendingPassword.current === null) return;
      const value = pendingPassword.current;
      pendingPassword.current = null;
      void persistPassword(value);
    });
  }, []);
  // Refs expose current relogin state to mount-time listeners: passwordRef tracks the injected or
  // submitted password, phaseRef lets tunnel credential updates avoid duplicate logins when App is
  // already mounted, reloginBusy prevents concurrent attempts, reloginRejected suppresses retries
  // after explicit rejection until new credentials arrive, and sshReconnectRequested prevents
  // looping host tunnel-refresh kicks when credentials are rejected.
  const passwordRef = useRef("");
  const phaseRef = useRef<Phase>(phase);
  const reloginBusy = useRef(false);
  const reloginRejected = useRef(false);
  const sshReconnectRequested = useRef(false);
  useEffect(() => {
    passwordRef.current = password;
  }, [password]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Ask the desktop host to re-read remote credentials (run.json / vlx-local-link.json) and rebuild
  // the SSH tunnel when a previously injected password is rejected after a remote server restart.
  const requestSshCredentialRefresh = (force = false) => {
    if (!isRemoteWindow || !remoteSshSession || remoteConnectionKind !== "ssh") return;
    if (!force && sshReconnectRequested.current) return;
    sshReconnectRequested.current = true;
    void emitNative("vlx://ssh-reconnect", { session: remoteSshSession }).catch(() => {});
  };

  // Receive fresh SSH service passwords delivered after tunnel rebuilds or in-place server restarts.
  // When stuck on the login screen (where ConnectionBanner's socket reauth is not active), exchange
  // the fresh password for a session token and return straight to the application.
  useEffect(() => {
    if (isTauri || !isRemoteWindow || !remoteSshSession || remoteConnectionKind !== "ssh") return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void listenNative<{ session: string; state: string; password?: string }>(
      "ssh://tunnel-state",
      (payload) => {
        if (payload.session !== remoteSshSession || payload.state !== "up" || !payload.password) return;
        const freshPw = payload.password;
        (window as unknown as { __VLX_AUTOLOGIN__?: { password?: string } }).__VLX_AUTOLOGIN__ = {
          password: freshPw,
        };
        passwordRef.current = freshPw;
        setPassword(freshPw);
        setError("");
        reloginRejected.current = false;
        sshReconnectRequested.current = false;
        // When already mounted, ConnectionBanner performs wsClient.reauthenticateWithPassword.
        if (phaseRef.current === "ready" || reloginBusy.current) return;
        reloginBusy.current = true;
        void (async () => {
          try {
            const r = await fetch(apiUrl("/api/login"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ password: freshPw }),
            });
            if (r.ok && (await captureSessionToken(r))) {
              wsClient.forceReconnect();
              setPhase("ready");
            }
          } catch {
            /* Stay on the login screen; reconnect backoff or manual retry can recover. */
          } finally {
            reloginBusy.current = false;
          }
        })();
      },
    )
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  // Handle lost credentials or E2EE authentication failure in three ways. E2EE `e2ee_error` cannot
  // distinguish a bad password, expired pairing token, or disabled device, so show a terminal message
  // requesting a new pairing link rather than prompting endlessly. Token sessions with a password
  // silently relogin and reconnect, unless the password is rejected. Without a password, return to login.
  useEffect(() => {
    if (isTauri) return;
    return wsClient.onAuthLost((reason) => {
      if(isShareSurface){setPhase("share-unavailable");return;}
      pendingPassword.current = null;
      failedPassword.current = null;
      setSaveError(false);
      setVisible(false);
      if (wsClient.isPairingMode()) {
        // Server-side login throttling is temporary, not a credential failure: return to the
        // password form with the rate-limit message (the same key the HTTP 429 path uses below)
        // instead of the terminal "link expired" guidance.
        if (reason === "rate_limited") {
          setError(t("login.rateLimited"));
          setPhase("need-login");
          return;
        }
        setPhase("auth-failed");
        return;
      }
      const pw = passwordRef.current;
      if (pw && !reloginBusy.current && !reloginRejected.current) {
        reloginBusy.current = true;
        void (async () => {
          try {
            const r = await fetch(apiUrl("/api/login"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ password: pw }),
            });
            if (r.ok && (await captureSessionToken(r))) {
              sshReconnectRequested.current = false;
              wsClient.reconnectNow();
              setPhase("ready");
              return;
            }
            if (r.status === 429) {
              // Rate limiting is temporary, not a credential failure: show the rate-limit message
              // and do NOT latch reloginRejected, so a later attempt can succeed after it expires.
              setError(t("login.rateLimited"));
            } else {
              // Explicit rejection usually means the server restarted with another password; stop
              // retrying the stale credential and ask the SSH host once for fresh credentials.
              reloginRejected.current = true;
              requestSshCredentialRefresh();
            }
          } catch {
            /* Let reconnect backoff handle network failure; recovery will invoke onAuthLost again. */
          } finally {
            reloginBusy.current = false;
          }
          setPhase((prev) => (prev === "need-pairing" ? prev : "need-login"));
        })();
        return;
      }
      // need-pairing is terminal for a pairing-required server without pairing data. Preserve it instead
      // of flashing its guidance and falling through to a password page after a stray WebSocket rejection.
      setPhase((prev) => (prev === "need-pairing" ? prev : "need-login"));
    });
  }, []);

  useEffect(() => {
    if (isTauri) return;
    // E2EE pairing has no session token to probe; proceed directly to the second-factor password page.
    if (wsClient.isPairingMode()) return;

    // For a bare address, first ask whether this server requires pairing. LanTls browser access shows
    // pairing-link guidance without a password form; plaintext loopback/LAN modes use password login.
    const proceedPlaintext = () => {
      // Session restoration recognizes only this window's sessionStorage token. Enter immediately when
      // the server accepts it; otherwise log in, possibly through the next effect's injected password.
      // Never admit a window through shared cookies that another window can overwrite.
      const token = wsClient.getSessionToken();
      if (!token) {
        setPhase("need-login");
        return;
      }
      fetch(apiUrl("/api/me"), { headers: wsClient.authHeaders() })
        .then((r) => setPhase(r.ok ? "ready" : "need-login"))
        .catch(() => setPhase("need-login"));
    };

    fetch(apiUrl("/api/mode"))
      .then((r) => (r.ok ? r.json() : { requirePairing: false }))
      .then(
        (cfg: {
          requirePairing?: boolean;
          share?: boolean;
          e2eeKey?: string;
        }) => {
          if (cfg.share && cfg.e2eeKey) {
            // Public share surface: the relay authorized this grant, so pair with the host key reported
            // by the server and skip password login entirely.
            wsClient.setSharePairing(cfg.e2eeKey);
            setPhase("ready");
            return;
          }
          if (cfg.requirePairing) setPhase("need-pairing");
          else proceedPlaintext();
        },
      )
      .catch(() => proceedPlaintext());
  }, []);

  // `__VLX_AUTOLOGIN__` avoids manual entry. SSH windows receive a one-time random password over the
  // tunnel and loopback token flow; URL remote windows receive the connection-panel password for the
  // second E2EE handshake factor.
  useEffect(() => {
    if (isTauri) return;
    const auto = (window as { __VLX_AUTOLOGIN__?: { password?: string } })
      .__VLX_AUTOLOGIN__;
    const pw = auto && typeof auto.password === "string" ? auto.password : "";
    if (!pw) return;
    setPassword(pw);
    // For URL-based E2EE pairing, pass the password to wsClient as the second factor and mount App so
    // connection triggers handshake verification. onAuthLost reports failure through the same path as
    // manual submission. There is no session token or `/api/login` request.
    if (wsClient.isPairingMode()) {
      wsClient.setPairingPassword(pw);
      setPhase("ready");
      return;
    }
    void (async () => {
      try {
        const r = await fetch(apiUrl("/api/login"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pw }),
        });
        if (r.ok && (await captureSessionToken(r))) {
          reloginRejected.current = false;
          sshReconnectRequested.current = false;
          setPhase("ready");
        } else if (r.status !== 429) {
          requestSshCredentialRefresh();
        }
      } catch {
        /* Stay on the password page for manual recovery when automatic login fails. */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || submitting) return;
    setSubmitting(true);
    setError("");
    // In E2EE pairing, give wsClient the password as a second factor. Mounting App initiates handshake;
    // onAuthLost returns here on failure. No `/api/login` or cookie is involved.
    if (wsClient.isPairingMode()) {
      pendingPassword.current = native ? (remember ? password : "") : null;
      wsClient.setPairingPassword(password);
      setSubmitting(false);
      setPhase("ready");
      return;
    }
    try {
      const r = await fetch(apiUrl("/api/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (r.ok) {
        if (await captureSessionToken(r)) {
          reloginRejected.current = false;
          sshReconnectRequested.current = false;
          if (native) await persistPassword(remember ? password : "");
          setPhase("ready");
        } else setError(t("login.failed"));
      } else if (r.status === 429) {
        // Rate-limited by the backend after repeated failures; "wrong password" would mislead here.
        setError(t("login.rateLimited"));
      } else {
        setError(t("login.wrongPassword"));
        requestSshCredentialRefresh(true);
      }
    } catch {
      setError(t("login.failed"));
    } finally {
      setSubmitting(false);
    }
  };

  if (phase === "share-unavailable") return <div className="login-screen"><div className="login-content">
    <section className="login-card" role="alert" style={{display:"flex",flexDirection:"column",gap:16}}>
      <p>{remoteText("Connection interrupted or access revoked. Reconnect to continue.")}</p>
      <a href="/account">{remoteText("Account")}</a>
    </section>
  </div></div>;

  if (phase === "ready") return <>{children}{saveError && (
    <div className="login-save-error" role="alert">
      <span>{t("login.passwordSaveFailed")}</span>
      <button type="button" disabled={saving} onClick={() => {
        if (failedPassword.current !== null) void persistPassword(failedPassword.current);
      }}>{t("common.retry")}</button>
      <button type="button" onClick={() => { failedPassword.current = null; setSaveError(false); }}>{t("common.close")}</button>
    </div>
  )}</>;

  const back = () => {
    pendingPassword.current = null;
    if (native) native.back();
    else if (nativeMenu) window.location.assign("velaterm-ui://connections");
    else window.history.back();
  };
  // Preserve the established desktop password screen. Mobile layouts and native mobile hosts use the mobile card.
  if (!narrow && !native && !nativeMenu && !isMobileView()) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-background">
        {phase === "checking" ? (
          <div className="text-ui text-muted-foreground">{t("login.connecting")}</div>
        ) : (
          <Card className="w-[min(340px,calc(100vw-32px))] p-6 shadow-[var(--sh-shadow-md)]">
            <form onSubmit={submit} className="flex flex-col gap-3.5">
              {phase === "need-login" ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-[30px] place-items-center rounded-md bg-primary font-extrabold text-primary-foreground">
                      V
                    </span>
                    <div>
                      <div className="text-ui-lg font-bold leading-tight text-foreground">VelaTerm</div>
                      <div className="text-ui-xs text-muted-foreground">{t("login.remoteAccess")}</div>
                    </div>
                  </div>
                  <div className="text-ui-sm text-muted-foreground">{t("login.desc")}</div>
                  <Input
                    type="password"
                    value={password}
                    placeholder={t("login.passwordPlaceholder")}
                    autoFocus
                    autoComplete="current-password"
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-9 text-ui-md"
                  />
                  <Button type="submit" variant="default" size="lg" disabled={submitting || !password} className="w-full">
                    {submitting ? t("login.connecting") : t("login.connect")}
                  </Button>
                  {error && (
                    <Alert variant="destructive" className="justify-center py-2 text-center text-ui-sm">
                      {error}
                    </Alert>
                  )}
                </>
              ) : (
                <>
                  <div className="text-ui-lg font-bold text-foreground">VelaTerm</div>
                  <div className="text-ui-md leading-relaxed text-muted-foreground">
                    {t(phase === "need-pairing" ? "login.pairingRequired" : "login.authFailed")}
                  </div>
                  {phase === "auth-failed" && (
                    <Button
                      type="button"
                      variant="default"
                      size="lg"
                      className="w-full"
                      onClick={() => {
                        setError("");
                        setPhase("need-login");
                      }}
                    >
                      {t("common.retry")}
                    </Button>
                  )}
                </>
              )}
            </form>
          </Card>
        )}
      </div>
    );
  }
  const hostLabel = (() => {
    const injectedTitle = (
      window as Window & { __VELATERM_CONNECTION_TITLE__?: string }
    ).__VELATERM_CONNECTION_TITLE__?.trim();
    const hostname = window.location.hostname;
    const isLoopback = hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]" || hostname === "localhost";
    if (isLoopback) return injectedTitle || "";
    return injectedTitle || window.location.host;
  })();
  return (
    <div className="login-screen">
      {canBack && <nav className="login-navigation">
        <button type="button" onClick={back}>{t("mobile.back")}</button>
      </nav>}
      <main className="login-content">
        <section className="login-card" aria-label={t("login.remoteAccess")}>
          <div className="login-brand">
            <img
              className="login-logo"
              src={apiUrl("/velaterm-light.svg")}
              alt=""
              width={28}
              height={28}
              draggable={false}
              style={{
                ["--brand-logo-light" as string]: `url("${apiUrl("/velaterm-light.svg")}")`,
                ["--brand-logo-dark" as string]: `url("${apiUrl("/velaterm-dark.svg")}")`,
              }}
            />
            <strong>VelaTerm</strong>
          </div>
          <h1>{t("login.remoteAccess")}</h1>
          {hostLabel && <p className="login-host">{hostLabel}</p>}
          {phase === "checking" ? <p role="status">{t("login.connecting")}</p> :
          phase === "need-pairing" ? <p role="status">{t("login.pairingRequired")}</p> :
          phase === "auth-failed" ? <>
            <p role="alert">{t("login.authFailed")}</p>
            <button className="login-submit" type="button" onClick={() => {setError(""); setPhase("need-login");}}>{t("common.retry")}</button>
          </> : <form onSubmit={submit}>
            <p className="login-description">{t("login.desc")}</p>
            <label className="login-label" htmlFor="remote-password">{t("login.passwordPlaceholder")}</label>
            <div className="login-password">
              <Input id="remote-password" name="password" type={visible ? "text" : "password"}
                value={password} placeholder={t("login.passwordPlaceholder")} autoComplete="current-password"
                autoCapitalize="none" spellCheck={false} enterKeyHint="go" required
                aria-invalid={!!error} aria-describedby={error ? "login-error" : undefined}
                onChange={e => {setPassword(e.target.value); setError("");}} />
              <Button type="button" variant="outline" size="sm" className="login-visibility" aria-pressed={visible}
                onClick={() => setVisible(!visible)}>{t(visible ? "login.hidePassword" : "login.showPassword")}</Button>
            </div>
            {native && <label className="login-remember"><Checkbox checked={remember}
              onCheckedChange={next => setRemember(next === true)} />{t("connect.rememberPassword")}</label>}
            {error && <p id="login-error" className="login-error" role="alert">{error}</p>}
            <Button className="login-submit" variant="default" type="submit" disabled={submitting || !password}>
              {submitting ? t("login.connecting") : t("login.connect")}
            </Button>
          </form>}
        </section>
      </main>
    </div>
  );
}
