import { useEffect, useRef, useState } from "react";
import { ContextMenu } from "../../components/ContextMenu";
import Icons from "../../components/Icons";
import { useT } from "../../i18n";
import {
  SCHEDULER_CLOSE_TAB_EVENT,
  schedulerNavigate,
  schedulerUrl,
  useSchedulerLocation,
} from "./navigation";

export interface SchedulerTabDescriptor {
  label: string;
  active: boolean;
  activate: () => void;
  close: () => void;
}

/** Pinned tab-bar entry for the built-in Scheduled Tasks view, mirroring MemoryTab behavior. */
export function SchedulerTab({
  otherTabCount = 0,
  onCloseOthers,
  onTabChange,
  tabRef,
}: {
  otherTabCount?: number;
  onCloseOthers?: () => void;
  onTabChange?: (tab: SchedulerTabDescriptor | null) => void;
  tabRef?: (el: HTMLDivElement | null) => void;
} = {}) {
  const t = useT();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const location = useSchedulerLocation();
  const route = new URLSearchParams(location).get("scheduler") ?? "";
  const active = !!route;
  const [savedUrl, setSavedUrl] = useState<string | null>(() => (active ? window.location.href : null));

  useEffect(() => {
    if (active) setSavedUrl(window.location.href);
  }, [active, location]);

  const close = () => {
    setSavedUrl(null);
    if (active) schedulerNavigate(schedulerUrl(null));
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const onCloseRequest = (event: Event) => {
      event.preventDefault();
      closeRef.current();
    };
    window.addEventListener(SCHEDULER_CLOSE_TAB_EVENT, onCloseRequest);
    return () => window.removeEventListener(SCHEDULER_CLOSE_TAB_EVENT, onCloseRequest);
  }, []);

  const isOpen = active || !!savedUrl;
  const label = t("scheduler.title");
  const activate = () => {
    if (!active && savedUrl) schedulerNavigate(savedUrl);
  };
  const activateRef = useRef(activate);
  activateRef.current = activate;
  const onTabChangeRef = useRef(onTabChange);
  onTabChangeRef.current = onTabChange;

  useEffect(() => {
    if (!isOpen) {
      onTabChangeRef.current?.(null);
      return;
    }
    onTabChangeRef.current?.({
      label,
      active,
      activate: () => activateRef.current(),
      close: () => closeRef.current(),
    });
  }, [isOpen, label, active]);

  useEffect(() => () => {
    onTabChangeRef.current?.(null);
  }, []);

  if (!isOpen) return null;
  const hasOthers = otherTabCount > 0 && !!onCloseOthers;

  return (
    <>
      <div
        ref={tabRef}
        className={`tab memory-open-tab${active ? " on" : ""}`}
        onContextMenu={(event) => {
          event.preventDefault();
          setMenu({ x: event.clientX, y: event.clientY });
        }}
      >
        <a
          className="memory-tab-link"
          href={active ? window.location.href : savedUrl!}
          aria-current={active ? "page" : undefined}
          onClick={(event) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
              return;
            }
            event.preventDefault();
            activate();
          }}
        >
          <Icons.clock size={16} />
          <span className="tnm">{label}</span>
        </a>
        <button
          type="button"
          className="x"
          onClick={close}
          title={t("common.close")}
          aria-label={t("common.close")}
        >
          <Icons.x size={12} />
        </button>
      </div>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: t("doc.closeTab"), onClick: close },
            { label: t("tab.closeOthers"), disabled: !hasOthers, onClick: () => onCloseOthers?.() },
            { label: t("tab.closeRight"), disabled: true, onClick: () => {} },
            {
              label: t("tab.closeAll"),
              onClick: () => {
                onCloseOthers?.();
                close();
              },
            },
          ]}
        />
      )}
    </>
  );
}
