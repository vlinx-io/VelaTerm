import { useEffect, useId, useState } from "react";
import Icons from "../../components/Icons";
import Select from "../../components/Select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { getLocale, useT } from "../../i18n";
import { copyText } from "../../ipc/info";
import { siteUrl, useServerRegion } from "../../ipc/serverRegion";
import { invoke } from "../../ipc/transport";
import { platform } from "../../platform";
import { sharingText } from "../../sharing/copy";
import { remoteDevices, type RemoteDevice } from "../../sharing/remoteApi";
import "./public-sharing.css";

interface Options {
  options: { scopes: string[] };
  projects: { id: string; name: string }[];
  sessions: { id: string; name: string; projectId: string; projectName: string }[];
}

interface IssuedAuthCode {
  id: string;
  code: string;
  expiresAt: string;
  expiresInSec?: number;
}

type Translate = (message: string) => string;

const AUTH_CODE_ERROR_KEYS: Record<string, string> = {
  account_auth_code_invalid: "authCode.invalid",
  account_auth_code_rate_limited: "authCode.rateLimited",
  account_auth_code_invalid_request: "authCode.invalidRequest",
  account_already_linked: "authCode.alreadyLinked",
  account_auth_required: "authCode.authRequired",
  account_service_unavailable: "The request failed. Check the account service and try again.",
};

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
  const secs = String(clamped % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function authCodeErrorMessage(err: unknown, t: Translate): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  const trimmed = raw.trim();
  if (Object.prototype.hasOwnProperty.call(AUTH_CODE_ERROR_KEYS, trimmed)) {
    return t(AUTH_CODE_ERROR_KEYS[trimmed]);
  }
  const localizedValues = Object.values(AUTH_CODE_ERROR_KEYS).map((k) => t(k));
  if (localizedValues.includes(trimmed)) {
    return trimmed;
  }
  return t("The request failed. Check the account service and try again.");
}

function scopeLabel(scope: string, t: Translate) {
  return t(scope === "machine" ? "remote.workspace" : scope);
}

function ScopeIcon({ scope, size = 18 }: { scope: string; size?: number }) {
  const Icon = scope === "machine" ? Icons.monitor : scope === "project" ? Icons.project :
    scope === "session" ? Icons.bot : Icons.share;
  return <Icon aria-hidden="true" size={size} />;
}

export function PublicSharingPanel() {
  useT();
  const region = useServerRegion();
  const siteHost = region === "cn" ? "velaterm.cn" : "velaterm.com";
  const t = (message: string) => sharingText(message, getLocale());
  const scopeGroupId = useId();
  const [account, setAccount] = useState<{ id: string; displayName: string } | null>(null);
  const [linked, setLinked] = useState(false);
  const [offline, setOffline] = useState(false);
  const [ready, setReady] = useState(false);
  const [linking, setLinking] = useState(false);
  const [publicKey, setPublicKey] = useState("");
  const [links, setLinks] = useState<RemoteDevice["access"]>([]);
  const [options, setOptions] = useState<Options | null>(null);
  const [scope, setScope] = useState("");
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState("");
  const [codeSubmitting, setCodeSubmitting] = useState(false);
  const [authCode, setAuthCode] = useState<IssuedAuthCode | null>(null);
  const [authCodeExpired, setAuthCodeExpired] = useState(false);
  const [authCodeCopied, setAuthCodeCopied] = useState(false);
  const [authCodeError, setAuthCodeError] = useState("");
  const [authCodeBusy, setAuthCodeBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  async function refresh() {
    setError("");
    try {
      const status = await invoke<{
        linked: boolean;
        offline?: boolean;
        deviceId?: string;
        origin?: string;
        account?: { id: string; displayName: string };
      }>("public_account_status");
      setLinked(status.linked);
      setOffline(Boolean(status.offline));
      setAccount(status.account ?? null);
      if (!status.linked || status.offline) {
        setOptions(null);
        setLinks([]);
        return;
      }
      const [nextOptions, devices] = await Promise.all([
        invoke<Options>("public_remote_options"),
        remoteDevices(),
      ]);
      setOptions(nextOptions);
      setLinks(devices.find((device) => device.id === status.deviceId)?.access ?? []);
    } finally {
      setReady(true);
    }
  }

  useEffect(() => {
    void refresh().catch(() => setError(t("remote.load_failed")));
  }, [region]);

  useEffect(() => {
    if (!linking) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 10 * 60 * 1000;
    async function poll() {
      try {
        const status = await invoke<{ linked: boolean }>("public_account_poll");
        if (stopped) return;
        if (status.linked) {
          setLinking(false);
          // Notify other account views only when linking succeeds, never during a status read.
          window.dispatchEvent(new Event("public-account-changed"));
          await refresh();
          return;
        }
        if (Date.now() >= deadline) {
          setLinking(false);
          setError(t("The request failed. Check the account service and try again."));
          return;
        }
        timer = setTimeout(() => void poll(), 2000);
      } catch {
        if (!stopped) {
          setLinking(false);
          setError(t("The request failed. Check the account service and try again."));
        }
      }
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [linking]);

  useEffect(() => {
    if (!authCode) return;
    const expiresMs = Date.parse(authCode.expiresAt);
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (!Number.isNaN(expiresMs) && expiresMs <= current) {
        setAuthCode(null);
        setAuthCodeCopied(false);
        setAuthCodeExpired(true);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [authCode?.id, authCode?.expiresAt]);

  useEffect(() => {
    if (!authCodeCopied) return;
    const timer = setTimeout(() => setAuthCodeCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [authCodeCopied]);

  async function redeemCode(event: React.FormEvent) {
    event.preventDefault();
    const value = codeInput.trim();
    if (!value || busy || codeSubmitting) return;
    setCodeSubmitting(true);
    setCodeError("");
    setError("");
    try {
      await invoke("public_account_redeem_code", { code: value });
      setCodeInput("");
      setLinking(false);
      window.dispatchEvent(new Event("public-account-changed"));
      await refresh();
    } catch (err) {
      setCodeError(authCodeErrorMessage(err, t));
    } finally {
      setCodeSubmitting(false);
    }
  }

  async function generateAuthCode() {
    if (busy || authCodeBusy) return;
    setAuthCodeBusy(true);
    setAuthCodeError("");
    try {
      const issued = await invoke<IssuedAuthCode>("public_account_auth_code_create");
      setNowMs(Date.now());
      setAuthCode(issued);
      setAuthCodeExpired(false);
      setAuthCodeCopied(false);
    } catch (err) {
      setAuthCodeError(authCodeErrorMessage(err, t));
    } finally {
      setAuthCodeBusy(false);
    }
  }

  async function revokeAuthCode() {
    if (!authCode || busy || authCodeBusy) return;
    setAuthCodeBusy(true);
    setAuthCodeError("");
    try {
      await invoke("public_account_auth_code_revoke", { id: authCode.id });
      setAuthCode(null);
      setAuthCodeExpired(false);
      setAuthCodeCopied(false);
    } catch (err) {
      setAuthCodeError(authCodeErrorMessage(err, t));
    } finally {
      setAuthCodeBusy(false);
    }
  }

  async function copyAuthCode() {
    if (!authCode?.code) return;
    try {
      await copyText(authCode.code);
      setAuthCodeCopied(true);
    } catch {
      // Clipboard copy failures are ignored silently so the code remains selectable.
    }
  }

  const authCodeRemainingSec = authCode
    ? Math.max(0, Math.ceil((Date.parse(authCode.expiresAt) - nowMs) / 1000))
    : 0;

  async function action(
    job: () => Promise<void>,
    failure = t("The request failed. Check the account service and try again."),
  ) {
    setBusy(true);
    setError("");
    try {
      await job();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const targets = scope === "project" ? options?.projects ?? [] :
    scope === "session" ? options?.sessions ?? [] : [];
  const canSubmit = Boolean(scope) && (scope === "machine" || Boolean(target)) && !busy;

  return (
    <section className="public-sharing" aria-labelledby="public-sharing-title">
      <header className="public-sharing-hero">
        <span className="public-sharing-hero-icon"><Icons.share aria-hidden="true" size={19} /></span>
        <div>
          <h3 id="public-sharing-title">{t("remote.title")}</h3>
          <p>{t("remote.intro")}</p>
        </div>
      </header>

      {error && (
        <div className="public-sharing-error" role="alert">
          <Icons.info aria-hidden="true" size={16} />
          <span>{error}</span>
          <button
            className="public-sharing-button public-sharing-button-compact"
            disabled={busy}
            type="button"
            onClick={() => void action(refresh, t("remote.load_failed"))}
          >
            {t("projects.retry")}
          </button>
        </div>
      )}

      {!ready ? (
        <div className="public-sharing-loading" role="status">
          <span className="public-sharing-spinner" aria-hidden="true" />
          {t("Loading…")}
        </div>
      ) : !linked ? (
        <div className="public-sharing-sections">
          <div className="public-sharing-login">
            <span className="public-sharing-login-icon"><Icons.account aria-hidden="true" size={20} /></span>
            <div className="public-sharing-login-copy">
              <strong>{t("Sign in to VelaTerm")}</strong>
              <p>{t("remote.login")}</p>
            </div>
            <button
              className="public-sharing-button public-sharing-button-primary"
              disabled={busy || linking || codeSubmitting}
              type="button"
              onClick={() => void action(async () => {
                const result = await invoke<{ url: string; publicKey: string }>("public_account_link", { name: "VelaTerm" });
                setPublicKey(result.publicKey);
                await platform.opener.openExternal(result.url);
                setLinking(true);
              })}
            >
              <Icons.account aria-hidden="true" size={15} />
              {t("Sign in to VelaTerm")}
            </button>
            {linking && <p className="public-sharing-login-status" role="status">{t("login.wait")}</p>}
            {linking && (
              <details className="public-sharing-login-details">
                <summary>{t("login.details")}</summary>
                <code>{publicKey}</code>
              </details>
            )}
          </div>

          <section className="public-sharing-card public-sharing-code-login" aria-labelledby="public-sharing-code-login-title">
            <div className="public-sharing-section-heading">
              <span className="public-sharing-section-icon"><Icons.key aria-hidden="true" size={15} /></span>
              <h4 id="public-sharing-code-login-title">{t("authCode.signInTitle")}</h4>
            </div>
            <p className="public-sharing-auth-code-intro">
              {t("authCode.signInIntro").replace("velaterm.com", siteHost)}
            </p>
            {codeError && (
              <div className="public-sharing-inline-error" role="alert">
                <Icons.info aria-hidden="true" size={15} />
                <span>{codeError}</span>
              </div>
            )}
            <form className="public-sharing-code-form" onSubmit={(event) => void redeemCode(event)}>
              <input
                aria-label={t("authCode.title")}
                autoComplete="one-time-code"
                className="public-sharing-code-input"
                disabled={busy || codeSubmitting}
                placeholder={t("authCode.placeholder")}
                spellCheck={false}
                type="text"
                value={codeInput}
                onChange={(event) => {
                  setCodeInput(event.target.value);
                  if (codeError) setCodeError("");
                }}
              />
              <button
                className="public-sharing-button public-sharing-button-primary"
                disabled={!codeInput.trim() || busy || codeSubmitting}
                type="submit"
              >
                {t(codeSubmitting ? "authCode.submitting" : "authCode.submit")}
              </button>
            </form>
          </section>
        </div>
      ) : offline ? (
        <div className="public-sharing-sections">
          <section className="public-sharing-card public-sharing-offline" aria-labelledby="public-sharing-offline-title">
            <div className="public-sharing-section-heading">
              <span className="public-sharing-section-icon"><Icons.info aria-hidden="true" size={16} /></span>
              <h4 id="public-sharing-offline-title">{t("account.offlineTitle")}</h4>
            </div>
            <p className="public-sharing-auth-code-intro">
              {t("account.offlineBody").replace("{server}", siteHost)}
            </p>
            <div className="public-sharing-auth-code-actions">
              <button
                className="public-sharing-button public-sharing-button-primary"
                disabled={busy}
                type="button"
                onClick={() => void action(refresh, t("remote.load_failed"))}
              >
                {t("projects.retry")}
              </button>
              <button
                className="public-sharing-button"
                disabled={busy}
                type="button"
                onClick={() => void action(async () => {
                  await invoke("public_account_logout", { localOnly: true });
                  setLinked(false);
                  setOffline(false);
                  setAccount(null);
                  setOptions(null);
                  setLinks([]);
                  setAuthCode(null);
                  setAuthCodeExpired(false);
                  setAuthCodeCopied(false);
                  setAuthCodeError("");
                  window.dispatchEvent(new Event("public-account-changed"));
                })}
              >
                {t("account.signOutLocal")}
              </button>
            </div>
            <p className="public-sharing-auth-code-warning">{t("account.signOutLocalHint")}</p>
          </section>
        </div>
      ) : (
        <div className="public-sharing-sections">
          {account && (
            <section className="public-sharing-account" aria-label={t("Account")}>
              <span className="public-sharing-account-avatar"><Icons.account aria-hidden="true" size={18} /></span>
              <div className="public-sharing-account-identity">
                <strong>{account.displayName}</strong>
                <span>{t("Account ID:")} <code>{account.id}</code></span>
              </div>
              <div className="public-sharing-account-actions">
                <a
                  className="public-sharing-button"
                  href={siteUrl("/account", region)}
                  rel="noreferrer"
                  target="_blank"
                  onClick={(event) => {
                    event.preventDefault();
                    void platform.opener.openExternal(event.currentTarget.href);
                  }}
                >
                  {t("Account")}
                  <Icons.external aria-hidden="true" size={13} />
                </a>
                <button
                  className="public-sharing-button"
                  disabled={busy}
                  type="button"
                  onClick={() => void action(async () => {
                    await invoke("public_account_logout");
                    setLinked(false);
                    setOffline(false);
                    setAccount(null);
                    setOptions(null);
                    setLinks([]);
                    setAuthCode(null);
                    setAuthCodeExpired(false);
                    setAuthCodeCopied(false);
                    setAuthCodeError("");
                    window.dispatchEvent(new Event("public-account-changed"));
                  })}
                >
                  {t("Sign out")}
                </button>
              </div>
              <p className="public-sharing-account-hint">{t("projects.logout_hint")}</p>
            </section>
          )}

          <section className="public-sharing-card public-sharing-auth-code" aria-labelledby="public-sharing-auth-code-title">
            <div className="public-sharing-section-heading">
              <span className="public-sharing-section-icon"><Icons.key aria-hidden="true" size={15} /></span>
              <h4 id="public-sharing-auth-code-title">{t("authCode.title")}</h4>
            </div>
            <p className="public-sharing-auth-code-intro">{t("authCode.generateIntro")}</p>
            {authCodeError && (
              <div className="public-sharing-inline-error" role="alert">
                <Icons.info aria-hidden="true" size={15} />
                <span>{authCodeError}</span>
              </div>
            )}
            {authCode ? (
              <div className="public-sharing-auth-code-active">
                <div className="public-sharing-auth-code-display">
                  <code className="public-sharing-auth-code-value">{authCode.code}</code>
                  <button
                    className="public-sharing-button public-sharing-button-primary"
                    disabled={busy || authCodeBusy}
                    type="button"
                    onClick={() => void copyAuthCode()}
                  >
                    {authCodeCopied ? <Icons.check aria-hidden="true" size={14} /> : <Icons.copy aria-hidden="true" size={14} />}
                    {t(authCodeCopied ? "authCode.copied" : "authCode.copy")}
                  </button>
                </div>
                <p className="public-sharing-auth-code-countdown">
                  {t("authCode.expiresIn").replace("{time}", formatCountdown(authCodeRemainingSec))}
                </p>
                <div className="public-sharing-auth-code-actions">
                  <button
                    className="public-sharing-button"
                    disabled={busy || authCodeBusy}
                    type="button"
                    onClick={() => void generateAuthCode()}
                  >
                    {t("authCode.regenerate")}
                  </button>
                  <button
                    className="public-sharing-button"
                    disabled={busy || authCodeBusy}
                    type="button"
                    onClick={() => void revokeAuthCode()}
                  >
                    {t("authCode.revoke")}
                  </button>
                </div>
                <p className="public-sharing-auth-code-warning">{t("authCode.securityNote")}</p>
              </div>
            ) : (
              <div className="public-sharing-auth-code-idle">
                {authCodeExpired && <p className="public-sharing-auth-code-expired">{t("authCode.expired")}</p>}
                <button
                  className="public-sharing-button public-sharing-button-primary"
                  disabled={busy || authCodeBusy}
                  type="button"
                  onClick={() => void generateAuthCode()}
                >
                  <Icons.key aria-hidden="true" size={14} />
                  {t("authCode.generate")}
                </button>
              </div>
            )}
          </section>

          {options && (
            <section className="public-sharing-card" aria-labelledby="public-sharing-create-title">
              <div className="public-sharing-section-heading">
                <span className="public-sharing-section-icon"><Icons.plus aria-hidden="true" size={16} /></span>
                <h4 id="public-sharing-create-title">{t("remote.enable")}</h4>
              </div>
              <form onSubmit={(event) => {
                event.preventDefault();
                if (!canSubmit) return;
                void action(async () => {
                  await invoke("public_account_remote_enable", {
                    scope,
                    targetId: scope === "machine" ? null : target,
                  });
                  await refresh();
                });
              }}>
                <fieldset>
                  <legend>{t("Scope")}</legend>
                  <RadioGroup
                    className="public-sharing-scope-options"
                    value={scope}
                    disabled={busy}
                    onValueChange={(next) => {
                      setScope(next);
                      setTarget("");
                    }}
                  >
                    {options.options.scopes.map((value, index) => (
                      <label
                        className={scope === value ? "is-selected" : ""}
                        key={value}
                        htmlFor={`${scopeGroupId}-${index}`}
                      >
                        <RadioGroupItem
                          disabled={busy}
                          id={`${scopeGroupId}-${index}`}
                          value={value}
                          className="sr-only"
                        />
                        <span className="public-sharing-scope-icon"><ScopeIcon scope={value} /></span>
                        <strong>{scopeLabel(value, t)}</strong>
                        <span className="public-sharing-scope-check"><Icons.check aria-hidden="true" size={13} /></span>
                      </label>
                    ))}
                  </RadioGroup>
                </fieldset>

                {scope && scope !== "machine" && (
                  <label className="public-sharing-target">
                    <span>{scopeLabel(scope, t)}</span>
                    <Select
                      width="100%"
                      disabled={busy}
                      value={target}
                      ariaLabel={scopeLabel(scope, t)}
                      onChange={setTarget}
                      options={[
                        { value: "", label: t("Select…") },
                        ...targets.map((item) => ({
                          value: item.id,
                          label: "projectName" in item ? `${item.projectName} / ${item.name}` : item.name,
                        })),
                      ]}
                    />
                  </label>
                )}

                <div className="public-sharing-form-actions">
                  <button
                    className="public-sharing-button public-sharing-button-primary"
                    disabled={!canSubmit}
                    type="submit"
                  >
                    <Icons.share aria-hidden="true" size={15} />
                    {t("remote.enable")}
                  </button>
                </div>
              </form>
            </section>
          )}

          {options && (
            <section className="public-sharing-card" aria-labelledby="public-sharing-active-title">
              <div className="public-sharing-section-heading">
                <span className="public-sharing-section-icon"><Icons.globe aria-hidden="true" size={16} /></span>
                <h4 id="public-sharing-active-title">{t("remote.active")}</h4>
                <span className="public-sharing-count" aria-label={`${links.length}`}>{links.length}</span>
              </div>
              {links.length === 0 ? (
                <div className="remote-enabled-empty">
                  <span><Icons.share aria-hidden="true" size={20} /></span>
                  <p>{t("remote.empty")}</p>
                </div>
              ) : (
                <div className="remote-enabled-list">
                  {links.map((link) => (
                    <div className="remote-enabled-item" key={link.id}>
                      <span className="remote-enabled-icon"><ScopeIcon scope={link.scope} /></span>
                      <div className="remote-enabled-copy">
                        <strong>{link.scope === "machine" ? t("remote.workspace") : link.name}</strong>
                        <div className="remote-enabled-meta">
                          <span className="remote-enabled-scope">{scopeLabel(link.scope, t)}</span>
                          <span className={`remote-enabled-status${link.ready ? "" : " is-pending"}`}>
                            <i aria-hidden="true" />
                            {t(link.ready ? "remote.active" : "remote.not_ready")}
                          </span>
                        </div>
                      </div>
                      <button
                        className="public-sharing-button remote-enabled-stop"
                        disabled={busy}
                        type="button"
                        onClick={() => void action(async () => {
                          await invoke("public_account_remote_disable", { id: link.id });
                          await refresh();
                        })}
                      >
                        {t("remote.disable")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </section>
  );
}
