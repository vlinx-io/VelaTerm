import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ChatPermission } from "../../../ipc/chat";
import { PermissionCard } from "./permissionCards";

afterEach(cleanup);

const request: ChatPermission = {
  id: "9",
  subtype: "elicitation",
  mode: "form",
  requested_schema: { type: "object", properties: {} },
  app_approval: { name: "Editor", always: true, subtitle: "Can edit files" },
};

it("sends only the lifetime chosen for this app", () => {
  const onAnswer = vi.fn();
  render(<PermissionCard request={request} onAnswer={onAnswer} />);
  expect(screen.getByText("Can edit files")).toBeTruthy();
  for (const [label, persist] of [
    ["Allow access to Editor for this session", "session"],
    ["Always allow access to Editor", "always"],
  ]) {
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(onAnswer).toHaveBeenLastCalledWith(request, {
      allow: true,
      updatedInput: {},
      updatedPermissions: [{ type: "codexAppApproval", persist }],
    });
  }
});

it("keeps permanent access unavailable on session-only requests", () => {
  const app = { name: "Editor", always: false, subtitle: null };
  render(<PermissionCard request={{ ...request, app_approval: app }} onAnswer={vi.fn()} />);
  expect(screen.queryByRole("button", { name: /Always/ })).toBeNull();
  expect(screen.getByRole("button", { name: /for this session/ })).toBeTruthy();
});
