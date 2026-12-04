import { describe, expect, it } from "vitest";
import { createHintState, HINT_DELAY_MS } from "./keyHints";

function setup() {
  const log: string[] = [];
  let pending: (() => void) | null = null;
  const state = createHintState({
    show: (group) => log.push(`show ${group}`),
    hide: (released) => log.push(released ? "hide released" : "hide"),
    later: (run, ms) => {
      expect(ms).toBe(HINT_DELAY_MS);
      pending = run;
      return () => {
        pending = null;
      };
    },
  });
  const tick = () => {
    const run = pending;
    pending = null;
    run?.();
  };
  const key = (name: string, mods: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {}, code = "", repeat = false) => ({
    key: name,
    code,
    ctrlKey: !!mods.ctrl,
    altKey: !!mods.alt,
    shiftKey: !!mods.shift,
    repeat,
  });
  return { log, state, tick, key, waiting: () => pending !== null };
}

describe("shortcut hints (SPEC-043 3.3)", () => {
  it("shows the Ctrl hints only after the delay and hides them on release", () => {
    const { log, state, tick, key } = setup();
    state.keyDown(key("Control", { ctrl: true }));
    expect(log).toEqual([]);
    tick();
    expect(log).toEqual(["show ctrl"]);
    state.keyUp(key("Control"));
    // SPEC-044: only this way of going away runs the picked slice of the radial bar.
    expect(log).toEqual(["show ctrl", "hide released"]);
  });

  it("does not flash on an ordinary Ctrl+C (AC-7)", () => {
    const { log, state, tick, key, waiting } = setup();
    state.keyDown(key("Control", { ctrl: true }));
    state.keyDown(key("c", { ctrl: true }));
    expect(waiting()).toBe(false);
    tick();
    // Still holding Ctrl: repeats of the modifier do not bring the hints up.
    state.keyDown(key("Control", { ctrl: true }, "", true));
    state.keyUp(key("c", { ctrl: true }));
    tick();
    expect(log).toEqual([]);
    // Let go and held again: the hints come.
    state.keyUp(key("Control"));
    state.keyDown(key("Control", { ctrl: true }));
    tick();
    expect(log).toEqual(["show ctrl"]);
  });

  it("hides while Shift is held with Ctrl: there are no Ctrl+Shift hints", () => {
    const { log, state, tick, key } = setup();
    state.keyDown(key("Control", { ctrl: true }));
    tick();
    state.keyDown(key("Shift", { ctrl: true, shift: true }));
    expect(log).toEqual(["show ctrl", "hide"]);
    // Shift held from the start: nothing comes up.
    state.keyUp(key("Shift", { ctrl: true }));
    state.keyUp(key("Control"));
    state.keyDown(key("Shift", { shift: true }));
    state.keyDown(key("Control", { ctrl: true, shift: true }));
    tick();
    expect(log).toEqual(["show ctrl", "hide"]);
  });

  it("goes over from the Ctrl hints to the Ctrl+Alt hints and back", () => {
    const { log, state, tick, key } = setup();
    state.keyDown(key("Control", { ctrl: true }));
    tick();
    state.keyDown(key("Alt", { ctrl: true, alt: true }, "AltLeft"));
    state.keyUp(key("Alt", { ctrl: true }, "AltLeft"));
    expect(log).toEqual(["show ctrl", "show ctrlAlt", "show ctrl"]);
  });

  it("shows what is held when the delay ends", () => {
    const { log, state, tick, key } = setup();
    state.keyDown(key("Control", { ctrl: true }));
    state.keyDown(key("Alt", { ctrl: true, alt: true }));
    tick();
    expect(log).toEqual(["show ctrlAlt"]);
  });

  it("shows the Alt hints, but nothing for Shift, Alt+Shift or the right Alt", () => {
    const { log, state, tick, key, waiting } = setup();
    state.keyDown(key("Shift", { shift: true }));
    expect(waiting()).toBe(false);
    state.keyUp(key("Shift"));
    state.keyDown(key("Alt", { alt: true }, "AltRight"));
    expect(waiting()).toBe(false);
    state.keyUp(key("Alt", {}, "AltRight"));
    state.keyDown(key("Alt", { alt: true }, "AltLeft"));
    tick();
    state.keyDown(key("Shift", { alt: true, shift: true }));
    expect(log).toEqual(["show alt", "hide"]);
  });

  it("hides on a mouse press and when the window loses the focus (AC-8)", () => {
    const { log, state, tick, key } = setup();
    state.keyDown(key("Control", { ctrl: true }));
    tick();
    state.pointer({ ctrlKey: true, altKey: false });
    // Ctrl is still down: nothing until it is let go.
    state.keyDown(key("Shift", { ctrl: true, shift: true }));
    tick();
    expect(log).toEqual(["show ctrl", "hide"]);
    state.keyUp(key("Shift", { ctrl: true }));
    state.keyUp(key("Control"));
    state.keyDown(key("Alt", { alt: true }));
    tick();
    state.reset();
    expect(log).toEqual(["show ctrl", "hide", "show alt", "hide"]);
  });

  it("typing before the modifier does not hold the hints back", () => {
    const { log, state, tick, key } = setup();
    state.keyDown(key("a"));
    state.keyDown(key("Control", { ctrl: true }));
    tick();
    expect(log).toEqual(["show ctrl"]);
  });
});
