import { describe, expect, it } from "vitest";
import {
  LAYOUTS, baselineGrid, buildTypography, compositionSpace, compositionType,
  gridAlignment, isOnGrid, nextLayout, resolveStep, shortcutAction,
} from "../src/engine";

describe("composition layouts", () => {
  it("cycles through layouts in both directions", () => {
    expect(nextLayout("editorial")).toBe("poster");
    expect(nextLayout("poster")).toBe("specimen");
    expect(nextLayout("specimen")).toBe("editorial");
    expect(nextLayout("editorial", -1)).toBe("specimen");
    for (const layout of LAYOUTS) expect(nextLayout(nextLayout(layout), -1)).toBe(layout);
  });

  it("preserves Day 1 resolution for unchanged sizes", () => {
    const s = buildTypography();
    for (const step of s.steps) {
      expect(compositionType(s, step, 1024, 1, Infinity, false)).toEqual(resolveStep(s, step, 1024));
      expect(compositionType(s, step, 1024, 1, Infinity, true)).toEqual(resolveStep(s, step, 1024, true));
    }
  });

  it.each([2, 4, 6, 8, 10])("snaps enlarged and capped composition type to %s px", baseline => {
    const s = buildTypography({ baseline });
    const step = s.steps[s.steps.length - 1]!;
    const big = compositionType(s, step, 1024, 1.8, 1000, true);
    expect(big.fontSize).toBeCloseTo(resolveStep(s, step, 1024).fontSize * 1.8);
    expect(isOnGrid(big.lineHeight, baseline)).toBe(true);
    expect(big.lineHeight).toBeGreaterThanOrEqual(big.fontSize);
    const capped = compositionType(s, step, 1024, 1.8, 40, true);
    expect(capped.fontSize).toBe(40);
    expect(isOnGrid(capped.lineHeight, baseline)).toBe(true);
  });

  it("respects disabled baseline snapping", () => {
    const s = buildTypography({ snap: false });
    const step = s.steps[s.steps.length - 1]!;
    expect(compositionType(s, step, 700, 1, Infinity, true)).toEqual(resolveStep(s, step, 700));
    const enlarged = compositionType(s, step, 700, 1.7);
    expect(enlarged.lineHeight).toBeGreaterThan(enlarged.fontSize);
    expect(compositionType(s, step, 700, 1.7, Infinity, false)).toEqual(enlarged);
  });

  it("rejects invalid composition dimensions", () => {
    const s = buildTypography();
    const step = s.steps[0]!;
    expect(() => compositionType(s, step, 700, 0)).toThrow(RangeError);
    expect(() => compositionType(s, step, 700, 1, 0)).toThrow(RangeError);
    expect(() => compositionType(s, step, 700, 1, NaN)).toThrow(RangeError);
    expect(() => compositionSpace(0, 4)).toThrow(RangeError);
    expect(() => compositionSpace(1.5, 4)).toThrow(RangeError);
    expect(compositionSpace(3, 6)).toBe(18);
  });
});

describe("baseline overlay", () => {
  it.each([2, 4, 6, 8, 10])("draws the %s px baseline and labels major lines", unit => {
    const g = baselineGrid(unit, 300);
    expect(g.unit).toBe(unit);
    expect(g.major).toBe(unit * g.majorEvery);
    expect(g.major).toBeGreaterThanOrEqual(32);
    expect(g.backgroundImage).toContain(`transparent 1px, transparent ${unit}px)`);
    expect(g.backgroundImage).toContain(`transparent 1px, transparent ${g.major}px)`);
    expect(g.labels[0]).toEqual({ y: 0, label: "0" });
    for (const label of g.labels) {
      expect(label.y).toBeLessThan(300);
      expect(isOnGrid(label.y, unit)).toBe(true);
    }
  });

  it("handles empty, fractional and very small grids", () => {
    expect(baselineGrid(4, 0).labels).toEqual([]);
    const tiny = baselineGrid(0.5, 100);
    expect(tiny.backgroundImage).toContain("0.25px");
    expect(baselineGrid(4, 100000).labels.length).toBeLessThanOrEqual(201);
    expect(baselineGrid(4, 64, 0).backgroundImage).not.toContain(" 17%");
  });

  it("rejects invalid grid inputs", () => {
    expect(() => baselineGrid(0, 100)).toThrow(RangeError);
    expect(() => baselineGrid(4, -1)).toThrow(RangeError);
    expect(() => baselineGrid(4, 100, 2)).toThrow(RangeError);
  });

  it("measures signed offsets from grid lines", () => {
    expect(gridAlignment(20, 4)).toEqual({ offset: 0, aligned: true, nearest: 20 });
    expect(gridAlignment(21.5, 4)).toEqual({ offset: 1.5, aligned: false, nearest: 20 });
    expect(gridAlignment(23.5, 4)).toEqual({ offset: -0.5, aligned: true, nearest: 24 });
    expect(gridAlignment(23.5, 4, 0).aligned).toBe(false);
    expect(gridAlignment(-1, 4).aligned).toBe(false);
  });
});

describe("keyboard shortcuts", () => {
  it.each([
    ["1", "editorial"], ["2", "poster"], ["3", "specimen"],
    ["g", "grid"], ["G", "grid"], ["o", "optical"], ["t", "theme"],
    ["c", "composition"], ["l", "next-layout"], ["?", "help"],
    ["[", "lighter"], ["]", "heavier"],
  ])("maps %s to %s", (key, action) => {
    expect(shortcutAction({ key })).toBe(action);
  });

  it("supports previous layout and repeated weight adjustments", () => {
    expect(shortcutAction({ key: "L", shiftKey: true })).toBe("previous-layout");
    expect(shortcutAction({ key: "?", shiftKey: true })).toBe("help");
    expect(shortcutAction({ key: "]", repeat: true })).toBe("heavier");
    expect(shortcutAction({ key: "g", repeat: true })).toBeNull();
  });

  it.each(["ctrlKey", "metaKey", "altKey", "isComposing", "defaultPrevented", "editable"] as const)(
    "ignores shortcuts when %s is set", flag => {
      expect(shortcutAction({ key: "g", [flag]: true })).toBeNull();
    },
  );

  it("leaves unrelated keys and shifted combinations alone", () => {
    for (const key of ["Enter", " ", "Tab", "Escape", "4", "a"]) expect(shortcutAction({ key })).toBeNull();
    expect(shortcutAction({ key: "G", shiftKey: true })).toBeNull();
    expect(shortcutAction({ key: "#", shiftKey: true })).toBeNull();
  });
});
