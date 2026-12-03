import { describe, expect, it } from "vitest";
import { createLocationHistory } from "./locationHistory";

const at = (tab: number, pos: number) => ({ tab, pos });

describe("locationHistory", () => {
  it("goes back to where a far move started, and forward again", () => {
    const h = createLocationHistory();
    h.record(at(0, 5), true);
    h.record(at(0, 900), true);
    expect(h.back()).toEqual(at(0, 5));
    expect(h.forward()).toEqual(at(0, 900));
  });

  it("near moves only move the current entry", () => {
    const h = createLocationHistory();
    h.record(at(0, 5), true);
    h.record(at(0, 900), true);
    h.record(at(0, 910), false);
    h.record(at(0, 925), false);
    expect(h.size()).toBe(2);
    expect(h.current()).toEqual(at(0, 925));
    expect(h.back()).toEqual(at(0, 5));
  });

  it("crosses tabs", () => {
    const h = createLocationHistory();
    h.record(at(0, 40), true);
    h.record(at(2, 7), true);
    expect(h.back()).toEqual(at(0, 40));
    expect(h.forward()).toEqual(at(2, 7));
  });

  it("returns null at both ends and stays where it was", () => {
    const h = createLocationHistory();
    expect(h.back()).toBeNull();
    h.record(at(0, 1), true);
    expect(h.back()).toBeNull();
    expect(h.forward()).toBeNull();
    expect(h.current()).toEqual(at(0, 1));
  });

  it("drops the entries ahead when a new far move follows a step back", () => {
    const h = createLocationHistory();
    h.record(at(0, 1), true);
    h.record(at(0, 500), true);
    h.record(at(0, 900), true);
    h.back();
    h.record(at(1, 3), true);
    expect(h.forward()).toBeNull();
    expect(h.back()).toEqual(at(0, 500));
    expect(h.size()).toBe(3);
  });

  it("a near move after stepping back keeps the entries ahead", () => {
    const h = createLocationHistory();
    h.record(at(0, 1), true);
    h.record(at(0, 900), true);
    h.back();
    h.record(at(0, 4), false);
    expect(h.forward()).toEqual(at(0, 900));
    expect(h.back()).toEqual(at(0, 4));
  });

  it("passes over entries the caller calls the same place", () => {
    const h = createLocationHistory();
    h.record(at(0, 1), true);
    h.record(at(0, 300), true);
    h.record(at(0, 301), true);
    h.record(at(0, 302), true);
    const sameLine = (l: { pos: number }) => l.pos >= 300;
    expect(h.back(sameLine)).toEqual(at(0, 1));
  });

  it("stays put when every earlier entry is skipped", () => {
    const h = createLocationHistory();
    h.record(at(0, 300), true);
    h.record(at(0, 301), true);
    expect(h.back(() => true)).toBeNull();
    expect(h.current()).toEqual(at(0, 301));
  });

  it("moves the positions of one tab when its document changes", () => {
    const h = createLocationHistory();
    h.record(at(0, 100), true);
    h.record(at(1, 100), true);
    h.mapTab(0, (pos) => pos + 12);
    expect(h.back()).toEqual(at(0, 112));
    expect(h.forward()).toEqual(at(1, 100));
  });

  it("keeps only the newest entries past the limit", () => {
    const h = createLocationHistory(3);
    for (let i = 0; i < 5; i++) h.record(at(0, i * 1000), true);
    expect(h.size()).toBe(3);
    expect(h.back()).toEqual(at(0, 3000));
    expect(h.back()).toEqual(at(0, 2000));
    expect(h.back()).toBeNull();
  });
});
