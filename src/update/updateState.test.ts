import { describe, expect, it } from "vitest";
import {
  CHECK_EVERY_MS,
  compareVersions,
  defaultUpdateState,
  dueForCheck,
  newer,
  offered,
  parseUpdateState,
  planNews,
  toVersion,
  withParticle,
} from "./updateState";

const state = (over: Partial<ReturnType<typeof defaultUpdateState>>) => ({ ...defaultUpdateState(), ...over });

describe("update state (SPEC-061, SPEC-062)", () => {
  it("compares versions by number, not by letter", () => {
    expect(compareVersions("0.10.0", "0.9.9")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "0.99.99")).toBeGreaterThan(0);
    expect(compareVersions("0.3.1", "0.3.1")).toBe(0);
    expect(compareVersions("0.3.0", "0.3.1")).toBeLessThan(0);
  });

  it("reads what the session kept and drops what is odd", () => {
    expect(parseUpdateState(undefined)).toEqual(defaultUpdateState());
    expect(parseUpdateState({ lastSeen: "0.3.0", checkedAt: 1234.9, skipped: "0.3.1", noticed: "0.3.1", found: { version: "0.3.1", notes: "- 하나" } })).toEqual({
      lastSeen: "0.3.0",
      checkedAt: 1234,
      skipped: "0.3.1",
      noticed: "0.3.1",
      found: { version: "0.3.1", notes: "- 하나" },
    });
    expect(parseUpdateState({ lastSeen: "v0.3", checkedAt: -5, skipped: 3, found: { version: "new" } })).toEqual(defaultUpdateState());
    expect(parseUpdateState({ found: { version: "0.3.1" } }).found).toEqual({ version: "0.3.1", notes: "" });
  });

  it("looks once a day at most, and not at all when switched off (061 AC-2, AC-14)", () => {
    const now = 10 * CHECK_EVERY_MS;
    expect(dueForCheck(state({}), now, true)).toBe(true);
    expect(dueForCheck(state({ checkedAt: now - CHECK_EVERY_MS + 1 }), now, true)).toBe(false);
    expect(dueForCheck(state({ checkedAt: now - CHECK_EVERY_MS }), now, true)).toBe(true);
    expect(dueForCheck(state({}), now, false)).toBe(false);
    // The clock was set back: the last look seems to be in the future.
    expect(dueForCheck(state({ checkedAt: now + 5 }), now, true)).toBe(true);
  });

  it("offers a version that is newer than the build", () => {
    const found = { version: "0.3.1", notes: "" };
    expect(offered(state({ found }), "0.3.0")).toEqual(found);
    expect(offered(state({ found }), "0.3.1")).toBeNull();
    expect(offered(state({ found }), "0.4.0")).toBeNull();
    expect(offered(state({}), "0.3.0")).toBeNull();
  });

  it("keeps quiet about a skipped version until a higher one is out (061 AC-5, AC-6, AC-7)", () => {
    const skipped = state({ found: { version: "0.3.1", notes: "" }, skipped: "0.3.1" });
    expect(offered(skipped, "0.3.0")).toBeNull();
    // Asked for by hand it is still there.
    expect(newer(skipped, "0.3.0")?.version).toBe("0.3.1");
    expect(offered({ ...skipped, found: { version: "0.3.2", notes: "" } }, "0.3.0")?.version).toBe("0.3.2");
    expect(offered({ ...skipped, skipped: "0.3.5" }, "0.3.0")).toBeNull();
  });

  it("plans the popup after an update (062 3.1, 3.3)", () => {
    expect(planNews("0.3.0", "0.3.1", true)).toEqual({ show: true, after: "0.3.0" });
    expect(planNews("0.3.1", "0.3.1", true)).toEqual({ show: false, lastSeen: "0.3.1" });
    // A new installation (no session) is not an update.
    expect(planNews(null, "0.3.1", false)).toEqual({ show: false, lastSeen: "0.3.1" });
    // A session of a version before this feature.
    expect(planNews(null, "0.3.0", true)).toEqual({ show: true, after: null });
    // An older installer run again.
    expect(planNews("0.4.0", "0.3.1", true)).toEqual({ show: false, lastSeen: "0.3.1" });
  });

  it("writes the particle after a version", () => {
    expect(toVersion("0.3.1")).toBe("0.3.1로");
    expect(toVersion("0.3.0")).toBe("0.3.0으로");
    expect(toVersion("1.0.3")).toBe("1.0.3으로");
    expect(toVersion("0.3.6")).toBe("0.3.6으로");
    expect(toVersion("0.3.2")).toBe("0.3.2로");
    expect(toVersion("0.3.7")).toBe("0.3.7로");
    expect(withParticle("0.3.1", "이", "가")).toBe("0.3.1이");
    expect(withParticle("0.3.2", "이", "가")).toBe("0.3.2가");
    expect(withParticle("0.3.9", "은", "는")).toBe("0.3.9는");
    expect(withParticle("1.0.0", "은", "는")).toBe("1.0.0은");
  });
});
