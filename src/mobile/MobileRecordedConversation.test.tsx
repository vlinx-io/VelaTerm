import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useTermStore } from "../store/termStore";
import type { Session, SessionKind } from "../types";
import type { ChatRow } from "../ipc/chat";
const rpc = vi.hoisted(() => ({readAgentChat:vi.fn(),ptyWrite:vi.fn(),shellRow:vi.fn()}));
vi.mock("../ipc/commands", () => rpc);
vi.mock("../i18n", () => ({ t: (key: string) => key, useT: () => (key: string) => key }));
const share = vi.hoisted(() => ({ isShareSurface: false, shareBasePath: "" }));
vi.mock("../ipc/shareBase", () => share);
const chat = vi.hoisted(() => ({shareAccess:vi.fn()}));
vi.mock("../ipc/chat", () => chat);
vi.mock("../layout/sessionViewers/TranscriptViewer", () => ({assistantLabel:()=>"Agent"}));
vi.mock("../layout/CenterPane/session/rows",()=>({MessageBubble:({text}:{text:string})=><p>{text}</p>,ReasoningRow:()=>null,ToolCard:()=>null,
 ShellRow:(props:{row:Extract<ChatRow,{kind:"shell"}>;onCancel?:(id:string)=>void})=>{rpc.shellRow(props);return <p>{props.row.command}</p>},
}));
import {MobileRecordedConversation} from "./MobileRecordedConversation";
const session={id:"remote",kind:"codex",engine:"tui"} as Session;
const origHref = window.location.href;
afterEach(()=>{
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
  share.isShareSurface=false;
  useTermStore.setState({ runtimes: {} });
  window.history.replaceState(null, "", origHref);
});
describe("MobileRecordedConversation",()=>{
 it("uses a read-only empty state for Kiro without prompting for input",async()=>{
  rpc.readAgentChat.mockResolvedValue([]);
  render(<MobileRecordedConversation session={{...session,kind:"kiro"}}/>);
  expect(await screen.findByText("archive.emptyTranscript")).toBeTruthy();
  expect(screen.queryByText("chat.empty")).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(rpc.ptyWrite).not.toHaveBeenCalled();
 });
 it("passes backend shell history to the shared row without a cancellation callback",async()=>{
  const shell:Extract<ChatRow,{kind:"shell"}>={kind:"shell",id:"h-0",command:"printf recorded",stdout:"recorded",stderr:"",stdoutTruncated:false,stderrTruncated:false,status:"running"};
  rpc.readAgentChat.mockResolvedValue([{index:0,kind:"user",text:"Raw shell context",shell}]);
  render(<MobileRecordedConversation session={session}/>);
  expect(await screen.findByText("printf recorded")).toBeTruthy();
  expect(screen.queryByText("Raw shell context")).toBeNull();
  expect(rpc.shellRow).toHaveBeenCalledWith({row:shell});
  expect(rpc.ptyWrite).not.toHaveBeenCalled();
 });
 it("leaves command-like user text unchanged when the backend provides no shell row",async()=>{
  rpc.readAgentChat.mockResolvedValue([{index:0,kind:"user",text:"!printf ordinary message"}]);
  render(<MobileRecordedConversation session={session}/>);
  expect(await screen.findByText("!printf ordinary message")).toBeTruthy();
  expect(rpc.shellRow).not.toHaveBeenCalled();
  expect(rpc.ptyWrite).not.toHaveBeenCalled();
 });
 it("keeps Kiro history read-only without a PTY submission control",async()=>{
  rpc.readAgentChat.mockResolvedValue([{index:0,kind:"assistant",text:"Recorded Kiro answer"}]);
  render(<MobileRecordedConversation session={{...session,kind:"kiro"}}/>);
  expect(await screen.findByText("Recorded Kiro answer")).toBeTruthy();
  expect(rpc.readAgentChat).toHaveBeenCalledWith("remote");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button",{name:"session.send"})).toBeNull();
  expect(rpc.ptyWrite).not.toHaveBeenCalled();
 });
 it("renders recorded transcript and submits replies to the backing PTY",async()=>{
  rpc.readAgentChat.mockResolvedValue([{index:0,kind:"assistant",text:"Remote output"}]);rpc.ptyWrite.mockResolvedValue(undefined);
  render(<MobileRecordedConversation session={session}/>);
  expect(await screen.findByText("Remote output")).toBeTruthy();
  expect(screen.queryByRole("button",{name:"mobile.inputOptions"})).toBeNull();
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"line 1\nline 2"}});
  fireEvent.click(screen.getByRole("button",{name:"session.send"}));
  await waitFor(()=>expect(rpc.ptyWrite).toHaveBeenCalledTimes(2),{timeout:3000});
  expect(rpc.ptyWrite.mock.calls).toEqual([["remote","\x1b[200~line 1\nline 2\x1b[201~"],["remote","\r"]]);
  await waitFor(()=>expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(""));
 });
 it("retains draft input on send failure without retrying automatically",async()=>{
  rpc.readAgentChat.mockResolvedValue([]);rpc.ptyWrite.mockRejectedValue(new Error("offline"));
  render(<MobileRecordedConversation session={session}/>);await screen.findByText("chat.empty");
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"keep draft"}});
  fireEvent.click(screen.getByRole("button",{name:"session.send"}));
  expect(await screen.findByRole("alert")).toBeTruthy();expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("keep draft");
  expect(rpc.ptyWrite).toHaveBeenCalledTimes(1);
 });
 it("shows no view-switch prompt and asks nothing on a direct connection",async()=>{
  rpc.readAgentChat.mockResolvedValue([]);
  render(<MobileRecordedConversation session={session}/>);
  await screen.findByText("chat.empty");
  expect(screen.getByRole("textbox")).toBeTruthy();
  expect(screen.queryByRole("note")).toBeNull();
  expect(chat.shareAccess).not.toHaveBeenCalled();
 });
 it.each<SessionKind>(["antigravity", "claude", "codex"])(
  "shows an asking-state terminal switch card for %s and navigates cleanly to terminal view",
  async (kind) => {
    rpc.readAgentChat.mockResolvedValue([]);
    useTermStore.setState({
      runtimes: {
        remote: { status: "running", agent: kind as "antigravity" | "claude" | "codex", agentState: "asking" },
      },
    });
    window.history.replaceState(null, "", "/?session=remote&sessionView=history");
    render(<MobileRecordedConversation session={{ ...session, kind }} />);
    expect(await screen.findByText("mobile.askingTerminalBanner")).toBeTruthy();
    const btn = screen.getByRole("button", { name: "mobile.askingSwitchTerminal" });
    fireEvent.click(btn);
    expect(new URLSearchParams(window.location.search).get("session")).toBe("remote");
    expect(new URLSearchParams(window.location.search).get("sessionView")).toBeNull();
  },
 );
 it("hides the asking-state terminal switch card for read-only visitors and Kiro", async () => {
  rpc.readAgentChat.mockResolvedValue([]);
  useTermStore.setState({
    runtimes: {
      remote: { status: "running", agent: "antigravity", agentState: "asking" },
    },
  });
  share.isShareSurface = true;
  chat.shareAccess.mockResolvedValue({ canSwitchEngine: false, canUseTerminal: false });
  render(<MobileRecordedConversation session={{ ...session, kind: "antigravity" }} />);
  await screen.findByText("archive.emptyTranscript");
  expect(screen.queryByText("mobile.askingTerminalBanner")).toBeNull();
 });
 it("keeps an invited share visitor read-only without any prompt",async()=>{
  share.isShareSurface=true;rpc.readAgentChat.mockResolvedValue([]);chat.shareAccess.mockResolvedValue({canSwitchEngine:false,canUseTerminal:false});
  render(<MobileRecordedConversation session={session}/>);
  await screen.findByText("archive.emptyTranscript");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("note")).toBeNull();
  expect(rpc.ptyWrite).not.toHaveBeenCalled();
 });
 it("lets the host's own account reply from the record through a share",async()=>{
  share.isShareSurface=true;rpc.readAgentChat.mockResolvedValue([]);chat.shareAccess.mockResolvedValue({canSwitchEngine:true,canUseTerminal:true});
  render(<MobileRecordedConversation session={session}/>);
  expect(await screen.findByRole("textbox")).toBeTruthy();
 });
 it("stays read-only when the share access check fails",async()=>{
  share.isShareSurface=true;rpc.readAgentChat.mockResolvedValue([]);chat.shareAccess.mockRejectedValue(new Error("offline"));
  render(<MobileRecordedConversation session={session}/>);
  await screen.findByText("archive.emptyTranscript");
  expect(screen.queryByRole("textbox")).toBeNull();
 });
 it("stops polling after unmount",async()=>{
  vi.useFakeTimers();let resolve!:(value:[])=>void;rpc.readAgentChat.mockReturnValue(new Promise(r=>{resolve=r}));
  const view=render(<MobileRecordedConversation session={session}/>);view.unmount();resolve([]);
  await vi.advanceTimersByTimeAsync(5000);expect(rpc.readAgentChat).toHaveBeenCalledTimes(1);
 });
});
