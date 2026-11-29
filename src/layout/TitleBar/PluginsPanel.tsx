//! Settings > Plugins panel: install from archive, link local dev directory, enable/disable,
//! hot-reload, and uninstall external plugins.

import { useEffect, useState } from "react";
import Icons from "../../components/Icons";
import { Alert } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { useT } from "../../i18n";
import {
  pluginCapabilities,
  pluginInstallArchive,
  pluginLinkDev,
  pluginReload,
  pluginSetEnabled,
  pluginUninstall,
  type PluginSummary,
} from "../../ipc/plugins";
import { env, platform } from "../../platform";
import { PluginIcon } from "../../plugins/PluginViews";
import { refreshPlugins, usePlugins } from "../../plugins/host";
import { SectionTitle } from "./settingsParts";
import "./plugins-panel.css";

type ActionMode = null | "archive" | "dev";

export function PluginsPanel() {
  const t = useT();
  const plugins = usePlugins();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ActionMode>(null);
  const [pathInput, setPathInput] = useState("");
  const [confirmUninstall, setConfirmUninstall] = useState<PluginSummary | null>(null);
  const [removeData, setRemoveData] = useState(false);
  const [canManage, setCanManage] = useState(!env.isBrowser || env.isElectron);

  useEffect(() => {
    void pluginCapabilities()
      .then((c) => setCanManage(Boolean(c.editable)))
      .catch(() => {});
  }, []);

  const runAction = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await refreshPlugins();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const pickArchive = async () => {
    setError(null);
    if (env.hasNativeHost) {
      try {
        const picked = await platform.dialog.pickFile({
          title: t("plugins.installArchive"),
          filters: [{ name: "VelaTerm Plugin", extensions: ["vlxplugin", "zip"] }],
        });
        if (picked) {
          await runAction("__install__", () => pluginInstallArchive(picked));
        }
        return;
      } catch {
        // Fall through to manual path input if native dialog is unavailable.
      }
    }
    setMode("archive");
    setPathInput("");
  };

  const pickDevDir = async () => {
    setError(null);
    if (env.hasNativeHost) {
      try {
        const picked = await platform.dialog.pickDirectory();
        if (picked) {
          await runAction("__link__", () => pluginLinkDev(picked));
        }
        return;
      } catch {
        // Fall through to manual path input.
      }
    }
    setMode("dev");
    setPathInput("");
  };

  const submitManualPath = async () => {
    const trimmed = pathInput.trim();
    if (!trimmed || !mode) return;
    if (mode === "archive") {
      await runAction("__install__", () => pluginInstallArchive(trimmed));
    } else {
      await runAction("__link__", () => pluginLinkDev(trimmed));
    }
    setMode(null);
    setPathInput("");
  };

  const statusLabel = (p: PluginSummary): string => {
    switch (p.status) {
      case "running":
        return t("plugins.statusRunning");
      case "starting":
        return t("plugins.statusStarting");
      case "disabled":
        return t("plugins.statusDisabled");
      case "error":
        return t("plugins.statusError");
      default:
        return t("plugins.statusStopped");
    }
  };

  const statusBadgeVariant = (p: PluginSummary) => {
    switch (p.status) {
      case "running":
        return "success" as const;
      case "starting":
        return "warning" as const;
      case "error":
        return "destructive" as const;
      default:
        return "secondary" as const;
    }
  };

  return (
    <div className="plugins-panel flex flex-col gap-3">
      <SectionTitle>{t("plugins.title")}</SectionTitle>
      <p className="m-0 text-[12px] leading-relaxed text-muted-foreground">
        {t("plugins.subtitle")}
      </p>

      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={busyId !== null}
            onClick={() => void pickArchive()}
          >
            {t("plugins.installArchive")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busyId !== null}
            onClick={() => void pickDevDir()}
          >
            {t("plugins.linkDev")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busyId !== null}
            onClick={() => void runAction("__refresh__", () => refreshPlugins())}
          >
            {t("common.refresh")}
          </Button>
        </div>
      ) : (
        <Alert className="bg-muted/50 py-2 text-[11.5px] text-muted-foreground">
          {t("plugins.localOnlyHint")}
        </Alert>
      )}

      {mode && (
        <Card className="gap-2 bg-muted/40 p-3">
          <span className="text-[11.5px] font-medium text-foreground">
            {mode === "archive" ? t("plugins.archivePathPrompt") : t("plugins.devPathPrompt")}
          </span>
          <div className="flex items-center gap-1.5">
            <Input
              type="text"
              className="plugins-panel-path-input h-[var(--sh-ctrl-h-sm,26px)]"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              placeholder={mode === "archive" ? "/path/to/plugin.vlxplugin" : "/path/to/plugin-dir"}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitManualPath();
                if (e.key === "Escape") setMode(null);
              }}
            />
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={!pathInput.trim() || busyId !== null}
              onClick={() => void submitManualPath()}
            >
              {t("common.confirm")}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setMode(null)}>
              {t("common.cancel")}
            </Button>
          </div>
        </Card>
      )}

      {error && (
        <Alert variant="destructive" className="break-words py-2 text-[11.5px]">
          {error}
        </Alert>
      )}

      {plugins.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-[12px] text-muted-foreground">
          {t("plugins.empty")}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {plugins.map((p) => {
            const busy = busyId === p.id;
            return (
              <Card key={p.id} className="gap-2 p-3">
                <div className="flex items-center gap-2">
                  <PluginIcon plugin={p} size={16} />
                  <span className="text-[13px] font-semibold text-foreground">
                    {p.name}
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-[11px] text-muted-foreground">
                    v{p.version}
                  </span>
                  <Badge variant="outline" className="text-[10.5px]">
                    {p.source === "dev" ? t("plugins.sourceDev") : t("plugins.sourceInstalled")}
                  </Badge>
                  <Badge variant={statusBadgeVariant(p)} className="ml-auto text-[10.5px]">
                    {statusLabel(p)}
                  </Badge>
                </div>

                {p.description && (
                  <div className="text-[11.5px] leading-relaxed text-muted-foreground">
                    {p.description}
                  </div>
                )}

                <div className="break-words font-[family-name:var(--font-mono)] text-[10.5px] text-muted-foreground">
                  {p.path}
                </div>

                {(p.cli.length > 0 || p.ptySchemes.length > 0 || p.skills.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {p.cli.map((c) => (
                      <Badge key={`cli-${c}`} variant="secondary" className="font-[family-name:var(--font-mono)] text-[10.5px]">
                        CLI: {c}
                      </Badge>
                    ))}
                    {p.ptySchemes.map((s) => (
                      <Badge key={`pty-${s}`} variant="secondary" className="font-[family-name:var(--font-mono)] text-[10.5px]">
                        PTY: {s}://
                      </Badge>
                    ))}
                    {p.skills.map((sk) => (
                      <Badge key={`skill-${sk}`} variant="secondary" className="font-[family-name:var(--font-mono)] text-[10.5px]">
                        Skill: {sk}
                      </Badge>
                    ))}
                  </div>
                )}

                {p.lastError && (
                  <div className="break-words text-[11px] text-destructive">
                    {p.lastError}
                  </div>
                )}

                {canManage && (
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant={p.enabled ? "outline" : "default"}
                      size="xs"
                      disabled={busy}
                      onClick={() =>
                        void runAction(p.id, () => pluginSetEnabled(p.id, !p.enabled))
                      }
                    >
                      {p.enabled ? t("plugins.disable") : t("plugins.enable")}
                    </Button>
                    {p.enabled && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={busy}
                        onClick={() => void runAction(p.id, () => pluginReload(p.id))}
                      >
                        <Icons.restart size={12} /> {t("plugins.reload")}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="destructive-outline"
                      size="xs"
                      disabled={busy}
                      onClick={() => {
                        setConfirmUninstall(p);
                        setRemoveData(false);
                      }}
                    >
                      {t("plugins.uninstall")}
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {confirmUninstall && (
        <Alert variant="destructive" className="flex-col gap-2.5">
          <span className="text-[12px] font-semibold text-foreground">
            {t("plugins.uninstallConfirm", confirmUninstall.name)}
          </span>
          <label className="flex cursor-pointer select-none items-center gap-2 text-[11.5px] text-muted-foreground">
            <Checkbox
              checked={removeData}
              onCheckedChange={(checked) => setRemoveData(checked === true)}
            />
            {t("plugins.removeData")}
          </label>
          <div className="flex gap-1.5">
            <Button
              type="button"
              variant="destructive"
              size="xs"
              disabled={busyId !== null}
              onClick={async () => {
                const target = confirmUninstall;
                setConfirmUninstall(null);
                await runAction(target.id, () => pluginUninstall(target.id, removeData));
              }}
            >
              {t("plugins.uninstall")}
            </Button>
            <Button type="button" variant="outline" size="xs" onClick={() => setConfirmUninstall(null)}>
              {t("common.cancel")}
            </Button>
          </div>
        </Alert>
      )}
    </div>
  );
}
