import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "../../i18n";
import {
  saveNetworkProxy,
  useNetworkProxy,
  validateProxyUrl,
} from "../../ipc/netProxy";
import { Field } from "./settingsParts";

/** Configurable outbound HTTP/HTTPS proxy and bypass list in Settings -> General. */
export function NetworkProxyField() {
  const t = useT();
  const saved = useNetworkProxy();
  const [url, setUrl] = useState(saved.url);
  const [noProxy, setNoProxy] = useState(saved.noProxy);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setUrl(saved.url);
    setNoProxy(saved.noProxy);
    setError(null);
  }, [saved.url, saved.noProxy]);

  const dirty = url.trim() !== saved.url || noProxy.trim() !== saved.noProxy;

  const commit = () => {
    if (validateProxyUrl(url) !== "ok") {
      setError(t("settings.networkProxyInvalid"));
      setSavedNotice(false);
      return;
    }
    setError(null);
    saveNetworkProxy({ url, noProxy });
    setSavedNotice(true);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, margin: "4px 0 12px" }}>
      <Field label={t("settings.networkProxy")}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", gap: 8, alignItems: "center" }}>
          <Input
            type="text"
            aria-label={t("settings.networkProxy")}
            value={url}
            placeholder={t("settings.networkProxyPlaceholder")}
            spellCheck={false}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
              setSavedNotice(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
            }}
            className="min-w-0 flex-1 font-[family-name:var(--font-mono)] text-ui-sm"
          />
          <Button type="button" variant="outline" size="sm" disabled={!dirty} onClick={commit}>
            {t("common.save")}
          </Button>
        </div>
      </Field>
      <Field label={t("settings.networkNoProxy")}>
        <Input
          type="text"
          aria-label={t("settings.networkNoProxy")}
          value={noProxy}
          placeholder={t("settings.networkNoProxyPlaceholder")}
          spellCheck={false}
          onChange={(e) => {
            setNoProxy(e.target.value);
            setError(null);
            setSavedNotice(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
          className="min-w-0 flex-1 font-[family-name:var(--font-mono)] text-ui-sm"
        />
      </Field>
      {error && (
        <p role="alert" style={{ fontSize: "var(--ui-fs-xs)", color: "var(--danger, #e5534b)", margin: 0 }}>
          {error}
        </p>
      )}
      {savedNotice && !error && !dirty && (
        <p style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)", margin: 0 }}>
          {t("settings.networkProxySaved")}
        </p>
      )}
      <p style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)", margin: 0 }}>
        {t("settings.networkProxyHint")}
      </p>
    </div>
  );
}
