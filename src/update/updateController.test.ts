import { describe, expect, it } from "vitest";
import { createUpdateController } from "./updateController";
import { CHECK_DELAY_MS, CHECK_EVERY_MS, defaultUpdateState, type FoundUpdate, type UpdateState } from "./updateState";

const V031: FoundUpdate = { version: "0.3.1", notes: "- 하나" };

function setup(over: { state?: Partial<UpdateState>; answer?: FoundUpdate | null | Error; enabled?: boolean; now?: number } = {}) {
  const state = { ...defaultUpdateState(), ...over.state };
  const log: string[] = [];
  const timers: { run: () => void; ms: number }[] = [];
  let checks = 0;
  let answer = over.answer === undefined ? V031 : over.answer;
  const controller = createUpdateController({
    state,
    current: "0.3.0",
    enabled: () => over.enabled ?? true,
    check: () => {
      checks++;
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
    now: () => over.now ?? 10 * CHECK_EVERY_MS,
    render: (offer) => log.push(`button:${offer?.version ?? "none"}`),
    notify: (text, warn) => log.push(`${warn ? "warn" : "toast"}:${text}`),
    open: (found) => log.push(`box:${found.version}`),
    changed: () => log.push("save"),
    later: (run, ms) => timers.push({ run, ms }),
  });
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  return { state, log, timers, controller, settle, checks: () => checks, setAnswer: (next: FoundUpdate | null | Error) => (answer = next) };
}

describe("the update controller (SPEC-061)", () => {
  it("looks some seconds after the start and offers the new version with one toast (AC-1)", async () => {
    const t = setup();
    t.controller.start();
    expect(t.log).toEqual(["button:none"]);
    expect(t.timers.map((timer) => timer.ms)).toEqual([CHECK_DELAY_MS]);
    expect(t.checks()).toBe(0);
    t.timers[0].run();
    await t.settle();
    expect(t.log).toEqual(["button:none", "save", "button:0.3.1", "save", "toast:새 버전 0.3.1이 있습니다"]);
    expect(t.state).toMatchObject({ checkedAt: 10 * CHECK_EVERY_MS, found: V031, noticed: "0.3.1" });
  });

  it("does not look again within a day, and still shows the button it knows (AC-2)", () => {
    const now = 10 * CHECK_EVERY_MS;
    const t = setup({ state: { checkedAt: now - 1000, found: V031, noticed: "0.3.1" }, now });
    t.controller.start();
    expect(t.log).toEqual(["button:0.3.1"]);
    expect(t.timers).toEqual([]);
    expect(t.checks()).toBe(0);
  });

  it("says nothing when latest.json cannot be read, and looks again at the next start (AC-9)", async () => {
    const t = setup({ answer: new Error("offline") });
    t.controller.start();
    t.timers[0].run();
    await t.settle();
    expect(t.log).toEqual(["button:none"]);
    expect(t.state.checkedAt).toBe(0);
  });

  it("does not look at the start when the setting is off (AC-14)", () => {
    const t = setup({ enabled: false });
    t.controller.start();
    expect(t.timers).toEqual([]);
  });

  it("keeps quiet about a skipped version, also after a new look (AC-5)", async () => {
    const t = setup({ state: { skipped: "0.3.1" } });
    t.controller.start();
    t.timers[0].run();
    await t.settle();
    expect(t.log).toEqual(["button:none", "save", "button:none"]);
  });

  it("offers a higher version than the skipped one (AC-6)", async () => {
    const t = setup({ state: { skipped: "0.3.1" }, answer: { version: "0.3.2", notes: "" } });
    t.controller.start();
    t.timers[0].run();
    await t.settle();
    expect(t.log.slice(-3)).toEqual(["button:0.3.2", "save", "toast:새 버전 0.3.2가 있습니다"]);
  });

  it("skipping takes the button away (AC-5)", () => {
    const t = setup({ state: { found: V031, noticed: "0.3.1", checkedAt: 10 * CHECK_EVERY_MS } });
    t.controller.start();
    t.controller.skip("0.3.1");
    expect(t.state.skipped).toBe("0.3.1");
    expect(t.log).toEqual(["button:0.3.1", "save", "button:none", "toast:0.3.1은 다시 알리지 않습니다"]);
  });

  it("a look by hand always answers: the box, also for a skipped version (AC-7)", async () => {
    const t = setup({ state: { skipped: "0.3.1", checkedAt: 10 * CHECK_EVERY_MS } });
    await t.controller.checkNow();
    expect(t.checks()).toBe(1);
    expect(t.log).toEqual(["save", "button:none", "box:0.3.1"]);
  });

  it("a look by hand says so when the build is the newest (AC-8)", async () => {
    const t = setup({ answer: null });
    await t.controller.checkNow();
    expect(t.log).toEqual(["save", "button:none", "toast:최신 버전입니다 (0.3.0)"]);
  });

  it("a look by hand warns when latest.json cannot be read (AC-9)", async () => {
    const t = setup({ answer: new Error("offline") });
    await t.controller.checkNow();
    expect(t.log).toEqual(["warn:업데이트를 확인하지 못했습니다"]);
  });

  it("forgets a found version once it is installed", () => {
    const t = setup({ state: { found: { version: "0.3.0", notes: "" }, checkedAt: 10 * CHECK_EVERY_MS } });
    t.controller.start();
    expect(t.state.found).toBeNull();
    expect(t.log).toEqual(["save", "button:none"]);
  });

  it("the status bar button opens the box of the version on offer (AC-3)", () => {
    const t = setup({ state: { found: V031, checkedAt: 10 * CHECK_EVERY_MS } });
    t.controller.openOffer();
    expect(t.log).toEqual(["box:0.3.1"]);
  });

  it("refreshes for the settings window without a box or a toast (SPEC-063 3.5)", async () => {
    const t = setup();
    expect(await t.controller.refresh()).toBe(true);
    expect(t.log).toEqual(["save", "button:0.3.1"]);
    expect(t.state).toMatchObject({ checkedAt: 10 * CHECK_EVERY_MS, found: V031 });

    const skipped = setup({ state: { skipped: "0.3.1" } });
    expect(await skipped.controller.refresh()).toBe(true);
    expect(skipped.log).toEqual(["save", "button:none"]);

    const failed = setup({ answer: new Error("offline") });
    expect(await failed.controller.refresh()).toBe(false);
    expect(failed.log).toEqual([]);
    expect(failed.state.checkedAt).toBe(0);
  });
});
