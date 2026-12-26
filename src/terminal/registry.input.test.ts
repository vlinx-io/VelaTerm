import { afterEach, describe, expect, it, vi } from "vitest";
const ipc = vi.hoisted(() => ({ ptyRedraw: vi.fn(), ptyWrite: vi.fn() }));
vi.mock("../ipc/commands", () => ipc);

import {
  registerInputHandler,
  sendTerminalInput,
  unregisterInputHandler,
} from "./registry";

afterEach(() => {
  vi.resetAllMocks();
});

describe("terminal registry unified input dispatch", () => {
  it("routes input through the registered handler and falls back to ptyWrite when unregistered", async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    ipc.ptyWrite.mockResolvedValue(undefined);

    registerInputHandler("s1", handler);
    await sendTerminalInput("s1", "\x03");
    expect(handler).toHaveBeenCalledWith("\x03");
    expect(ipc.ptyWrite).not.toHaveBeenCalled();

    // Unregistering a different function instance must not clear the active replacement.
    const stale = vi.fn();
    unregisterInputHandler("s1", stale);
    await sendTerminalInput("s1", "\x1b");
    expect(handler).toHaveBeenCalledWith("\x1b");

    unregisterInputHandler("s1", handler);
    await sendTerminalInput("s1", "\x03");
    expect(ipc.ptyWrite).toHaveBeenCalledWith("s1", "\x03");
  });
});
