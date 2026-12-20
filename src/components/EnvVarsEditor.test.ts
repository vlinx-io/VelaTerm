import { describe, expect, it } from "vitest";
import {
  isProtectedEnvKey,
  isValidEnvKey,
  parseEnvJsonString,
  serializeEnvMapToJson,
} from "./EnvVarsEditor";
import { sanitizeEnvMap } from "../store/settings";

describe("EnvVarsEditor helpers (#82)", () => {
  it("validates POSIX keys and blocks protected keys", () => {
    expect(isValidEnvKey("ANTHROPIC_BASE_URL")).toBe(true);
    expect(isValidEnvKey("_CUSTOM_1")).toBe(true);
    expect(isValidEnvKey("1BAD")).toBe(false);
    expect(isValidEnvKey("BAD-NAME")).toBe(false);

    expect(isProtectedEnvKey("VLX_TOKEN")).toBe(true);
    expect(isProtectedEnvKey("vlx_session_id")).toBe(true);
    expect(isProtectedEnvKey("PATH")).toBe(true);
    expect(isProtectedEnvKey("TERM")).toBe(true);
    expect(isProtectedEnvKey("DYLD_INSERT_LIBRARIES")).toBe(true);
    expect(isProtectedEnvKey("ANTHROPIC_BASE_URL")).toBe(false);
  });

  it("serializes and sanitizes env maps while preserving empty unset values", () => {
    const clean = sanitizeEnvMap({
      ANTHROPIC_BASE_URL: "http://localhost:20128",
      OPENAI_API_KEY: "",
      VLX_TOKEN: "nope",
      PATH: "/evil",
    });
    expect(clean).toEqual({
      ANTHROPIC_BASE_URL: "http://localhost:20128",
      OPENAI_API_KEY: "",
    });
    const json = serializeEnvMapToJson(clean!);
    expect(parseEnvJsonString(json)).toEqual(clean);
  });
});
