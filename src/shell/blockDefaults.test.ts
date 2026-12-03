import { describe, expect, it } from "vitest";
import { isBlockedKey, type KeyLike } from "./blockDefaults";

const key = (code: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  key: code.replace(/^Key/, "").toLowerCase(),
  code,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe("isBlockedKey", () => {
  it("blocks reload, print, webview find, zoom and devtools", () => {
    expect(isBlockedKey({ ...key("F5"), key: "F5" })).toBe(true);
    expect(isBlockedKey({ ...key("F12"), key: "F12" })).toBe(true);
    for (const code of ["KeyR", "KeyP", "KeyF", "KeyG", "Equal", "Minus", "Digit0"]) {
      expect(isBlockedKey(key(code, { ctrlKey: true })), code).toBe(true);
    }
    expect(isBlockedKey(key("KeyI", { ctrlKey: true, shiftKey: true }))).toBe(true);
    expect(isBlockedKey(key("KeyR", { ctrlKey: true, shiftKey: true }))).toBe(true);
  });

  it("blocks by physical key, so 한글 input mode does not matter", () => {
    expect(isBlockedKey({ ...key("KeyR", { ctrlKey: true }), key: "ㄱ" })).toBe(true);
  });

  it("leaves editing shortcuts alone", () => {
    for (const code of ["KeyZ", "KeyY", "KeyA", "KeyC", "KeyX", "KeyV", "KeyD"]) {
      expect(isBlockedKey(key(code, { ctrlKey: true })), code).toBe(false);
    }
    expect(isBlockedKey(key("KeyZ", { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isBlockedKey(key("KeyR"))).toBe(false);
    expect(isBlockedKey(key("KeyZ", { altKey: true }))).toBe(false);
  });
});
