//! Settings > Plugins panel: install from archive, link local dev directory, enable/disable,
//! hot-reload, and uninstall external plugins.

import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import Icons from "../../components/Icons";
import { Alert } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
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
import { uploadTempFile } from "../../ipc/transfer";
import { env, platform } from "../../platform";
import { PluginIcon } from "../../plugins/PluginViews";
import { refreshPlugins, usePlugins } from "../../plugins/host";
import { SectionTitle } from "./settingsParts";
import "./plugins-panel.css";

const FolderPickerModal = lazy(() =>
  import("../../remote/FolderPickerModal").then((m) => ({ default: m.FolderPickerModal })),
);

type ActionMode = null | "archive" | "dev";

export function PluginsPanel({
  allowBuiltinDevLink = false,
}: {
  allowBuiltinDevLink?: boolean;
} = {}) {
  const t = useT();
  const plugins = usePlugins();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ActionMode>(null);
  const [pathInput, setPathInput] = useState("");
  const [showDevPicker, setShowDevPicker] = useState(false);
  const [linkTarget, setLinkTarget] = useState<PluginSummary | null>(null);
  const archiveFileRef = useRef<HTMLInputElement | null>(null);
  const [confirmUninstall, setConfirmUninstall] = useState<PluginSummary | null>(null);
  const [removeData, setRemoveData] = useState(false);
  const [uninstallError, setUninstallError] = useState<string | null>(null);
  const removeDataId = useId();
  const [canManage, setCanManage] = useState(!env.isBrowser || env.isElectron);
  const isLocalDesktop = env.isTauri || env.isElectron;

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

  const handleConfirmUninstall = async () => {
    if (!confirmUninstall || busyId !== null) return;
    const target = confirmUninstall;
    setBusyId(target.id);
    setError(null);
    setUninstallError(null);
    try {
      await pluginUninstall(target.id, removeData);
      await refreshPlugins();
      setConfirmUninstall(null);
    } catch (e) {
      setUninstallError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const pickArchive = async () => {
    setError(null);
    if (isLocalDesktop) {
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

  const uploadArchiveFile = async (file: File) => {
    await runAction("__install__", async () => {
      const remotePath = await uploadTempFile(file);
      await pluginInstallArchive(remotePath);
    });
    setMode(null);
    setPathInput("");
  };

  const linkDevDir = async (dir: string, target: PluginSummary | null) => {
    const opts = {
      ...(target ? { expectedId: target.id } : {}),
      allowBuiltinOverride: Boolean(target) || allowBuiltinDevLink,
    };
    await runAction(target?.id ?? "__link__", () => pluginLinkDev(dir, opts));
  };

  const pickDevDir = async (target: PluginSummary | null = null) => {
    setError(null);
    if (isLocalDesktop) {
      try {
        const picked = await platform.dialog.pickDirectory();
        if (picked) {
          await linkDevDir(picked, target);
        }
        return;
      } catch {
        // Fall through to server/manual picker.
      }
    }
    setLinkTarget(target);
    setShowDevPicker(true);
  };

  const submitManualPath = async () => {
    const trimmed = pathInput.trim();
    if (!trimmed || !mode) return;
    if (mode === "archive") {
      await runAction("__install__", () => pluginInstallArchive(trimmed));
    } else {
      await linkDevDir(trimmed, linkTarget);
    }
    setMode(null);
    setPathInput("");
    setLinkTarget(null);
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
      <p className="m-0 text-ui-sm leading-relaxed text-muted-foreground">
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
            onClick={() => void pickDevDir(null)}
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
        <Alert className="bg-muted/50 py-2 text-ui-sm text-muted-foreground">
          {t("plugins.localOnlyHint")}
        </Alert>
      )}

      {mode && (
        <Card className="gap-2 bg-muted/40 p-3">
          <span className="text-ui-sm font-medium text-foreground">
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
            {mode === "archive" && !isLocalDesktop && (
              <>
                <input
                  ref={archiveFileRef}
                  type="file"
                  accept=".vlxplugin,.zip"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void uploadArchiveFile(file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyId !== null}
                  onClick={() => archiveFileRef.current?.click()}
                >
                  {t("plugins.uploadArchive")}
                </Button>
              </>
            )}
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

      {showDevPicker && (
        <Suspense fallback={null}>
          <FolderPickerModal
            title={linkTarget ? `${t("plugins.linkDev")} (${linkTarget.name})` : t("plugins.linkDev")}
            confirmLabel={t("common.confirm")}
            zIndex={400}
            onChoose={async (dir) => {
              const target = linkTarget;
              setShowDevPicker(false);
              setLinkTarget(null);
              await linkDevDir(dir, target);
            }}
            onCancel={() => {
              setShowDevPicker(false);
              setLinkTarget(null);
            }}
          />
        </Suspense>
      )}

      {error && (
        <Alert variant="destructive" className="break-words py-2 text-ui-sm">
          {error}
        </Alert>
      )}

      {plugins.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-ui-sm text-muted-foreground">
          {t("plugins.empty")}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {plugins.map((p) => {
            const busy = busyId === p.id;
            const isBuiltin = p.source === "bundled" || Boolean(p.builtin);
            const isBuiltinDevOverride = !isBuiltin && p.source === "dev" && Boolean(p.hasBundled);
            return (
              <Card key={p.id} className="gap-2 p-3">
                <div className="flex items-center gap-2">
                  <PluginIcon plugin={p} size={16} />
                  <span className="text-ui-md font-semibold text-foreground">
                    {p.name}
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-ui-xs text-muted-foreground">
                    v{p.version}
                  </span>
                  <Badge variant={isBuiltin ? "secondary" : "outline"} className="text-ui-xs">
                    {isBuiltin
                      ? t("plugins.sourceBuiltin")
                      : p.source === "dev"
                        ? t("plugins.sourceDev")
                        : t("plugins.sourceInstalled")}
                  </Badge>
                  <Badge variant={statusBadgeVariant(p)} className="ml-auto text-ui-xs">
                    {statusLabel(p)}
                  </Badge>
                </div>

                {p.description && (
                  <div className="text-ui-sm leading-relaxed text-muted-foreground">
                    {p.description}
                  </div>
                )}

                <div className="break-words font-[family-name:var(--font-mono)] text-ui-xs text-muted-foreground">
                  {p.path}
                </div>

                {(p.cli.length > 0 || p.ptySchemes.length > 0 || p.skills.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {p.cli.map((c) => (
                      <Badge key={`cli-${c}`} variant="secondary" className="font-[family-name:var(--font-mono)] text-ui-xs">
                        CLI: {c}
                      </Badge>
                    ))}
                    {p.ptySchemes.map((s) => (
                      <Badge key={`pty-${s}`} variant="secondary" className="font-[family-name:var(--font-mono)] text-ui-xs">
                        PTY: {s}://
                      </Badge>
                    ))}
                    {p.skills.map((sk) => (
                      <Badge key={`skill-${sk}`} variant="secondary" className="font-[family-name:var(--font-mono)] text-ui-xs">
                        Skill: {sk}
                      </Badge>
                    ))}
                  </div>
                )}

                {p.lastError && (
                  <div className="break-words text-ui-xs text-destructive">
                    {p.lastError}
                  </div>
                )}

                {canManage && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {!isBuiltin && !isBuiltinDevOverride && (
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
                    )}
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
                    {(isBuiltin || isBuiltinDevOverride) && allowBuiltinDevLink && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={busy}
                        onClick={() => void pickDevDir(p)}
                      >
                        {t("plugins.linkDev")}
                      </Button>
                    )}
                    {isBuiltinDevOverride && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={busy}
                        onClick={() =>
                          void runAction(p.id, () => pluginUninstall(p.id, false))
                        }
                      >
                        {t("plugins.restoreBuiltin")}
                      </Button>
                    )}
                    {!isBuiltin && !isBuiltinDevOverride && (
                      <Button
                        type="button"
                        variant="destructive-outline"
                        size="xs"
                        disabled={busy}
                        onClick={() => {
                          setConfirmUninstall(p);
                          setRemoveData(false);
                          setUninstallError(null);
                        }}
                      >
                        {t("plugins.uninstall")}
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={confirmUninstall !== null}
        onOpenChange={(open) => {
          if (!open && busyId === null) {
            setConfirmUninstall(null);
            setUninstallError(null);
          }
        }}
      >
        {confirmUninstall && (
          <DialogContent
            showCloseButton={false}
            overlayClassName="z-[1200]"
            className="z-[1201] max-w-[min(420px,calc(100vw-32px))]"
            {...(confirmUninstall.path ? {} : { "aria-describedby": undefined })}
            onEscapeKeyDown={(e) => {
              if (busyId !== null) e.preventDefault();
            }}
            onPointerDownOutside={(e) => {
              if (busyId !== null) e.preventDefault();
            }}
            onKeyDown={(e) => {
              // Keep Escape scoped to this dialog so the underlying SettingsModal stays open.
              if (e.key === "Escape") e.stopPropagation();
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {t("plugins.uninstallConfirm", confirmUninstall.name)}
              </DialogTitle>
              {confirmUninstall.path && (
                <DialogDescription className="break-all font-[family-name:var(--font-mono)] text-ui-xs">
                  {confirmUninstall.path}
                </DialogDescription>
              )}
            </DialogHeader>

            <label
              htmlFor={removeDataId}
              className="flex cursor-pointer select-none items-center gap-2.5 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-ui-sm text-foreground"
            >
              <Checkbox
                id={removeDataId}
                checked={removeData}
                disabled={busyId !== null}
                onCheckedChange={(checked) => setRemoveData(checked === true)}
              />
              <span>{t("plugins.removeData")}</span>
            </label>

            {uninstallError && (
              <Alert variant="destructive" className="break-words py-2 text-ui-sm">
                {uninstallError}
              </Alert>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyId !== null}
                onClick={() => {
                  setConfirmUninstall(null);
                  setUninstallError(null);
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busyId !== null}
                onClick={() => void handleConfirmUninstall()}
              >
                {t("plugins.uninstall")}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
