import { describe, expect, it } from "vitest";
import { createRestState, HELP_REST_MS } from "./instantHelp";

function setup() {
  const log: string[] = [];
  let pending: (() => void) | null = null;
  const state = createRestState({
    show: () => log.push("show"),
    hide: () => log.push("hide"),
    later: (run, ms) => {
      expect(ms).toBe(HELP_REST_MS);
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
  return { log, state, tick, waiting: () => pending !== null };
}

describe("instant help of a button (SPEC-045)", () => {
  it("comes up after the mouse has rested, and stays while it moves on the button (AC-1, AC-2)", () => {
    const { log, state, tick, waiting } = setup();
    state.move();
    expect(log).toEqual([]);
    tick();
    state.move();
    expect(waiting()).toBe(false);
    expect(log).toEqual(["show"]);
    state.leave();
    expect(log).toEqual(["show", "hide"]);
  });

  it("does not come up for a mouse passing over (AC-3)", () => {
    const { log, state, tick, waiting } = setup();
    state.move();
    state.move();
    state.leave();
    expect(waiting()).toBe(false);
    tick();
    expect(log).toEqual([]);
  });

  it("goes away when the button is pressed, until the mouse has left and rested again", () => {
    const { log, state, tick, waiting } = setup();
    state.move();
    tick();
    state.press();
    state.move();
    expect(waiting()).toBe(false);
    state.leave();
    state.move();
    tick();
    expect(log).toEqual(["show", "hide", "show"]);
  });

  it("a press before the second is over cancels it", () => {
    const { log, state, tick } = setup();
    state.move();
    state.press();
    tick();
    expect(log).toEqual([]);
  });

  it("goes away on a key and counts anew from the next move", () => {
    const { log, state, tick } = setup();
    state.move();
    tick();
    state.interrupt();
    state.move();
    tick();
    expect(log).toEqual(["show", "hide", "show"]);
  });
});
