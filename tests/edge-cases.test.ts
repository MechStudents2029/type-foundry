import { describe, expect, it } from "vitest";
import {
  buildTypography, clamp, cssNumber, estimateCPL, evaluateFluidCSS,
  exportCSS, fluidType, isOnGrid, parseCSSVariables, pxToRem, rem,
  remToPx, resolveStep, round, RATIO_NAMES, verticalRhythm, widthForCPL,
} from "../src/engine";

describe("numeric utilities", () => {
  it.each([
    [0, "0"], [-0, "0"], [1, "1"], [-1.25, "-1.25"],
    [1e-7, "0.0000001"], [1.25e-7, "0.000000125"],
    [-2.5e-8, "-0.000000025"], [1e21, "1000000000000000000000"],
    [1.234e22, "12340000000000000000000"],
  ] as const)("formats %s as %s", (value, expected) => {
    expect(cssNumber(value)).toBe(expected);
  });

  it("round-trips unit conversions across root sizes", () => {
    for (const root of [10, 12, 16, 18, 20]) {
      for (const px of [-8, 0, 12.5, 16, 1440]) {
        expect(remToPx(pxToRem(px, root), root)).toBeCloseTo(px, 12);
      }
    }
    expect(rem(24)).toBe("1.5rem");
  });

  it("rounds symmetrically and validates decimal precision", () => {
    expect(round(1.25, 1)).toBe(1.3);
    expect(round(-1.25, 1)).toBe(-1.3);
    expect(Object.is(round(-0.00001, 2), -0)).toBe(false);
    expect(() => round(1, 11)).toThrow(RangeError);
    expect(() => round(1, -1)).toThrow(RangeError);
    expect(() => cssNumber(Infinity)).toThrow(RangeError);
  });

  it("clamps values and rejects inverted bounds", () => {
    expect(clamp(5, 1, 3)).toBe(3);
    expect(clamp(0, 1, 3)).toBe(1);
    expect(clamp(2, 2, 2)).toBe(2);
    expect(() => clamp(2, 3, 1)).toThrow(RangeError);
    expect(() => pxToRem(10, 0)).toThrow(RangeError);
  });
});

describe("compact CSS export", () => {
  it("rounds exported lengths to the requested precision", () => {
    const vars = parseCSSVariables(exportCSS(buildTypography(), { precision: 5 }));
    expect(vars["--type-size-0"]).toBe("clamp(1rem, calc(0.96429rem + 0.17857vw), 1.125rem)");
  });

  it("stays within a small error bound for every named ratio", () => {
    for (const ratio of RATIO_NAMES) {
      const system = buildTypography({ maxRatio: ratio, minStep: -3, maxStep: 7 });
      const vars = parseCSSVariables(exportCSS(system, { precision: 5 }));
      for (const step of system.steps) {
        const css = vars[`--type-size-${step.key}`]!;
        for (const viewport of [320, 600, 900, 1440]) {
          const expected = evaluateFluidCSS(step.fontSize.css, viewport);
          expect(Math.abs(evaluateFluidCSS(css, viewport) - expected)).toBeLessThan(0.001);
        }
      }
    }
  });

  it.each([0, 1, 11, 2.5, NaN])("rejects invalid export precision %s", precision => {
    expect(() => exportCSS(buildTypography(), { precision })).toThrow(RangeError);
  });

  it("preserves negative slopes and negative intercepts when rounding", () => {
    const system = buildTypography({ minRatio: 1, maxRatio: 2, minBase: 16, maxBase: 16 });
    const vars = parseCSSVariables(exportCSS(system, { precision: 4 }));
    for (const step of system.steps) {
      const css = vars[`--type-size-${step.key}`]!;
      expect(Math.abs(evaluateFluidCSS(css, 320) - step.small.px)).toBeLessThan(0.01);
      expect(Math.abs(evaluateFluidCSS(css, 1440) - step.large.px)).toBeLessThan(0.01);
    }
  });

  it("uses full precision when no rounding option is supplied", () => {
    expect(exportCSS(buildTypography())).toContain("0.9642857142857143rem");
  });
});

describe("extreme and degenerate typography systems", () => {
  it("exports a single-step system", () => {
    const system = buildTypography({ minStep: 0, maxStep: 0 });
    expect(system.steps).toHaveLength(1);
    const vars = parseCSSVariables(exportCSS(system));
    expect(vars["--type-size-0"]).toBeDefined();
    expect(vars["--type-size-1"]).toBeUndefined();
  });

  it("supports the full allowed step range", () => {
    const system = buildTypography({ minStep: -20, maxStep: 20, minRatio: 2, maxRatio: 2 });
    expect(system.steps).toHaveLength(41);
    for (const step of system.steps) {
      expect(step.fontSize.min).toBeGreaterThan(0);
      expect(Number.isFinite(step.fontSize.max)).toBe(true);
    }
  });

  it("makes a completely static system from identical endpoints", () => {
    const system = buildTypography({
      minBase: 20, maxBase: 20, minRatio: "major-third", maxRatio: "major-third",
    });
    for (const step of system.steps) {
      expect(step.fontSize.css).not.toContain("clamp");
      expect(step.lineHeight.css).not.toContain("clamp");
      expect(resolveStep(system, step, 700).fontSize).toBe(step.small.px);
    }
  });

  it("serializes very small and very large valid sizes without exponent notation", () => {
    const f = fluidType({ minSize: 1e-6, maxSize: 1e22, minViewport: 0, maxViewport: 1000 });
    expect(f.css).not.toMatch(/\d[eE][+-]?\d/);
    expect(evaluateFluidCSS(f.css, 0) / 1e-6).toBeCloseTo(1, 12);
    expect(evaluateFluidCSS(f.css, 1000) / 1e22).toBeCloseTo(1, 12);
  });

  it("keeps custom root sizes consistent throughout exported tokens", () => {
    const system = buildTypography({ rootSize: 10, baseline: 8 });
    const vars = parseCSSVariables(exportCSS(system, { precision: 5 }));
    expect(vars["--type-baseline"]).toBe("0.8rem");
    for (const step of system.steps) {
      expect(Math.abs(evaluateFluidCSS(vars[`--type-leading-${step.key}`]!, 1440, 10) - step.largeLine.px))
        .toBeLessThan(0.001);
    }
  });

  it("rejects invalid system-level rhythm and measure values", () => {
    expect(() => buildTypography({ baseline: 0 })).toThrow(RangeError);
    expect(() => buildTypography({ measure: -1 })).toThrow(RangeError);
    expect(() => buildTypography({ maxRatio: "missing" as never })).toThrow(RangeError);
  });

  it("keeps long vertical stacks contiguous and aligned", () => {
    const blocks = Array.from({ length: 100 }, (_, i) => ({
      lineHeight: 18 + (i % 7) * 1.3,
      lines: (i % 5) + 1,
      gap: i % 3,
    }));
    const { entries, total } = verticalRhythm(blocks, 6, 6);
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]!;
      expect(isOnGrid(e.start, 6, 1e-6)).toBe(true);
      expect(isOnGrid(e.end, 6, 1e-6)).toBe(true);
      if (i > 0) expect(e.start).toBeCloseTo(entries[i - 1]!.end + entries[i - 1]!.gap, 9);
    }
    expect(total).toBeCloseTo(entries.at(-1)!.end + entries.at(-1)!.gap, 9);
  });

  it("round-trips measure with positive and negative tracking", () => {
    for (const tracking of [-0.1, -0.02, 0, 0.05, 0.2]) {
      const width = widthForCPL(66, 18, { charWidth: 0.48, tracking });
      expect(estimateCPL(width, 18, { charWidth: 0.48, tracking })).toBe(66);
    }
  });
});
