import { describe, expect, it } from "vitest";
import {
  buildTypography, evaluateFluid, evaluateFluidCSS, fluidProgress,
  fluidType, parseFluidCSS, RATIO_NAMES, viewportForSize, zoomRatio,
} from "../src/engine";

describe("fluid interpolation", () => {
  it("derives the textbook line from 16px at 320px to 24px at 1280px", () => {
    const f = fluidType({ minSize: 16, maxSize: 24, minViewport: 320, maxViewport: 1280 });
    expect(f.slope).toBeCloseTo(1 / 120, 14);
    expect(f.intercept).toBeCloseTo(40 / 3, 10);
    expect(f.vw).toBeCloseTo(5 / 6, 12);
    expect(f.interceptRem).toBeCloseTo(5 / 6, 12);
    expect(evaluateFluid(f, 800)).toBe(20);
  });

  it("emits readable CSS for dyadic values", () => {
    const f = fluidType({ minSize: 16, maxSize: 32, minViewport: 400, maxViewport: 1200 });
    expect(f.css).toBe("clamp(1rem, calc(0.5rem + 2vw), 2rem)");
  });

  it("holds constant values outside the viewport range", () => {
    const f = fluidType({ minSize: 18, maxSize: 30, minViewport: 360, maxViewport: 1200 });
    for (const v of [0, 1, 200, 359]) expect(evaluateFluidCSS(f.css, v)).toBe(18);
    for (const v of [1201, 2000, 10000]) expect(evaluateFluidCSS(f.css, v)).toBe(30);
  });

  it("hits both endpoints exactly for representative integral systems", () => {
    for (const [a, b, x, y] of [
      [16, 32, 400, 1200],
      [20, 20, 320, 1440],
      [16, 24, 400, 800],
      [24, 16, 400, 800],
      [8, 32, 0, 800],
    ] as const) {
      const f = fluidType({ minSize: a, maxSize: b, minViewport: x, maxViewport: y });
      expect(evaluateFluid(f, x)).toBe(a);
      expect(evaluateFluid(f, y)).toBe(b);
      expect(evaluateFluidCSS(f.css, x)).toBe(a);
      expect(evaluateFluidCSS(f.css, y)).toBe(b);
    }
  });

  it("emits a fixed rem value when both sizes are equal", () => {
    const f = fluidType({ minSize: 18, maxSize: 18, minViewport: 320, maxViewport: 1200 });
    expect(f.css).toBe("1.125rem");
    expect(f.slope).toBe(0);
    expect(evaluateFluid(f, 700)).toBe(18);
    expect(() => viewportForSize(f, 18)).toThrow(RangeError);
  });

  it("supports decreasing sizes with ordered CSS bounds", () => {
    const f = fluidType({ minSize: 16, maxSize: 12, minViewport: 400, maxViewport: 1200 });
    expect(f.min).toBe(12);
    expect(f.max).toBe(16);
    expect(f.vw).toBeCloseTo(-0.5, 12);
    expect(f.css).toContain(" - 0.5vw");
    expect(evaluateFluidCSS(f.css, 800)).toBeCloseTo(14, 12);
    expect(evaluateFluidCSS(f.css, 0)).toBe(16);
    expect(evaluateFluidCSS(f.css, 3000)).toBe(12);
  });

  it("serializes a zero intercept as pure viewport units", () => {
    const f = fluidType({ minSize: 8, maxSize: 32, minViewport: 200, maxViewport: 800 });
    expect(f.css).toBe("clamp(0.5rem, 4vw, 2rem)");
    expect(parseFluidCSS(f.css).intercept).toBe(0);
  });

  it("preserves negative intercepts", () => {
    const f = fluidType({ minSize: 16, maxSize: 80, minViewport: 400, maxViewport: 1200 });
    expect(f.intercept).toBeLessThan(0);
    expect(parseFluidCSS(f.css).intercept).toBeCloseTo(f.intercept, 12);
    expect(evaluateFluidCSS(f.css, 400)).toBeCloseTo(16, 12);
    expect(evaluateFluidCSS(f.css, 1200)).toBeCloseTo(80, 12);
  });

  it("scales rem coefficients with a custom root size", () => {
    const f = fluidType({ minSize: 20, maxSize: 40, minViewport: 500, maxViewport: 1500, rootSize: 20 });
    expect(f.css).toBe("clamp(1rem, calc(0.5rem + 2vw), 2rem)");
    expect(evaluateFluidCSS(f.css, 1000, 20)).toBeCloseTo(30, 12);
  });

  it.each(RATIO_NAMES)("round-trips every %s step at both endpoints", name => {
    const system = buildTypography({ minRatio: "minor-third", maxRatio: name, minStep: -3, maxStep: 6 });
    for (const s of system.steps) {
      for (const f of [s.fontSize, s.lineHeight]) {
        expect(evaluateFluidCSS(f.css, f.minViewport)).toBeCloseTo(f.start, 10);
        expect(evaluateFluidCSS(f.css, f.maxViewport)).toBeCloseTo(f.end, 10);
        const parsed = parseFluidCSS(f.css);
        // The preferred line itself, before clamping, must also pass through both points.
        expect(parsed.intercept + parsed.slope * f.minViewport).toBeCloseTo(f.start, 10);
        expect(parsed.intercept + parsed.slope * f.maxViewport).toBeCloseTo(f.end, 10);
      }
    }
  });

  it("is linear, bounded and monotonic across many generated inputs", () => {
    let seed = 12345;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    for (let i = 0; i < 200; i++) {
      const minViewport = 240 + random() * 200;
      const maxViewport = minViewport + 200 + random() * 1400;
      const minSize = 10 + random() * 30;
      const maxSize = 10 + random() * 100;
      const f = fluidType({ minSize, maxSize, minViewport, maxViewport });
      let previous = minSize;
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const actual = evaluateFluidCSS(f.css, minViewport + t * (maxViewport - minViewport));
        const expected = minSize + t * (maxSize - minSize);
        expect(Math.abs(actual - expected)).toBeLessThan(1e-9);
        expect(actual).toBeGreaterThanOrEqual(f.min);
        expect(actual).toBeLessThanOrEqual(f.max);
        if (maxSize >= minSize) expect(actual + 1e-9).toBeGreaterThanOrEqual(previous);
        else expect(actual - 1e-9).toBeLessThanOrEqual(previous);
        previous = actual;
      }
    }
  });

  it("inverts the line and reports viewport progress and zoom ratio", () => {
    const f = fluidType({ minSize: 16, maxSize: 48, minViewport: 400, maxViewport: 1200 });
    expect(viewportForSize(f, 32)).toBeCloseTo(800, 10);
    expect(zoomRatio(f)).toBe(3);
    expect(fluidProgress(0, 400, 1200)).toBe(0);
    expect(fluidProgress(800, 400, 1200)).toBe(0.5);
    expect(fluidProgress(2000, 400, 1200)).toBe(1);
  });

  it.each([
    { minSize: 0 }, { maxSize: -1 }, { minSize: NaN }, { maxSize: Infinity },
    { minViewport: -1 }, { maxViewport: 0 }, { maxViewport: 320 },
    { maxViewport: 200 }, { rootSize: 0 }, { rootSize: Infinity },
  ])("rejects invalid input %j", patch => {
    expect(() => fluidType({ minSize: 16, maxSize: 24, minViewport: 320, maxViewport: 1200, ...patch }))
      .toThrow(RangeError);
  });

  it("rejects negative or non-finite evaluation viewports", () => {
    const f = fluidType({ minSize: 16, maxSize: 24, minViewport: 320, maxViewport: 1200 });
    expect(() => evaluateFluid(f, -1)).toThrow(RangeError);
    expect(() => evaluateFluid(f, NaN)).toThrow(RangeError);
    expect(() => fluidProgress(10, 20, 20)).toThrow(RangeError);
  });
});

describe("CSS parser", () => {
  it("accepts an unwrapped sum and surrounding whitespace", () => {
    expect(parseFluidCSS("  clamp(1rem, 0.5rem + 2vw, 2rem)  "))
      .toEqual({ min: 16, max: 32, slope: 0.02, intercept: 8 });
  });

  it.each([
    "", "16px", "var(--size)", "clamp(1rem, 2em, 2rem)",
    "clamp(1rem, calc(1rem+2vw), 2rem)", "1rem; color: red",
    "clamp(1rem, calc(1rem + 2vw), 2rem) trailing",
  ])("rejects unsupported CSS %j", css => {
    expect(() => parseFluidCSS(css)).toThrow(SyntaxError);
  });

  it("rejects reversed bounds and nonpositive sizes", () => {
    expect(() => parseFluidCSS("clamp(2rem, 1vw, 1rem)")).toThrow(RangeError);
    expect(() => parseFluidCSS("0rem")).toThrow(RangeError);
  });
});
