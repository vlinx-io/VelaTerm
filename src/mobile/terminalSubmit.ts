//! Submit a composed message to a PTY as one unit: the text first, then Enter as a separate write.
//!
//! Agents such as Claude Code can leave the text as an editable draft when the paste end and Enter
//! arrive together, so Enter waits until the TUI has taken the paste. Bracketed paste keeps a
//! multiline message as text instead of submitting each line.

import { sendTerminalInput } from "../terminal/registry";

/** Default fallback delay between the text and Enter when no WebSocket RTT sample is available yet. */
export const SUBMIT_ENTER_DELAY_MS = 500;

/** Adaptive enter delay clamped to `[80ms, 350ms]` based on measured WebSocket round-trip latency. */
export function computeSubmitEnterDelay(rttMs: number | null): number {
  if (rttMs === null || !Number.isFinite(rttMs) || rttMs < 0) return SUBMIT_ENTER_DELAY_MS;
  return Math.max(80, Math.min(350, Math.round(rttMs * 1.5)));
}

/** Bytes for the text part. Control characters are removed so the message cannot inject keys or end
 * the paste early; tabs and newlines stay. Without bracketed paste, newlines become Returns, as typed. */
export function terminalSubmitText(text: string, bracketed: boolean): string {
  const clean = text.replace(/\r\n?/g, "\n").replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");
  return bracketed ? `\x1b[200~${clean}\x1b[201~` : clean.replace(/\n/g, "\r");
}

export async function submitToTerminal(sessionId: string, text: string, bracketed = true) {
  await sendTerminalInput(sessionId, terminalSubmitText(text, bracketed));
  const rtt =
    typeof window !== "undefined"
      ? (window as Window & { __VELATERM_WS_RTT__?: () => number | null }).__VELATERM_WS_RTT__?.() ?? null
      : null;
  const delay = computeSubmitEnterDelay(rtt);
  await new Promise((resolve) => setTimeout(resolve, delay));
  await sendTerminalInput(sessionId, "\r");
}
