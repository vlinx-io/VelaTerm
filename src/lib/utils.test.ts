import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn typography token merging", () => {
  it("preserves text-ui-* font-size tokens alongside text color utilities", () => {
    const merged = cn("text-ui-sm font-medium text-foreground");
    expect(merged).toContain("text-ui-sm");
    expect(merged).toContain("text-foreground");
  });

  it("resolves conflicting text-ui-* font-size tokens to the last class", () => {
    expect(cn("text-ui-sm", "text-ui-lg")).toBe("text-ui-lg");
    expect(cn("text-ui", "text-ui-2xs")).toBe("text-ui-2xs");
  });
});
