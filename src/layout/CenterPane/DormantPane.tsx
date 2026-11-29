//! Placeholder for a session restored from a saved workspace that has no process yet.
//!
//! Mounting `TerminalView` always spawns a PTY, so restoring a workspace by mounting every leaf would launch all
//! of its shells at once — slow at startup and rarely what the user wants after reopening the app. CenterPane
//! renders this card instead; activating it clears the dormant mark, which remounts the leaf as a real terminal.

import Icons from "../../components/Icons";
import { Button } from "../../components/ui/button";
import { useT } from "../../i18n";
import { useTermStore } from "../../store/termStore";
import type { Session } from "../../types";

export function DormantPane({
  session,
  area,
  hidden,
  onActivate,
  onClose,
}: {
  session: Session;
  /** Absolute percentage rectangle from the pane layout, matching TerminalView. */
  area: React.CSSProperties;
  hidden: boolean;
  /** Focus the owning pane, keeping click-to-focus behavior identical to a live terminal. */
  onActivate?: () => void;
  onClose?: () => void;
}) {
  const t = useT();
  const wakeSession = useTermStore((s) => s.wakeSession);

  const start = () => {
    onActivate?.();
    wakeSession(session.id);
  };

  return (
    <div
      style={{
        position: "absolute",
        ...area,
        display: hidden ? "none" : "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "var(--bg-0)",
        overflow: "hidden",
      }}
      onMouseDown={() => onActivate?.()}
    >
      <div className="flex max-w-[320px] flex-col items-center gap-2.5 text-center">
        <div className="max-w-full truncate text-[13px] font-semibold text-foreground">
          {session.name}
        </div>
        <div className="text-[12px] leading-relaxed text-muted-foreground">
          {t("dormant.body")}
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <Button type="button" variant="default" onClick={start}>
            <Icons.terminal size={14} />
            {t("dormant.start")}
          </Button>
          {onClose && (
            <Button type="button" variant="outline" onClick={onClose}>
              <Icons.close size={14} />
              {t("common.close")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
