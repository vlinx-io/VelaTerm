//! Pane-header button opening an inline typography popover for the current view (conversation or terminal).
//! Shares FontSelect and FontSizeStepper with SettingsModal and updates the live view immediately.

import { useState } from "react";
import Icons from "../../components/Icons";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { Separator } from "../../components/ui/separator";
import { useT } from "../../i18n";
import { useTermStore } from "../../store/termStore";
import {
  DEFAULT_CHAT_TRACKING,
  DEFAULT_CONVERSATION_FONT_SIZE,
  DEFAULT_MONO_FONT_NAME,
  DEFAULT_TERMINAL_FONT_SIZE,
  DEFAULT_TERMINAL_LINE_HEIGHT,
  DEFAULT_UI_FONT_NAME,
  MAX_CHAT_TRACKING,
  MIN_CHAT_TRACKING,
} from "../../theme";
import { FontSelect, useFontCatalog } from "../TitleBar/FontSelect";
import { FontSizeStepper } from "../TitleBar/FontSizeStepper";

export type PaneFontMode = "chat" | "terminal";

/** Only mounted while the popover is open so kept-alive panes do not enumerate system fonts eagerly. */
function PaneFontContent({ mode }: { mode: PaneFontMode }) {
  const t = useT();
  const fonts = useFontCatalog();

  const uiFontFamily = useTermStore((s) => s.uiFontFamily);
  const uiMonoFontFamily = useTermStore((s) => s.uiMonoFontFamily);

  const chatFontFamily = useTermStore((s) => s.chatFontFamily);
  const chatCodeFontFamily = useTermStore((s) => s.chatCodeFontFamily);
  const chatFontSize = useTermStore((s) => s.chatFontSize);
  const chatLineHeight = useTermStore((s) => s.chatLineHeight);
  const chatLetterSpacing = useTermStore((s) => s.chatLetterSpacing);
  const setChatFontFamily = useTermStore((s) => s.setChatFontFamily);
  const setChatCodeFontFamily = useTermStore((s) => s.setChatCodeFontFamily);
  const setChatFontSize = useTermStore((s) => s.setChatFontSize);
  const setChatLineHeight = useTermStore((s) => s.setChatLineHeight);
  const setChatLetterSpacing = useTermStore((s) => s.setChatLetterSpacing);
  const resetChatTypography = useTermStore((s) => s.resetChatTypography);

  const termFontFamily = useTermStore((s) => s.termFontFamily);
  const termFontSize = useTermStore((s) => s.termFontSize);
  const termLineHeight = useTermStore((s) => s.termLineHeight);
  const setTermFontFamily = useTermStore((s) => s.setTermFontFamily);
  const setTermFontSize = useTermStore((s) => s.setTermFontSize);
  const setTermLineHeight = useTermStore((s) => s.setTermLineHeight);
  const resetTermTypography = useTermStore((s) => s.resetTermTypography);

  const title = t(mode === "chat" ? "pane.chatFontSettings" : "pane.termFontSettings");

  return (
    <div className="flex flex-col gap-3">
      <div className="text-ui font-semibold text-foreground">{title}</div>

      {mode === "chat" ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-1.5">
            <span className="text-ui-sm text-muted-foreground">{t("settings.chatFont")}</span>
            <FontSelect
              fonts={fonts}
              value={chatFontFamily}
              onChange={setChatFontFamily}
              label={t("settings.chatFont")}
              defaultFont={uiFontFamily ?? DEFAULT_UI_FONT_NAME}
              width="100%"
              menuWidth={296}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-ui-sm text-muted-foreground">{t("settings.chatCodeFont")}</span>
            <FontSelect
              fonts={fonts}
              value={chatCodeFontFamily}
              onChange={setChatCodeFontFamily}
              label={t("settings.chatCodeFont")}
              defaultFont={uiMonoFontFamily ?? DEFAULT_MONO_FONT_NAME}
              width="100%"
              menuWidth={296}
            />
          </div>
          <div className="flex flex-nowrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 text-ui-sm text-muted-foreground">{t("settings.chatFontSize")}</span>
            <FontSizeStepper
              value={chatFontSize}
              label={t("settings.chatFontSize")}
              onChange={setChatFontSize}
              min={10}
              max={24}
              defaultValue={DEFAULT_CONVERSATION_FONT_SIZE}
              auto
              autoVar="--chat-fs"
            />
          </div>
          <div className="flex flex-nowrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 text-ui-sm text-muted-foreground">{t("settings.chatLineHeight")}</span>
            <FontSizeStepper
              value={chatLineHeight}
              label={t("settings.chatLineHeight")}
              onChange={(v) => setChatLineHeight(v ?? DEFAULT_TERMINAL_LINE_HEIGHT)}
              min={1}
              max={2}
              defaultValue={DEFAULT_TERMINAL_LINE_HEIGHT}
              stepSize={0.1}
              unit="×"
            />
          </div>
          <div className="flex flex-nowrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 text-ui-sm text-muted-foreground">{t("settings.chatLetterSpacing")}</span>
            <FontSizeStepper
              value={chatLetterSpacing}
              label={t("settings.chatLetterSpacing")}
              onChange={setChatLetterSpacing}
              auto
              autoVar="--chat-tracking"
              min={MIN_CHAT_TRACKING}
              max={MAX_CHAT_TRACKING}
              defaultValue={chatFontFamily || uiFontFamily ? 0 : DEFAULT_CHAT_TRACKING}
              stepSize={0.1}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-1.5">
            <span className="text-ui-sm text-muted-foreground">{t("settings.termFont")}</span>
            <FontSelect
              fonts={fonts}
              value={termFontFamily}
              onChange={setTermFontFamily}
              label={t("settings.termFont")}
              defaultFont={DEFAULT_MONO_FONT_NAME}
              width="100%"
              menuWidth={296}
            />
          </div>
          <div className="flex flex-nowrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 text-ui-sm text-muted-foreground">{t("settings.termFontSize")}</span>
            <FontSizeStepper
              value={termFontSize}
              label={t("settings.termFontSize")}
              onChange={(v) => setTermFontSize(v ?? DEFAULT_TERMINAL_FONT_SIZE)}
              min={10}
              max={24}
              defaultValue={DEFAULT_TERMINAL_FONT_SIZE}
            />
          </div>
          <div className="flex flex-nowrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 text-ui-sm text-muted-foreground">{t("settings.termLineHeight")}</span>
            <FontSizeStepper
              value={termLineHeight}
              label={t("settings.termLineHeight")}
              onChange={(v) => setTermLineHeight(v ?? DEFAULT_TERMINAL_LINE_HEIGHT)}
              min={1}
              max={2}
              defaultValue={DEFAULT_TERMINAL_LINE_HEIGHT}
              stepSize={0.1}
              unit="×"
            />
          </div>
        </div>
      )}

      <Separator />
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={mode === "chat" ? resetChatTypography : resetTermTypography}
        >
          {t("settings.fontResetGroup")}
        </Button>
      </div>
    </div>
  );
}

export function PaneFontButton({ mode }: { mode: PaneFontMode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const label = t(mode === "chat" ? "pane.chatFontSettings" : "pane.termFontSettings");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={label}
          aria-label={label}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <Icons.typography size={16} />
        </button>
      </PopoverTrigger>
      {open && (
        <PopoverContent
          align="end"
          side="bottom"
          sideOffset={6}
          collisionPadding={8}
          role="dialog"
          aria-label={label}
          className="w-[320px] max-w-[calc(100vw-16px)] p-3"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onEscapeKeyDown={(e) => e.stopPropagation()}
          onInteractOutside={(e) => {
            // Interactions inside a portaled FontSelect dropdown belong to this popover.
            const target = e.target as HTMLElement | null;
            if (target?.closest('[data-slot="select-content"]')) e.preventDefault();
          }}
        >
          <PaneFontContent mode={mode} />
        </PopoverContent>
      )}
    </Popover>
  );
}
