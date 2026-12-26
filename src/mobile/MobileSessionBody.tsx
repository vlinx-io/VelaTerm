import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChatPane } from "../layout/CenterPane/session/ChatPane";
import { supportsChatEngine, type Session } from "../types";
import { isShareSurface } from "../ipc/shareBase";
import type { ShareAccess } from "../ipc/chat";
import { MobileRecordedConversation } from "./MobileRecordedConversation";
import { KeyBar } from "./KeyBar";
import { MobileTerminal } from "./MobileTerminal";
import { TerminalComposer } from "./TerminalComposer";
import { focusTerminal, isBracketedPasteMode } from "../terminal/registry";
import { useMobileBackClaim } from "./backStack";
import type { MobileSessionView } from "./sessionNavigation";

/** Terminal-view agents whose record the phone can read. The terminal shows by default, as on the desktop;
 * the record opens as a separate history page (`sessionView=history`). */
export function hasMobileHistory(session: Session): boolean {
  return session.engine !== "chat" && (session.kind === "kiro" || supportsChatEngine(session.kind));
}

/** Whether a share connection reads the record of a terminal-view agent instead of opening its terminal.
 * Only the host's own account may open terminals through a share; invited accounts read the record until
 * the host switches the session to conversation view. Null while the access is still being asked. */
export function mobileRecordOnly(session: Session, access: ShareAccess | null): boolean | null {
  if (!isShareSurface || session.engine === "chat" || !supportsChatEngine(session.kind)) return false;
  return access ? !access.canUseTerminal : null;
}

/** App and browser show each session the way it runs: conversation view as ChatPane, terminal view as the terminal. */
export function MobileSessionBody({session,cwd,onBack,onImages,imgError,view="terminal",recordOnly=false,termSearchOpen=false,onCloseTermSearch,hidden=false}:{
  session:Session;cwd?:string;onBack:()=>void;
  onImages:(files:File[])=>void;imgError:string|null;
  view?:MobileSessionView;
  /** From `mobileRecordOnly`; null renders nothing until the share access is known. */
  recordOnly?:boolean|null;
  termSearchOpen?:boolean;
  onCloseTermSearch?:()=>void;
  /** True while kept alive in the mobile LRU background pool (`display: none`). */
  hidden?:boolean;
}) {
  if(session.engine === "chat") return <ChatPane key={session.id} session={session} cwd={cwd}
      area={{position:"relative",width:"100%",height:"100%"}}
      hidden={hidden} focused={!hidden} multi={false} mobile={true}
      onActivate={()=>{}} onSplit={()=>{}} onClose={onBack} />;
  if (recordOnly === null) return null;
  if ((view === "history" && hasMobileHistory(session)) || recordOnly)
    return <MobileRecordedConversation key={session.id} session={session} cwd={cwd} />;
  return <TerminalSession key={session.id} session={session} cwd={cwd} onImages={onImages} imgError={imgError}
    searchOpen={termSearchOpen} onCloseSearch={onCloseTermSearch} hidden={hidden} />;
}

/** Terminal view with the message box. Agent TUIs default to whole-message compose on tap, while `⌨` switches
 * them to direct keystroke mode for single-key TUI prompts and interactive menus; plain shells default to keystrokes. */
function TerminalSession({session,cwd,onImages,imgError,searchOpen=false,onCloseSearch,hidden=false}:{
  session:Session;cwd?:string;onImages:(files:File[])=>void;imgError:string|null;
  searchOpen?:boolean;onCloseSearch?:()=>void;hidden?:boolean;
}) {
  const [composing, setComposing] = useState(false);
  const [directInput, setDirectInput] = useState(false);
  const composingRef = useRef(false);
  const directInputRef = useRef(false);
  composingRef.current = composing;
  directInputRef.current = directInput;
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const isShell = session.kind === "terminal";
  // Mount and focus within the same tap: iOS opens the keyboard only for focus during a user gesture.
  const openComposer = useCallback(() => {
    setDirectInput(false);
    directInputRef.current = false;
    flushSync(() => setComposing(true));
    inputRef.current?.focus();
  }, []);
  const closeComposer = useCallback(() => {
    inputRef.current?.blur();
    setComposing(false);
  }, []);
  const typeDirectly = useCallback(() => {
    setDirectInput(true);
    directInputRef.current = true;
    flushSync(() => setComposing(false));
    focusTerminal(session.id);
  }, [session.id]);
  const tap = useCallback(() => {
    if (composingRef.current || (!isShell && !directInputRef.current)) openComposer();
    else focusTerminal(session.id);
  }, [isShell, openComposer, session.id]);
  // Close an open message box on system Back before leaving the session (disabled while kept in background).
  useMobileBackClaim(() => {
    closeComposer();
    return true;
  }, composing && !hidden);
  // Agents are known to read bracketed paste even when the replayed screen has lost the mode switch.
  const bracketed = useCallback(() => !isShell || isBracketedPasteMode(session.id), [isShell, session.id]);
  return <>
    <MobileTerminal session={session} cwd={cwd} hidden={hidden} onImages={onImages} imgError={imgError} onTap={tap}
      searchOpen={searchOpen} onCloseSearch={onCloseSearch} />
    {composing && <TerminalComposer sessionId={session.id} inputRef={inputRef} bracketed={bracketed}
      onClose={closeComposer} onImages={onImages} />}
    <KeyBar sessionId={session.id} onImages={onImages} agent={!isShell} composing={composing}
      directInput={directInput} onCompose={composing ? closeComposer : openComposer} onKeyboard={typeDirectly} />
  </>;
}
