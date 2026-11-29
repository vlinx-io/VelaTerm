//! Full-workspace Mobile App space: Orca-inspired welcome hero with live interactive phone preview
//! (`?mobileApp=overview`) and a guided setup flow (`?mobileApp=setup`) embedding download QR,
//! LAN remote-access pairing, account remote sharing, and SSH setup instructions.

import { useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import Icons from "../../components/Icons";
import { useSuspendNativeViews } from "../../hooks/nativeViewSuspend";
import { useT } from "../../i18n";
import { siteUrl, useServerRegion } from "../../ipc/serverRegion";
import { isTauri } from "../../ipc/transport";
import { env, platform } from "../../platform";
import { useTermStore } from "../../store/termStore";
import { PublicSharingPanel } from "../TitleBar/PublicSharingPanel";
import { RemoteAccessContent } from "../TitleBar/RemoteAccessPanel";
import {
  mobileAppNavigate,
  mobileAppUrl,
  readMobileAppRoute,
  readMobileSetupMethod,
  useMobileAppLocation,
  type MobileSetupMethod,
} from "./navigation";
import { PhonePreview } from "./PhonePreview";
import "./mobile-app.css";

function AppleMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M11.182 8.273c-.015-1.56 1.273-2.31 1.331-2.347-.725-1.06-1.854-1.205-2.256-1.222-.96-.097-1.874.565-2.36.565-.487 0-1.239-.551-2.036-.536-1.048.015-2.014.61-2.553 1.549-1.09 1.89-.279 4.69.782 6.224.519.751 1.137 1.594 1.949 1.564.782-.031 1.078-.506 2.023-.506.945 0 1.211.506 2.037.49.84-.015 1.373-.766 1.888-1.519.595-.87.84-1.712.855-1.756-.019-.008-1.641-.63-1.66-2.506zM9.644 3.635c.432-.523.723-1.25.643-1.975-.622.025-1.375.415-1.82.937-.4.462-.749 1.202-.655 1.912.694.054 1.401-.352 1.832-.874z" />
    </svg>
  );
}

function AndroidMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M5.16 5.42L4.23 3.8a.3.3 0 01.11-.41.3.3 0 01.41.11l.94 1.63a5.7 5.7 0 014.62 0l.94-1.63a.3.3 0 01.41-.11.3.3 0 01.11.41l-.93 1.62A5.13 5.13 0 0113.5 9.8v.4a.5.5 0 01-.5.5H3a.5.5 0 01-.5-.5v-.4a5.13 5.13 0 012.66-4.38zM5.8 8.3a.6.6 0 100-1.2.6.6 0 000 1.2zm4.4 0a.6.6 0 100-1.2.6.6 0 000 1.2z" />
    </svg>
  );
}

export function MobileAppSpace() {
  const t = useT();
  const search = useMobileAppLocation();
  const page = readMobileAppRoute(search) ?? "overview";
  const method = readMobileSetupMethod(search);
  const region = useServerRegion();
  const downloadUrl = siteUrl("/download", region);
  const setShowMobileRail = useTermStore((s) => s.setShowMobileRail);
  const openSession = useTermStore((s) => s.openSession);
  const canHostLan = isTauri || env.isElectron;
  const canAccountShare = !env.isBrowser;

  // Hide native browser child WebViews while this full-workspace surface covers the stage.
  useSuspendNativeViews(true);

  const close = () => {
    mobileAppNavigate(mobileAppUrl(null));
  };

  const hideFromSidebar = () => {
    setShowMobileRail(false);
    mobileAppNavigate(mobileAppUrl(null));
  };

  const openDownloadPage = () => {
    void platform.opener.openExternal(downloadUrl).catch(() => {});
  };

  const selectMethod = (next: MobileSetupMethod) => {
    mobileAppNavigate(mobileAppUrl("setup", next), true);
  };

  // Escape closes the space unless focus is inside an editable form field or a nested dialog is open.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      mobileAppNavigate(mobileAppUrl(null));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <section
      className="mobile-space"
      aria-label={t("mobileApp.railTitle")}
      data-page={page}
    >
      <header className="mobile-space-topbar">
        <div className="mobile-space-topbar-left">
          {page === "setup" && (
            <button
              type="button"
              className="mobile-space-topbtn"
              onClick={() => mobileAppNavigate(mobileAppUrl("overview"))}
            >
              <Icons.arrowLeft size={13} />
              <span>{t("mobileApp.back")}</span>
            </button>
          )}
          <button
            type="button"
            className="mobile-space-topbtn"
            onClick={hideFromSidebar}
          >
            {t("mobileApp.hideFromSidebar")}
          </button>
        </div>
        <button
          type="button"
          className="mobile-space-close"
          title={t("common.close")}
          aria-label={t("common.close")}
          onClick={close}
        >
          <Icons.close size={16} />
        </button>
      </header>

      <div className="mobile-space-scroll">
        {page === "overview" ? (
          <div className="mobile-space-overview">
            <div className="mobile-space-hero">
              <div className="mobile-space-eyebrow">{t("mobileApp.eyebrow")}</div>
              <h1 className="mobile-space-headline">{t("mobileApp.headline")}</h1>
              <p className="mobile-space-subtitle">{t("mobileApp.subtitle")}</p>

              <div className="mobile-space-platforms">
                <span className="mobile-space-platforms-label">{t("mobileApp.availableOn")}</span>
                <button
                  type="button"
                  className="mobile-space-pill"
                  onClick={openDownloadPage}
                >
                  <AppleMark />
                  <span>{t("mobileApp.ios")}</span>
                </button>
                <button
                  type="button"
                  className="mobile-space-pill"
                  onClick={openDownloadPage}
                >
                  <AndroidMark />
                  <span>{t("mobileApp.android")}</span>
                </button>
              </div>

              <div className="mobile-space-cta-row">
                <button
                  type="button"
                  className="mobile-space-cta"
                  onClick={() => mobileAppNavigate(mobileAppUrl("setup", canHostLan ? "lan" : "ssh"))}
                >
                  <span>{t("mobileApp.getStarted")}</span>
                  <Icons.arrowRight size={14} />
                </button>
              </div>
            </div>

            <PhonePreview
              onSelectSession={(sessionId) => {
                openSession(sessionId);
                mobileAppNavigate(mobileAppUrl(null));
              }}
            />
          </div>
        ) : (
          <div className="mobile-space-setup">
            <div className="mobile-space-setup-head">
              <div className="mobile-space-eyebrow">{t("mobileApp.eyebrow")}</div>
              <h1 className="mobile-space-setup-title">{t("mobileApp.setupTitle")}</h1>
              <p className="mobile-space-setup-sub">{t("mobileApp.setupSubtitle")}</p>
            </div>

            <div className="mobile-space-setup-grid">
              <article className="mobile-space-card">
                <div className="mobile-space-card-head">
                  <span className="mobile-space-step-badge">{t("mobileApp.step1Badge")}</span>
                  <h2 className="mobile-space-card-title">{t("mobileApp.step1Title")}</h2>
                  <p className="mobile-space-card-desc">{t("mobileApp.step1Desc")}</p>
                </div>

                <div className="mobile-space-qr-box">
                  <div className="mobile-space-qr-canvas">
                    <QRCodeSVG value={downloadUrl} size={148} level="M" marginSize={1} />
                  </div>
                  <div className="mobile-space-qr-caption">{t("mobileApp.scanToDownload")}</div>
                  <code className="mobile-space-qr-url">{downloadUrl}</code>
                </div>

                <div className="mobile-space-download-actions">
                  <button
                    type="button"
                    className="vlx-btn vlx-btn-primary mobile-space-download-btn"
                    onClick={openDownloadPage}
                  >
                    <Icons.download size={14} />
                    <span>{t("mobileApp.openDownloads")}</span>
                    <Icons.external size={12} />
                  </button>
                  <div className="mobile-space-platform-tags">
                    <span className="mobile-space-pill static">
                      <AppleMark />
                      <span>{t("mobileApp.ios")}</span>
                    </span>
                    <span className="mobile-space-pill static">
                      <AndroidMark />
                      <span>{t("mobileApp.android")}</span>
                    </span>
                  </div>
                </div>
              </article>

              <article className="mobile-space-card mobile-space-card-connect">
                <div className="mobile-space-card-head">
                  <span className="mobile-space-step-badge">{t("mobileApp.step2Badge")}</span>
                  <h2 className="mobile-space-card-title">{t("mobileApp.step2Title")}</h2>
                  <p className="mobile-space-card-desc">{t("mobileApp.step2Desc")}</p>
                </div>

                <div className="mobile-space-tabs" role="tablist" aria-label={t("mobileApp.step2Title")}>
                  {(
                    [
                      ["lan", t("mobileApp.methodLan"), Icons.globe],
                      ["account", t("mobileApp.methodAccount"), Icons.account],
                      ["ssh", t("mobileApp.methodSsh"), Icons.terminal],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={method === id}
                      className={`mobile-space-tab${method === id ? " active" : ""}`}
                      onClick={() => selectMethod(id)}
                    >
                      <Icon size={14} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="mobile-space-tab-body" role="tabpanel">
                  {method === "lan" && (
                    canHostLan ? (
                      <RemoteAccessContent inline hideHeader />
                    ) : (
                      <div className="mobile-space-note">
                        <Icons.info size={16} />
                        <p>{t("mobileApp.lanDesktopOnly")}</p>
                      </div>
                    )
                  )}

                  {method === "account" && (
                    canAccountShare ? (
                      <PublicSharingPanel />
                    ) : (
                      <div className="mobile-space-note">
                        <Icons.info size={16} />
                        <p>{t("mobileApp.accountDesktopOnly")}</p>
                      </div>
                    )
                  )}

                  {method === "ssh" && (
                    <div className="mobile-space-ssh">
                      <h3 className="mobile-space-ssh-title">{t("mobileApp.sshTitle")}</h3>
                      <p className="mobile-space-ssh-desc">{t("mobileApp.sshDesc")}</p>
                      <ol className="mobile-space-ssh-steps">
                        <li>{t("mobileApp.sshStep1")}</li>
                        <li>{t("mobileApp.sshStep2")}</li>
                        <li>{t("mobileApp.sshStep3")}</li>
                        <li>{t("mobileApp.sshStep4")}</li>
                      </ol>
                    </div>
                  )}
                </div>
              </article>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
