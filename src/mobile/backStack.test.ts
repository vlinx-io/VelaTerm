import { afterEach, describe, expect, it } from "vitest";
import { claimMobileBack, handleMobileBack } from "./backStack";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("mobile LIFO back consumer stack", () => {
  it("evaluates consumers from innermost to outermost and returns false at root", () => {
    expect(handleMobileBack()).toBe(false);
    const events: string[] = [];
    const releaseOuter = claimMobileBack(() => {
      events.push("outer");
      return true;
    });
    let innerOpen = true;
    const releaseInner = claimMobileBack(() => {
      if (!innerOpen) return false;
      innerOpen = false;
      events.push("inner");
      return true;
    });

    expect(handleMobileBack()).toBe(true);
    expect(events).toEqual(["inner"]);

    expect(handleMobileBack()).toBe(true);
    expect(events).toEqual(["inner", "outer"]);

    releaseInner();
    releaseOuter();
    expect(handleMobileBack()).toBe(false);
  });

  it("closes open details.m-menu dropdowns before popping underlying layers", () => {
    const details = document.createElement("details");
    details.className = "m-menu";
    details.setAttribute("open", "");
    document.body.appendChild(details);

    let outerCalled = false;
    const release = claimMobileBack(() => {
      outerCalled = true;
      return true;
    });

    expect(handleMobileBack()).toBe(true);
    expect(details.hasAttribute("open")).toBe(false);
    expect(outerCalled).toBe(false);

    expect(handleMobileBack()).toBe(true);
    expect(outerCalled).toBe(true);
    release();
  });
});
