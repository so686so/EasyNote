import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, nextSaveDelay, RETRY_MS, type SessionBackend } from "./session";

describe("nextSaveDelay", () => {
  it("waits 1s after the last change", () => {
    expect(nextSaveDelay(5000, 5000, 5000)).toBe(1000);
    expect(nextSaveDelay(5400, 5000, 5400)).toBe(1000);
  });

  it("never waits more than 10s after the first unsaved change", () => {
    expect(nextSaveDelay(14_600, 5000, 14_600)).toBe(400);
    expect(nextSaveDelay(15_500, 5000, 15_500)).toBe(0);
  });
});

describe("createSession", () => {
  let content: Record<number, string>;
  let saved: { id: number | "state"; value: unknown }[];
  let failing: boolean;
  let failure: (string | null)[];
  let backend: SessionBackend;

  const make = (lockedTabIds: number[] = []) =>
    createSession({
      backend,
      tabIds: [1, 2, 3, 4, 5],
      lockedTabIds,
      getTabContent: (id) => content[id] ?? "",
      getState: () => ({ activeTab: 1 }),
      onFailureChange: (message) => failure.push(message),
    });

  beforeEach(() => {
    vi.useFakeTimers();
    content = {};
    saved = [];
    failing = false;
    failure = [];
    backend = {
      async saveTab(id, value) {
        if (failing) throw new Error("disk full");
        saved.push({ id, value });
      },
      async saveState(value) {
        if (failing) throw new Error("disk full");
        saved.push({ id: "state", value });
      },
    };
  });
  afterEach(() => vi.useRealTimers());

  it("saves a tab 1s after typing stops, once", async () => {
    const session = make();
    content[1] = "a";
    session.markTabDirty(1);
    await vi.advanceTimersByTimeAsync(600);
    content[1] = "ab";
    session.markTabDirty(1);
    await vi.advanceTimersByTimeAsync(900);
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(saved).toEqual([{ id: 1, value: "ab" }]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(saved.length).toBe(1);
  });

  it("saves within 10s even when typing never pauses", async () => {
    const session = make();
    for (let i = 0; i < 30; i++) {
      content[2] = "x".repeat(i + 1);
      session.markTabDirty(2);
      await vi.advanceTimersByTimeAsync(500);
      if (saved.length) break;
    }
    expect(saved.length).toBe(1);
    expect((saved[0].value as string).length).toBeLessThanOrEqual(21);
  });

  it("only writes tabs that changed", async () => {
    const session = make();
    content[3] = "c";
    session.markTabDirty(3);
    await session.flushAll();
    expect(saved).toEqual([{ id: 3, value: "c" }]);
  });

  it("flushTab saves immediately and does nothing when clean", async () => {
    const session = make();
    content[1] = "now";
    session.markTabDirty(1);
    await session.flushTab(1);
    expect(saved).toEqual([{ id: 1, value: "now" }]);
    await session.flushTab(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(saved.length).toBe(1);
  });

  it("saves the state separately", async () => {
    const session = make();
    session.markStateDirty();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saved).toEqual([{ id: "state", value: { activeTab: 1 } }]);
  });

  it("reports a failure, retries, and clears the failure after success", async () => {
    const session = make();
    failing = true;
    content[1] = "keep me";
    session.markTabDirty(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(failure).toEqual(["disk full"]);
    expect(session.hasFailure()).toBe(true);
    expect(await session.flushAll()).toBe(false);

    failing = false;
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(saved).toEqual([{ id: 1, value: "keep me" }]);
    expect(failure.at(-1)).toBeNull();
    expect(session.hasFailure()).toBe(false);
  });

  it("never writes a locked tab", async () => {
    const session = make([4]);
    content[4] = "must not overwrite";
    session.markTabDirty(4);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await session.flushAll()).toBe(true);
    expect(saved).toEqual([]);
  });

  it("saves the latest content when a change arrives during a write", async () => {
    let release!: () => void;
    backend.saveTab = (id, value) =>
      new Promise<void>((resolve) => {
        saved.push({ id, value });
        release = resolve;
      });
    const session = make();
    content[1] = "first";
    session.markTabDirty(1);
    const firstSave = session.flushTab(1);
    await Promise.resolve();
    content[1] = "second";
    session.markTabDirty(1);
    release();
    await firstSave;
    await vi.advanceTimersByTimeAsync(1000);
    release();
    expect(saved.map((s) => s.value)).toEqual(["first", "second"]);
  });
});
