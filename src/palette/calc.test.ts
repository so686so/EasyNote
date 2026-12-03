import { describe, expect, it } from "vitest";
import { calculate, looksLikeCalc } from "./calc";

const value = (text: string) => {
  const result = calculate(text);
  return result.ok ? result.text : result.reason;
};

describe("calculate (SPEC-006)", () => {
  it("takes text that starts with a digit or an opening bracket", () => {
    expect(looksLikeCalc("3+4")).toBe(true);
    expect(looksLikeCalc("(1+2)*3")).toBe(true);
    expect(looksLikeCalc("table 3 5")).toBe(false);
    expect(looksLikeCalc("-3")).toBe(false);
    expect(looksLikeCalc("")).toBe(false);
  });
  it("adds, subtracts, multiplies and divides in the usual order", () => {
    expect(value("3+4")).toBe("7");
    expect(value("2 + 3 * 4")).toBe("14");
    expect(value("(2+3)*4")).toBe("20");
    expect(value("10/4")).toBe("2.5");
    expect(value("10-2-3")).toBe("5");
    expect(value("2*-3")).toBe("-6");
    expect(value("((1))")).toBe("1");
  });
  it("reads x, × and ÷, thousands commas and a closing =", () => {
    expect(value("3x4")).toBe("12");
    expect(value("3×4÷2")).toBe("6");
    expect(value("1,000+2,500")).toBe("3500");
    expect(value("3+4=")).toBe("7");
  });
  it("hides binary noise", () => {
    expect(value("0.1+0.2")).toBe("0.3");
    expect(value("1/3")).toBe("0.333333333333");
    expect(value("5-5")).toBe("0");
  });
  it("tells what is wrong", () => {
    expect(value("3/0")).toBe("zero");
    expect(value("3+")).toBe("invalid");
    expect(value("(3+4")).toBe("invalid");
    expect(value("3 5")).toBe("35");
    expect(value("3a")).toBe("invalid");
    expect(value("2**3")).toBe("invalid");
  });
});
