import { describe, expect, it } from "vitest";
import {
  averageCharWidth, characterAdvance, countCharacters, estimateCPL,
  estimateLines, rateMeasure, widthForCPL,
} from "../src/engine";

describe("line measure", () => {
  it("estimates characters using half an em by default", () => {
    expect(characterAdvance(16)).toBe(8);
    expect(estimateCPL(640, 16)).toBe(80);
    expect(estimateCPL(645, 16)).toBe(80);
    expect(estimateCPL(0, 16)).toBe(0);
  });

  it.each([12, 14, 16, 18, 20, 24, 31.5])("round-trips target measure at %s px", size => {
    for (const cpl of [1, 20, 45, 66, 75, 100]) {
      expect(estimateCPL(widthForCPL(cpl, size), size)).toBe(cpl);
    }
  });

  it("accounts for calibrated widths and tracking", () => {
    expect(characterAdvance(20, { charWidth: 0.6 })).toBe(12);
    expect(characterAdvance(20, { tracking: 0.1 })).toBeCloseTo(12, 12);
    expect(characterAdvance(20, { tracking: -0.1 })).toBeCloseTo(8, 12);
    expect(estimateCPL(600, 20, { tracking: 0.1 })).toBe(50);
  });

  it.each([
    [0, "narrow"], [44, "narrow"], [45, "comfortable"], [66, "comfortable"],
    [75, "comfortable"], [76, "wide"],
  ] as const)("rates %s characters as %s", (cpl, expected) => {
    expect(rateMeasure(cpl)).toBe(expected);
  });

  it("counts grapheme clusters", () => {
    expect(countCharacters("")).toBe(0);
    expect(countCharacters("abc")).toBe(3);
    expect(countCharacters("e\u0301")).toBe(1);
    expect(countCharacters("👩🏽‍💻")).toBe(1);
    expect(countCharacters("Aa 字")).toBe(4);
  });

  it("calibrates average width from a measured sample", () => {
    expect(averageCharWidth(80, "abcdefghij", 16)).toBe(0.5);
    expect(() => averageCharWidth(80, "", 16)).toThrow(RangeError);
  });

  it("estimates lines and preserves hard paragraph breaks", () => {
    expect(estimateLines("", 10)).toBe(0);
    expect(estimateLines("abcdefghij", 10)).toBe(1);
    expect(estimateLines("abcdefghijk", 10)).toBe(2);
    expect(estimateLines("a\r\nb\n\nc", 10)).toBe(4);
    expect(estimateLines("\n", 10)).toBe(2);
  });

  it("rejects invalid measurements", () => {
    expect(() => estimateCPL(-1, 16)).toThrow(RangeError);
    expect(() => estimateCPL(100, 0)).toThrow(RangeError);
    expect(() => estimateCPL(100, 16, { charWidth: 0 })).toThrow(RangeError);
    expect(() => characterAdvance(16, { tracking: -0.5 })).toThrow(RangeError);
    expect(() => characterAdvance(16, { tracking: NaN })).toThrow(RangeError);
    expect(() => widthForCPL(-2, 16)).toThrow(RangeError);
    expect(() => rateMeasure(Infinity)).toThrow(RangeError);
    expect(() => estimateLines("abc", 0)).toThrow(RangeError);
    expect(() => estimateLines("abc", 1.5)).toThrow(RangeError);
  });
});
