import { describe, expect, it } from "vitest";
import {
  isOnGrid, lineHeight, recommendedLeading, snapToGrid, verticalRhythm,
} from "../src/engine";

describe("baseline snapping", () => {
  it.each([
    [22, 4, "nearest", 24],
    [21.9, 4, "nearest", 20],
    [22.1, 4, "nearest", 24],
    [24, 4, "nearest", 24],
    [21, 4, "ceil", 24],
    [23, 4, "floor", 20],
    [24, 4, "ceil", 24],
    [0, 4, "ceil", 0],
    [0, 4, "nearest", 0],
    [0.3, 0.1, "ceil", 0.3],
    [0.3, 0.1, "floor", 0.3],
    [13, 2.5, "nearest", 12.5],
  ] as const)("snaps %s to %s using %s", (value, unit, mode, expected) => {
    expect(snapToGrid(value, unit, mode)).toBeCloseTo(expected, 12);
  });

  it("rounds exact halfway values upward", () => {
    expect(snapToGrid(6, 4)).toBe(8);
    expect(snapToGrid(2, 4)).toBe(4);
  });

  it("is idempotent on the grid", () => {
    for (const mode of ["nearest", "ceil", "floor"] as const) {
      for (let i = 0; i < 100; i++) {
        const once = snapToGrid(i * 1.37, 8, mode);
        expect(snapToGrid(once, 8, mode)).toBe(once);
        expect(isOnGrid(once, 8)).toBe(true);
        if (mode === "ceil") expect(once + 1e-9).toBeGreaterThanOrEqual(i * 1.37);
        if (mode === "floor") expect(once - 1e-9).toBeLessThanOrEqual(i * 1.37);
        if (mode === "nearest") expect(Math.abs(once - i * 1.37)).toBeLessThanOrEqual(4 + 1e-9);
      }
    }
  });

  it("detects off-grid values", () => {
    expect(isOnGrid(24, 8)).toBe(true);
    expect(isOnGrid(25, 8)).toBe(false);
    expect(isOnGrid(24.001, 8, 0.01)).toBe(true);
  });

  it("rejects invalid inputs", () => {
    expect(() => snapToGrid(-1)).toThrow(RangeError);
    expect(() => snapToGrid(NaN)).toThrow(RangeError);
    expect(() => snapToGrid(10, 0)).toThrow(RangeError);
    expect(() => snapToGrid(10, 4, "up" as never)).toThrow(RangeError);
    expect(() => snapToGrid(Number.MAX_VALUE, 0.1)).toThrow(RangeError);
    expect(() => isOnGrid(1, 4, -1)).toThrow(RangeError);
    expect(() => lineHeight(16, { snap: false, mode: "bad" as never })).toThrow(RangeError);
  });
});

describe("line height", () => {
  it("tightens leading gradually for larger type", () => {
    expect(recommendedLeading(12)).toBe(1.5);
    expect(recommendedLeading(16)).toBe(1.5);
    expect(recommendedLeading(32)).toBeCloseTo(1.3, 12);
    expect(recommendedLeading(64)).toBeCloseTo(1.1, 12);
    expect(recommendedLeading(200)).toBeCloseTo(1.1, 12);
  });

  it("snaps body and display leading", () => {
    expect(lineHeight(16)).toEqual({ px: 24, ratio: 1.5, units: 6, desired: 24 });
    expect(lineHeight(18).px).toBe(28);
    expect(lineHeight(40, { unit: 8 }).px).toBe(48);
  });

  it("returns unsnapped leading when requested", () => {
    const lh = lineHeight(17, { leading: 1.4, snap: false });
    expect(lh.px).toBeCloseTo(23.8, 12);
    expect(lh.ratio).toBe(1.4);
  });

  it("never produces a line box shorter than its font size", () => {
    for (const mode of ["nearest", "ceil", "floor"] as const) {
      for (let size = 1; size <= 200; size += 0.75) {
        const lh = lineHeight(size, { unit: 8, mode });
        expect(lh.px).toBeGreaterThanOrEqual(size);
        expect(lh.px).toBeGreaterThanOrEqual(8);
        expect(isOnGrid(lh.px, 8)).toBe(true);
      }
    }
  });

  it.each([
    [0, {}], [-1, {}], [16, { leading: 0.8 }], [16, { leading: NaN }],
    [16, { unit: 0 }], [16, { base: 0 }], [Number.MAX_VALUE, { leading: 2 }],
  ] as const)("rejects invalid line-height input %s %j", (size, options) => {
    expect(() => lineHeight(size, options)).toThrow(RangeError);
  });

  it("rejects recommended leading below one", () => {
    expect(() => recommendedLeading(16, 16, 0.9)).toThrow(RangeError);
    expect(() => recommendedLeading(16, 16, 1.5, 0.9)).toThrow(RangeError);
  });
});

describe("vertical rhythm", () => {
  it("stacks headings, paragraphs and gaps on the baseline grid", () => {
    const result = verticalRhythm([
      { lineHeight: 48, lines: 1, gap: 16 },
      { lineHeight: 24, lines: 3, gap: 8 },
    ], 8);
    expect(result.entries).toEqual([
      { start: 0, end: 48, height: 48, gap: 16, units: 8 },
      { start: 64, end: 136, height: 72, gap: 8, units: 10 },
    ]);
    expect(result.total).toBe(144);
  });

  it("rounds fractional blocks upward and starts at the next grid line", () => {
    const result = verticalRhythm([{ lineHeight: 21, lines: 2, gap: 5 }], 4, 3);
    expect(result.entries[0]).toEqual({ start: 4, end: 48, height: 44, gap: 4, units: 12 });
    expect(result.total).toBe(52);
  });

  it("handles empty stacks and zero-line blocks", () => {
    expect(verticalRhythm([])).toEqual({ entries: [], total: 0 });
    expect(verticalRhythm([{ lineHeight: 20, lines: 0 }]).total).toBe(0);
  });

  it("rejects invalid blocks", () => {
    expect(() => verticalRhythm([{ lineHeight: 0, lines: 1 }])).toThrow(RangeError);
    expect(() => verticalRhythm([{ lineHeight: 20, lines: -1 }])).toThrow(RangeError);
    expect(() => verticalRhythm([{ lineHeight: 20, lines: 1.5 }])).toThrow(RangeError);
    expect(() => verticalRhythm([{ lineHeight: 20, lines: 1, gap: -2 }])).toThrow(RangeError);
    expect(() => verticalRhythm([], 4, -1)).toThrow(RangeError);
  });
});
