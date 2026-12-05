//! What Claude reports about its own run, drawn beside the composer controls.
//!
//! Each piece here is a small self-contained control: the context meter, the fast-mode switch, the MCP
//! server list, the background-task list, the two transient lines for a retry in progress and a
//! notification, and the bar for a conversation waiting to continue after a usage limit. They read `ChatExtras` and call the chat commands; the pane only passes state through.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { taskUrl } from "./taskNavigation";
import Icons from "../../../components/Icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dateLocale, useT } from "../../../i18n";
import {
  chatMcpReconnect,
  chatMcpStatus,
  chatMcpToggle,
  isTaskFinished,
  type ChatApiRetry,
  type ChatAutoContinue,
  type ChatBackgroundTask,
  type ChatExtras,
  type ChatMcpServer,
} from "../../../ipc/chat";

/** Thousands with one decimal, the way the terminal's own `/context` writes them: 31.6k, 1.0M. */
export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

/** The context figures to show, preferring the agent's own categorised answer over the last frame. */
function contextOf(extras: ChatExtras): { used: number; max: number; percentage: number } | null {
  const usage = extras.contextUsage;
  if (usage && typeof usage.totalTokens === "number" && typeof usage.maxTokens === "number" && usage.maxTokens > 0) {
    return {
      used: usage.totalTokens,
      max: usage.maxTokens,
      percentage: typeof usage.percentage === "number" ? usage.percentage : (usage.totalTokens / usage.maxTokens) * 100,
    };
  }
  if (typeof extras.contextTokens === "number" && typeof extras.contextWindow === "number" && extras.contextWindow > 0) {
    return {
      used: extras.contextTokens,
      max: extras.contextWindow,
      percentage: (extras.contextTokens / extras.contextWindow) * 100,
    };
  }
  return null;
}

/**
 * A ring that fills as the context window does, with the exact figures and the running cost in its
 * tooltip. Nothing is drawn until the agent has reported a first figure.
 */
export function UsageMeter({ extras }: { extras: ChatExtras }) {
  const t = useT();
  const context = contextOf(extras);
  if (!context) return null;
  const pct = Math.max(0, Math.min(100, context.percentage));
  const warning = extras.rateLimit?.status === "allowed_warning";
  const rejected = extras.rateLimit?.status === "rejected";
  const color = rejected || pct >= 90 ? "var(--red)" : warning || pct >= 70 ? "var(--yellow, #d9a400)" : "var(--accent)";
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const lines = [
    t("chat.usage.context", formatTokens(context.used), formatTokens(context.max), Math.round(pct)),
  ];
  if (typeof extras.totalCostUsd === "number") lines.push(t("chat.usage.cost", extras.totalCostUsd.toFixed(2)));
  const categories = extras.contextUsage?.categories ?? [];
  for (const category of categories) {
    if (category.tokens > 0) lines.push(`${category.name}: ${formatTokens(category.tokens)}`);
  }
  if (extras.rateLimit && extras.rateLimit.status !== "allowed") {
    const utilization = typeof extras.rateLimit.utilization === "number" ? Math.round(extras.rateLimit.utilization * 100) : undefined;
    const resets = extras.rateLimit.resetsAt ? new Date(extras.rateLimit.resetsAt * 1000).toLocaleString() : "";
    lines.push(
      rejected
        ? t("chat.usage.rateLimited", resets)
        : t("chat.usage.rateWarning", utilization ?? 0, resets),
    );
  }
  return (
    <span className="sv-usage" title={lines.join("\n")} aria-label={lines[0]}>
      <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
        <circle cx={8} cy={8} r={radius} fill="none" stroke="currentColor" strokeWidth={2.5} opacity={0.2} />
        <circle
          cx={8}
          cy={8}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct / 100)}
          transform="rotate(-90 8 8)"
        />
      </svg>
      <span className="sv-usage-pct">{Math.round(pct)}%</span>
    </span>
  );
}

/** A lightning mark: fast mode. Lit in the accent colour while on. */
export function FastModeChip({
  enabled,
  disabled,
  onToggle,
}: {
  enabled: boolean;
  disabled?: boolean;
  onToggle: (enabled: boolean) => void;
}) {
  const t = useT();
  return (
    <button
      className={`sv-chip sv-fast${enabled ? " sv-fast-on" : ""}`}
      title={enabled ? t("chat.fastMode.on") : t("chat.fastMode.off")}
      aria-pressed={enabled}
      disabled={disabled}
      onClick={() => onToggle(!enabled)}
    >
      <span className="sv-chip-glyph">
        <svg width={15} height={15} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M9.5 1 3 9h4.2L6 15l7-8.5H8.8L9.5 1z" />
        </svg>
      </span>
      <span className="sv-chip-label">{t("chat.fastMode.label")}</span>
    </button>
  );
}

/**
 * A chip whose menu is arbitrary content rather than a list of choices. Closes on outside click and Escape.
 *
 * `disabled` keeps the chip in the row but inert, dimmed the way a disabled `ControlChip` is: it cannot
 * open, an open menu closes, and `onOpen` is never called, so a chip whose backing process is away
 * stays where the user put it without asking anything of that process.
 */
export function ChipPopover({
  glyph,
  label,
  title,
  badge,
  className,
  width = 360,
  fitViewport = true,
  disabled = false,
  maxHeight = 440,
  open: controlledOpen,
  onOpenChange,
  children,
  onOpen,
}: {
  glyph: ReactNode;
  label: string;
  title: string;
  badge?: ReactNode;
  /** Extra classes on the chip button, for chips that show a state of their own. */
  className?: string;
  width?: number;
  fitViewport?: boolean;
  disabled?: boolean;
  /** Cap for the panel's height; content taller than this scrolls. */
  maxHeight?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  onOpen?: () => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChangeRef.current?.(next);
  };
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (disabled && open) setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, open]);
  useEffect(() => {
    if (!open) return;
    onOpen?.();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!triggerRef.current?.contains(target) && !contentRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
    // The opener runs once per opening; it is a refresh, not a subscription.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <Popover open={open} onOpenChange={(next) => (!disabled || !next) && setOpen(next)}>
      <div className="sv-chip-box" ref={triggerRef}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={className ? `sv-chip ${className}` : "sv-chip"}
            title={title}
            aria-expanded={open}
            aria-disabled={disabled || undefined}
            disabled={disabled}
            style={open ? { background: "var(--bg-hover)" } : undefined}
          >
            <span className="sv-chip-glyph">{glyph}</span>
            <span className="sv-chip-label">{label}</span>
            {badge}
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </PopoverTrigger>
      </div>
      <PopoverContent
        ref={contentRef}
        side="top"
        align="start"
        sideOffset={6}
        collisionPadding={8}
        className="sv-popover overflow-y-auto p-2"
        style={{
          width,
          maxWidth: fitViewport ? "calc(100vw - 16px)" : undefined,
          maxHeight: `min(${maxHeight}px, calc(100vh - 160px))`,
        }}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          e.stopPropagation();
          setOpen(false);
        }}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The MCP servers the agent knows, each with a switch and, when it is down, a reconnect.
 *
 * `disabled` is for the time no agent process is alive: the chip stays in the row but opens nothing and
 * asks the backend nothing, because the status request needs a running agent to answer it.
 */
export function McpChip({ sessionId, codex = false, disabled = false }: { sessionId: string; codex?: boolean; disabled?: boolean }) {
  const t = useT();
  const [servers, setServers] = useState<ChatMcpServer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const apply = (result: Promise<{ mcpServers?: ChatMcpServer[] }>, name?: string) => {
    setBusy(name ?? "*");
    setError(null);
    result
      .then((r) => setServers(r.mcpServers ?? []))
      .catch((err) => setError(String(err)))
      .finally(() => setBusy(null));
  };
  const connected = servers?.filter((s) => s.status === "connected").length;
  return (
    <ChipPopover
      glyph={<Icons.connect size={15} />}
      label="MCP"
      title={disabled ? t("chat.chipAgentNotRunning") : t("chat.mcp.tooltip")}
      // A disabled chip carries no badge: the count belongs to a process that is gone.
      badge={!disabled && connected !== undefined ? <span className="sv-chip-badge">{connected}</span> : undefined}
      width={400}
      disabled={disabled}
      onOpen={() => apply(chatMcpStatus(sessionId))}
    >
      {error ? (
        <>
          <div className="sv-popover-error" role="alert">
            {/^(?:Error: )?Unknown command: chat_mcp_(?:status|toggle|reconnect)$/.test(error)
              ? t("chat.mcp.backendUnsupported") : error}
          </div>
          <button className="sv-popover-action" disabled={busy !== null} onClick={() => apply(chatMcpStatus(sessionId))}>
            {t("common.retry")}
          </button>
        </>
      ) : servers === null ? (
        busy !== null ? <div className="sv-popover-empty">{t("chat.mcp.loading")}</div> : null
      ) : servers.length === 0 ? (
        <div className="sv-popover-empty">{t("chat.mcp.none")}</div>
      ) : (
        servers.map((server) => {
          const enabled = server.status !== "disabled";
          const down = server.status === "failed" || server.status === "disconnected";
          return (
            <div className="sv-popover-row" key={server.name}>
              <span className={`sv-mcp-dot sv-mcp-${server.status}`} aria-hidden="true" />
              <span className="sv-popover-main">
                <span className="sv-popover-title">{server.name}</span>
                <span className="sv-popover-sub">
                  {t(`chat.mcp.status.${statusKey(server.status)}` as "chat.mcp.status.connected")}
                  {server.tools?.length ? ` · ${t("chat.mcp.tools", server.tools.length)}` : ""}
                </span>
              </span>
              {down && enabled ? (
                <button
                  className="sv-popover-action"
                  disabled={busy !== null}
                  onClick={() => apply(chatMcpReconnect(sessionId, server.name), server.name)}
                >
                  {t("chat.mcp.reconnect")}
                </button>
              ) : null}
              <button
                className="sv-popover-action"
                disabled={busy !== null || server.canToggle === false}
                onClick={() => {
                  if (codex && !window.confirm(t("chat.mcp.codexScope"))) return;
                  apply(chatMcpToggle(sessionId, server.name, !enabled), server.name);
                }}
              >
                {enabled ? t("chat.mcp.disable") : t("chat.mcp.enable")}
              </button>
            </div>
          );
        })
      )}
    </ChipPopover>
  );
}

function statusKey(status: string): "connected" | "disabled" | "failed" | "pending" | "disconnected" | "other" {
  switch (status) {
    case "connected":
    case "disabled":
    case "failed":
    case "pending":
    case "disconnected":
      return status;
    default:
      return "other";
  }
}

/** The label for a task's status as the chip row shows it; unknown values read as the agent wrote them. */
function taskStatusLabel(t: ReturnType<typeof useT>, status: string | undefined): string {
  switch (status) {
    case "completed": return t("chat.tasks.status.completed");
    case "failed": case "error": return t("chat.tasks.status.failed");
    case "killed": case "stopped": case "canceled": case "cancelled": return t("chat.tasks.status.canceled");
    case "ended": return t("chat.tasks.status.ended");
    default: return status ?? "";
  }
}

/**
 * The conversation's background tasks, and the way to send the running turn's foreground work there.
 *
 * The chip is always drawn once the user turned it on; with nothing to list it carries no badge and its
 * menu says so, rather than the chip appearing and vanishing with the task list. `disabled` covers the
 * time no agent process is alive: the chip stays put but opens nothing.
 */
export function TasksChip({
  sessionId,
  tasks,
  busy,
  disabled = false,
  onStop,
  onOpen,
  onBackgroundAll,
}: {
  sessionId: string;
  tasks: ChatBackgroundTask[];
  busy: boolean;
  disabled?: boolean;
  onStop: (taskId: string) => void;
  onOpen: (task: ChatBackgroundTask) => void;
  onBackgroundAll?: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const running = disabled ? 0 : tasks.filter((task) => !isTaskFinished(task)).length;
  return (
    <ChipPopover
      glyph={<Icons.layers size={15} />}
      label={t("chat.tasks.label")}
      title={disabled ? t("chat.chipAgentNotRunning") : t("chat.tasks.tooltip")}
      badge={running > 0 ? <span className="sv-chip-badge">{running}</span> : undefined}
      className={running > 0 ? "sv-tasks-running" : undefined}
      width={400}
      disabled={disabled}
      open={open}
      onOpenChange={setOpen}
    >
      {busy && onBackgroundAll ? (
        <button className="sv-popover-wide" onClick={onBackgroundAll}>
          <Icons.download size={12} />
          {t("chat.tasks.backgroundAll")}
        </button>
      ) : null}
      {tasks.length === 0 ? (
        <div className="sv-popover-empty">{t("chat.tasks.none")}</div>
      ) : (
        tasks.map((task) => {
          const finished = isTaskFinished(task);
          // Two sibling buttons rather than Stop inside the row button: interactive content may not nest,
          // and a nested Stop could not be reached by keyboard.
          return (
            <div className={finished ? "sv-popover-row" : "sv-popover-row sv-task-row-running"} key={task.task_id}>
              <a className="sv-popover-open" title={t("chat.tasks.open")} href={taskUrl(sessionId, task.task_id)} onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                setOpen(false);
                onOpen(task);
              }}>
                <span className="sv-popover-main">
                  <span className="sv-popover-title">{task.description || task.summary || task.task_id}</span>
                  <span className="sv-popover-sub">
                    {task.task_type.replace(/_/g, " ")}
                    {" · "}
                    <span className="sv-task-row-status">
                      {finished ? taskStatusLabel(t, task.status) : t("chat.tasks.status.running")}
                    </span>
                  </span>
                </span>
              </a>
              {finished || !task.can_stop ? null : (
                <button className="sv-popover-action" onClick={() => onStop(task.task_id)}>
                  {t("chat.tasks.stop")}
                </button>
              )}
            </div>
          );
        })
      )}
    </ChipPopover>
  );
}

/** One line under the working indicator while the agent waits to retry a failed API call. */
export function RetryLine({ retry }: { retry: ChatApiRetry }) {
  const t = useT();
  const seconds = Math.max(1, Math.round(retry.delayMs / 1000));
  return (
    <div className="sv-retry">
      <Icons.restart size={12} />
      {t("chat.retry.line", retry.attempt, retry.maxRetries, seconds, retry.message)}
    </div>
  );
}

/** A conversation stopped by a usage limit, waiting to continue on its own, with a way to stop waiting. */
export function AutoContinueBar({ waiting, onCancel }: { waiting: ChatAutoContinue; onCancel: () => void }) {
  const t = useT();
  const at = new Date(waiting.continueAt * 1000);
  const locale = dateLocale();
  const time = at.toDateString() === new Date().toDateString()
    ? at.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
    : at.toLocaleString(locale, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const text = waiting.limitType === "five_hour"
    ? t("chat.autoContinue.fiveHour", time)
    : waiting.limitType?.startsWith("seven_day")
      ? t("chat.autoContinue.weekly", time)
      : t("chat.autoContinue.generic", time);
  return (
    <div className="sv-notify sv-notify-high" role="status">
      <Icons.restart size={12} />
      <span className="sv-notify-text" title={at.toLocaleString(locale)}>{text}</span>
      <button className="vlx-btn" onClick={onCancel}>{t("common.cancel")}</button>
    </div>
  );
}

/** A notification from the agent's own loop, dismissable, gone on its own after its timeout. */
export function NotificationBar({
  text,
  priority,
  onClose,
}: {
  text: string;
  priority: string;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <div className={`sv-notify sv-notify-${priority}`} role="status">
      <span className="sv-notify-text">{text}</span>
      <button className="sv-notify-close" onClick={onClose} aria-label={t("chat.notify.dismiss")}>
        <Icons.x size={12} />
      </button>
    </div>
  );
}
