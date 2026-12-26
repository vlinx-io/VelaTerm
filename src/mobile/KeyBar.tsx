//! Mobile shortcut bar providing terminal control keys absent from soft keyboards, including Esc,
//! Tab, Ctrl, Alt (Meta), arrows, quick Paste, and a collapsible developer symbol strip.

import { useRef, useState } from "react";
import { ptyWrite } from "../ipc/commands";
import { useT } from "../i18n";
import { isAppCursorMode, isBracketedPasteMode } from "../terminal/registry";
import { triggerHaptic, type MobileHapticKind } from "./haptics";
import { useKeyRepeat } from "./keyRepeat";
import { terminalSubmitText } from "./terminalSubmit";

/** Common Ctrl combinations: C=interrupt, D=EOF, Z=suspend, L=clear, A/E=line start/end, K/U=delete line, R=search, W=delete word. */
const CTRL_LETTERS = ["C", "D", "Z", "L", "A", "E", "K", "U", "R", "W"];

/** Common Alt/Meta combinations: readline word navigation/deletion and tmux/vim shortcuts. */
const ALT_KEYS: readonly { label: string; seq: string }[] = [
  { label: "M-b", seq: "\x1bb" },
  { label: "M-f", seq: "\x1bf" },
  { label: "M-d", seq: "\x1bd" },
  { label: "M-.", seq: "\x1b." },
  { label: "M-←", seq: "\x1b[1;3D" },
  { label: "M-→", seq: "\x1b[1;3C" },
  { label: "M-⌫", seq: "\x1b\x7f" },
];

/** Frequently used shell/code punctuation keys that require deep keyboard layer switches on phones. */
const SYMBOL_KEYS = ["/", "-", "|", "~", "_", ":", "*", ">", "$", "."];

export function KeyBar({
  sessionId,
  onImages,
  agent,
  composing,
  directInput = false,
  onCompose,
  onKeyboard,
}: {
  sessionId: string;
  /** Agent TUI rather than a shell: show compact agent keys by default, expanding full keys in direct-input mode. */
  agent: boolean;
  /** Whether the message box is open. */
  composing: boolean;
  /** Whether an agent TUI is switched to direct keystroke mode (`⌨`). */
  directInput?: boolean;
  /** Open or close the message box. */
  onCompose: () => void;
  /** Close the message box and focus the terminal for keystroke input. */
  onKeyboard: () => void;
  /** Delegate camera/library images to the shared upper-layer injection path used by terminal paste/drop, including its failure banner. */
  onImages: (files: File[]) => void;
}) {
  const t = useT();
  const [ctrlArmed, setCtrlArmed] = useState(false);
  const [altArmed, setAltArmed] = useState(false);
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const repeat = useKeyRepeat();
  const fullKeys = !agent || directInput;

  const send = (seq: string) => {
    void ptyWrite(sessionId, seq).catch(() => {});
  };
  const arrow = (ch: "A" | "B" | "C" | "D") =>
    send(isAppCursorMode(sessionId) ? `\x1bO${ch}` : `\x1b[${ch}`);
  const sendCtrl = (letter: string) => {
    // Ctrl+letter equals the letter's ASCII value minus 64 (C→\x03, D→\x04, and so on).
    send(String.fromCharCode(letter.charCodeAt(0) - 64));
    setCtrlArmed(false);
  };
  const pasteClipboard = () => {
    const readText = navigator.clipboard?.readText;
    if (!readText) return;
    void readText
      .call(navigator.clipboard)
      .then((text) => {
        if (!text) return;
        const payload = terminalSubmitText(text, isBracketedPasteMode(sessionId));
        if (payload) send(payload);
      })
      .catch(() => {});
  };
  const noFocusSteal = (e: React.SyntheticEvent) => e.preventDefault();

  const key = (
    label: string,
    onTap: () => void,
    extraClass = "",
    name?: string,
    repeatable = false,
    haptic: MobileHapticKind = "light",
  ) => (
    <button
      key={label}
      type="button"
      className={"m-key" + extraClass}
      aria-label={name}
      title={name}
      onPointerDown={(e) => {
        noFocusSteal(e);
        if (repeatable && e.button === 0) {
          repeat.start(() => {
            triggerHaptic(haptic);
            onTap();
          });
        }
      }}
      onPointerUp={repeatable ? () => repeat.stop() : undefined}
      onPointerCancel={repeatable ? () => repeat.stop() : undefined}
      onPointerLeave={repeatable ? () => repeat.stop() : undefined}
      onClick={(e) => {
        // Pointer-driven repeatable keys fire on pointerdown + repeat; keyboard Enter/Space still triggers click(detail===0).
        if (repeatable && e.detail !== 0) return;
        triggerHaptic(haptic);
        onTap();
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="m-keybar-wrap">
      {ctrlArmed && fullKeys && (
        <div className="m-keybar">
          {CTRL_LETTERS.map((l) => key(`^${l}`, () => sendCtrl(l)))}
        </div>
      )}
      {altArmed && fullKeys && (
        <div className="m-keybar">
          {ALT_KEYS.map((item) =>
            key(item.label, () => {
              send(item.seq);
              setAltArmed(false);
            }),
          )}
        </div>
      )}
      {symbolsOpen && (
        <div className="m-keybar">
          {SYMBOL_KEYS.map((sym) => key(sym, () => send(sym)))}
        </div>
      )}
      <div className="m-keybar">
        {/* Input switches lead the bar so both shells and agent TUIs can toggle between compose and direct keys. */}
        {key("✎", () => { setCtrlArmed(false); setAltArmed(false); onCompose(); }, composing ? " on" : "", t("mobile.compose"), false, "selection")}
        {key("⌨", () => { setCtrlArmed(false); setAltArmed(false); onKeyboard(); }, agent && directInput && !composing ? " on" : "", t("mobile.directInput"), false, "selection")}
        {key("Esc", () => send("\x1b"))}
        {fullKeys && key("Tab", () => send("\t"))}
        {key("⇧Tab", () => send("\x1b[Z"))}
        {fullKeys && key("Ctrl", () => { setAltArmed(false); setCtrlArmed((v) => !v); }, ctrlArmed ? " on" : "", undefined, false, "selection")}
        {fullKeys && key("Alt", () => { setCtrlArmed(false); setAltArmed((v) => !v); }, altArmed ? " on" : "", undefined, false, "selection")}
        {key("/-|", () => setSymbolsOpen((v) => !v), symbolsOpen ? " on" : "", t("mobile.symbolsKey"), false, "selection")}
        {key("↑", () => arrow("A"), "", undefined, true)}
        {key("↓", () => arrow("B"), "", undefined, true)}
        {fullKeys && key("←", () => arrow("D"), "", undefined, true)}
        {fullKeys && key("→", () => arrow("C"), "", undefined, true)}
        {key("⏎", () => send("\r"))}
        {key("^C", () => send("\x03"))}
        {key("📋", pasteClipboard, "", t("mobile.pasteKey"))}
        {key("📷", () => fileRef.current?.click())}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) onImages(files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
