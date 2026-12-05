import { describe, expect, it } from "vitest";
import Icons, { iconDOM, lookupIcon } from "../../components/Icons";
import { brandIconEl } from "../../components/brandIcons";
import { statusLetter } from "../../components/diff/changeStatus";
import { t, type I18nKey } from "../../i18n";
import { mapBackendError } from "../../ipc/backendError";
import { sharingText } from "../../sharing/copy";
import { extOf } from "../../terminal/imageInput";
import { fileIcon } from "./fileIcons";

const PROTOTYPE_KEYS = [
  "constructor",
  "toString",
  "valueOf",
  "hasOwnProperty",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "toLocaleString",
  "__proto__",
];

describe("fileIcon and lookup helpers resist Object.prototype keys", () => {
  it("falls back to default file icon for Object.prototype extensions and filenames", () => {
    for (const key of PROTOTYPE_KEYS) {
      const byExt = fileIcon(`artifacts/native-allowed.${key}`, false);
      expect(byExt).toEqual({ icon: "file", color: "var(--c-faint)" });
      expect(typeof Icons[byExt.icon]).toBe("function");

      const byName = fileIcon(key, false);
      expect(byName).toEqual({ icon: "file", color: "var(--c-faint)" });
      expect(typeof Icons[byName.icon]).toBe("function");
    }
  });

  it("matches exact special filenames even when given a relative or Windows path", () => {
    expect(fileIcon("packages/app/package.json", false)).toEqual({
      icon: "braces",
      color: "var(--c-yellow)",
    });
    expect(fileIcon("deploy\\Dockerfile", false)).toEqual({
      icon: "code",
      color: "var(--c-cyan)",
    });
  });

  it("lookupIcon and iconDOM never resolve Object.prototype methods", () => {
    for (const key of PROTOTYPE_KEYS) {
      expect(lookupIcon(key)).toBe(Icons.file);
      expect(iconDOM(key).tagName.toLowerCase()).toBe("svg");
    }
    expect(lookupIcon("chevL")).toBe(Icons.chevL);
  });

  it("guards sibling MIME, brand, git status, error, and dictionary lookups against prototype keys", () => {
    for (const key of PROTOTYPE_KEYS) {
      expect(brandIconEl(key)).toBeNull();
      expect(statusLetter(key)).toBe("?");
      expect(sharingText(key, "en")).toBe(key);
      expect(t(key as I18nKey)).toBe(key);
      expect(typeof mapBackendError(`agent_sign_in_required:${key}`)).toBe("string");
      const file = new File(["x"], `sample.${key}`, { type: key });
      expect(extOf(file)).toBe(key);
    }
  });
});
