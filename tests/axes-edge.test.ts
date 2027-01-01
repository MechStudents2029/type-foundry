import { describe, expect, it } from "vitest";
import {
  FONT_PAIRS, VARIABLE_FONTS, baselineGrid, buildTypography, compositionType,
  defaultVariableSettings, exportAxesCSS, interpolateAxes, opticalSize,
  resolveAxes, shortcutAction,
} from "../src/engine";

describe("variable typography edge cases", () => {
  it("produces monotonic, bounded optical sizes across the available font sizes", () => {
    for (const font of Object.values(VARIABLE_FONTS)) {
      const a = font.axes.opsz!;
      let previous = a.min;
      for (let size = 0.1; size < 300; size += 0.7) {
        const value = opticalSize(a, size);
        expect(value).toBeGreaterThanOrEqual(previous);
        expect(value).toBeGreaterThanOrEqual(a.min);
        expect(value).toBeLessThanOrEqual(a.max);
        previous = value;
      }
    }
  });

  it("clamps extremely large axis values without exporting exponential notation", () => {
    const s = defaultVariableSettings().heading;
    const r = resolveAxes(VARIABLE_FONTS["roboto-flex"], 1e-8, {
      ...s, wght: Number.MAX_VALUE, wdth: -Number.MAX_VALUE, slnt: -0,
    });
    expect(r.fontVariationSettings).toBe('"wght" 1000, "opsz" 8, "wdth" 25, "slnt" 0');
  });

  it("exports native optical sizing for both roles without explicit opsz", () => {
    const s = defaultVariableSettings();
    s.heading.opticalMode = "native";
    s.body.opticalMode = "native";
    const css = exportAxesCSS(FONT_PAIRS.swap, { heading: 60, body: 18 }, s, { selector: "#studio" });
    expect(css.match(/font-optical-sizing: auto;/g)).toHaveLength(2);
    expect(css).not.toContain('"opsz"');
    expect(css).toContain("#studio .type-heading-axes");
  });

  it("preserves continuous line heights for transformed composition sizes when unlocked", () => {
    const system = buildTypography({ baseline: 8 });
    const step = system.steps.find(s => s.step === 3)!;
    const t = compositionType(system, step, 1440, 1.333, Infinity, false);
    expect(t.lineHeight).toBeGreaterThan(t.fontSize);
    expect(t.lineHeight % 8).not.toBe(0);
  });

  it("supports floor, ceiling and nearest snapping in compositions", () => {
    for (const snapMode of ["floor", "ceil", "nearest"] as const) {
      const system = buildTypography({ baseline: 10, snapMode });
      const step = system.steps.find(s => s.step === 2)!;
      const t = compositionType(system, step, 800, 1.4);
      expect(t.lineHeight % 10).toBe(0);
      expect(t.lineHeight).toBeGreaterThanOrEqual(t.fontSize);
    }
  });

  it("excludes a label exactly at the bottom edge of the overlay", () => {
    expect(baselineGrid(4, 64).labels.map(l => l.y)).toEqual([0, 32]);
    expect(baselineGrid(4, 64.1).labels.map(l => l.y)).toEqual([0, 32, 64]);
    expect(() => baselineGrid(4, 64, NaN)).toThrow(RangeError);
  });

  it("rejects invalid interpolation progress", () => {
    const s = defaultVariableSettings();
    expect(() => interpolateAxes(s.heading, s.body, NaN)).toThrow(RangeError);
    expect(() => interpolateAxes(s.heading, s.body, Infinity)).toThrow(RangeError);
  });

  it("ignores editing and modified weight shortcuts even when keys repeat", () => {
    expect(shortcutAction({ key: "[", repeat: true, editable: true })).toBeNull();
    expect(shortcutAction({ key: "]", repeat: true, metaKey: true })).toBeNull();
    expect(shortcutAction({ key: "Dead" })).toBeNull();
  });
});
