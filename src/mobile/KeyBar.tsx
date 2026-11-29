//! Mobile shortcut bar providing terminal control keys absent from soft keyboards, including Esc, Tab, Ctrl,
//! and arrows. Tapping sends the corresponding control sequence to the PTY through ptyWrite, the same path as
//! keyboard input.
//!
//! - Ctrl is a modifier mode. When active, it reveals a row of common ^A–^W combinations; tapping one sends it
//!   and turns the modifier off. It does not hook into xterm's input stream, avoiding contention with onData.
//! - Arrow keys choose sequences according to the terminal's current DECCKM (application cursor-key mode): SS3
//!   (ESC O x) in application mode and CSI (ESC [ x) otherwise. This serves both full-screen applications such as
//!   vim/less and shell line editing correctly.
//! - Every button prevents the default pointerdown action, preserving focus on xterm's hidden textarea or
//!   the message box and leaving the soft keyboard's current open/closed state unchanged.
//! - ✎ opens or closes the message box; ⌨ closes it and types straight into the terminal. While the box is
//!   open the keyboard's Return inserts a newline, so ⏎ sends Enter to the terminal.
//! - Agent sessions start with a compact bar (✎, ⌨, Esc, ⇧Tab, ↑ ↓, ⏎, ^C, 📷) and expand Tab, Ctrl,
//!   and ← → whenever direct keystroke mode (`⌨`) is active. Arrow keys support hold-to-repeat.

import { useRef, useState } from "react";
import { ptyWrite } from "../ipc/commands";
import { useT } from "../i18n";
import { isAppCursorMode } from "../terminal/registry";
import { triggerHaptic, type MobileHapticKind } from "./haptics";
import { useKeyRepeat } from "./keyRepeat";

/** Common Ctrl combinations: C=interrupt, D=EOF, Z=suspend, L=clear, A/E=line start/end, K/U=delete line, R=search, W=delete word. */
const CTRL_LETTERS = ["C", "D", "Z", "L", "A", "E", "K", "U", "R", "W"];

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
      <div className="m-keybar">
        {/* Input switches lead the bar so both shells and agent TUIs can toggle between compose and direct keys. */}
        {key("✎", () => { setCtrlArmed(false); onCompose(); }, composing ? " on" : "", t("mobile.compose"), false, "selection")}
        {key("⌨", () => { setCtrlArmed(false); onKeyboard(); }, agent && directInput && !composing ? " on" : "", t("mobile.directInput"), false, "selection")}
        {key("Esc", () => send("\x1b"))}
        {fullKeys && key("Tab", () => send("\t"))}
        {key("⇧Tab", () => send("\x1b[Z"))}
        {fullKeys && key("Ctrl", () => setCtrlArmed((v) => !v), ctrlArmed ? " on" : "", undefined, false, "selection")}
        {key("↑", () => arrow("A"), "", undefined, true)}
        {key("↓", () => arrow("B"), "", undefined, true)}
        {fullKeys && key("←", () => arrow("D"), "", undefined, true)}
        {fullKeys && key("→", () => arrow("C"), "", undefined, true)}
        {key("⏎", () => send("\r"))}
        {key("^C", () => send("\x03"))}
        {key("📷", () => fileRef.current?.click())}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            // Camera/library image → existing upload path: WS invokes save_pasted_image, injects the server path,
            // and the agent reads the image from that path.
            const files = Array.from(e.target.files ?? []);
            if (files.length) onImages(files);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
