import { describe, expect, it } from "vitest";
import {
  RATIOS, RATIO_NAMES, modularScale, resolveRatio, ratioLabel,
  scaleSize, stepForSize, stepToken, ratioBetween,
} from "../src/engine";

describe("named modular ratios", () => {
  it("lists eleven intervals in ascending order", () => {
    expect(RATIO_NAMES).toHaveLength(11);
    const values = RATIO_NAMES.map(name => RATIOS[name].value);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  it.each([
    ["minor-second", 1.066667],
    ["major-second", 1.125],
    ["minor-third", 1.2],
    ["major-third", 1.25],
    ["perfect-fourth", 1.333333],
    ["augmented-fourth", 1.414214],
    ["perfect-fifth", 1.5],
    ["minor-sixth", 1.6],
    ["golden-ratio", 1.618034],
    ["major-sixth", 1.666667],
    ["octave", 2],
  ] as const)("%s equals %s", (name, expected) => {
    expect(resolveRatio(name)).toBeCloseTo(expected, 6);
  });

  it("satisfies the golden ratio identity", () => {
    const phi = RATIOS["golden-ratio"].value;
    expect(phi * phi).toBeCloseTo(phi + 1, 12);
  });

  it.each(RATIO_NAMES)("%s preserves constant adjacent ratios on both sides of the base", name => {
    const scale = modularScale({ base: 18, ratio: name, minStep: -3, maxStep: 6 });
    expect(scale).toHaveLength(10);
    expect(scale.find(s => s.step === 0)?.px).toBe(18);
    for (let i = 1; i < scale.length; i++) {
      expect(scale[i]!.px / scale[i - 1]!.px).toBeCloseTo(RATIOS[name].value, 10);
    }
  });
});

describe("scale generation and inversion", () => {
  it("generates default steps from -2 through 5", () => {
    const scale = modularScale();
    expect(scale.map(s => s.step)).toEqual([-2, -1, 0, 1, 2, 3, 4, 5]);
    expect(scale.map(s => s.token)).toEqual(["-2", "-1", "0", "1", "2", "3", "4", "5"]);
    expect(scale[2]).toEqual({ step: 0, token: "0", px: 16, rem: 1 });
    expect(scale[4]!.px).toBe(25);
    expect(scale[0]!.px).toBeCloseTo(10.24, 10);
  });

  it("supports custom ratios and root sizes", () => {
    expect(modularScale({ base: 20, ratio: 1.4, minStep: 1, maxStep: 1, rootSize: 20 })[0])
      .toEqual({ step: 1, token: "1", px: 28, rem: 1.4 });
  });

  it("supports a unison scale", () => {
    expect(modularScale({ ratio: 1 }).every(s => s.px === 16)).toBe(true);
    expect(stepForSize(16, 16, 1)).toBe(0);
    expect(() => stepForSize(20, 16, 1)).toThrow(RangeError);
  });

  it("uses geometric interpolation for fractional steps", () => {
    expect(scaleSize(16, 4, 0.5)).toBe(32);
    expect(scaleSize(16, 2, -1)).toBe(8);
  });

  it.each(RATIO_NAMES)("inverts %s", name => {
    for (const step of [-4, -1, 0, 1, 3, 8]) {
      expect(stepForSize(scaleSize(17, name, step), 17, name)).toBe(step);
    }
    expect(stepForSize(scaleSize(17, name, 1.5), 17, name)).toBeCloseTo(1.5, 10);
  });

  it("recovers a ratio from two sizes", () => {
    expect(ratioBetween(16, 128, 3)).toBeCloseTo(2, 12);
    expect(() => ratioBetween(16, 128, 0)).toThrow(RangeError);
  });

  it("labels named and custom ratios", () => {
    expect(ratioLabel("golden-ratio")).toBe("Golden ratio");
    expect(ratioLabel(1.375)).toBe("Custom ×1.375");
  });

  it.each([0, 0.5, -1, 4.1, NaN, Infinity, -Infinity])("rejects invalid ratio %s", ratio => {
    expect(() => resolveRatio(ratio)).toThrow(RangeError);
  });

  it.each(["unknown", "toString", "__proto__", "constructor"])("rejects unknown named ratio %s", name => {
    expect(() => resolveRatio(name as never)).toThrow(RangeError);
  });

  it.each([
    { base: 0 }, { base: -16 }, { base: NaN }, { rootSize: 0 },
    { minStep: 3, maxStep: 2 }, { minStep: -21 }, { maxStep: 21 },
    { minStep: 0.5 }, { maxStep: Infinity },
  ])("rejects invalid scale options %j", options => {
    expect(() => modularScale(options)).toThrow(RangeError);
  });

  it("rejects overflow and invalid tokens", () => {
    expect(() => scaleSize(16, 4, 1000)).toThrow(RangeError);
    expect(() => scaleSize(16, 4, -1000)).toThrow(RangeError);
    expect(() => scaleSize(16, 2, NaN)).toThrow(RangeError);
    expect(() => stepToken(1.2)).toThrow(RangeError);
    expect(() => stepForSize(0, 16, 2)).toThrow(RangeError);
  });
});
