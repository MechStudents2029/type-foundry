import { describe, expect, it } from "vitest";
import {
  AXIS_PRESETS, AXIS_TAGS, DEFAULT_VARIABLE_SETTINGS, FONT_PAIRS, VARIABLE_FONTS,
  axisDeclarations, clampAxis, defaultVariableSettings, denormalizeAxis, exportAxesCSS,
  interpolateAxes, normalizeAxis, normalizeOpenTypeAxis, opticalSize, resolveAxes,
  settingsFromPreset, variationSettings, variableFontFor,
  type AxisPresetId, type AxisSettings,
} from "../src/engine";

const fraunces = VARIABLE_FONTS.fraunces;
const roboto = VARIABLE_FONTS["roboto-flex"];
const heading = DEFAULT_VARIABLE_SETTINGS.heading;

describe("variable font axis ranges", () => {
  for (const font of [fraunces, roboto]) {
    for (const tag of AXIS_TAGS) {
      const a = font.axes[tag];
      if (!a) continue;
      it(`clamps and normalizes ${font.name} ${tag}`, () => {
        expect(clampAxis(a, a.min - 1000)).toBe(a.min);
        expect(clampAxis(a, a.max + 1000)).toBe(a.max);
        expect(clampAxis(a, a.default)).toBe(a.default);
        expect(normalizeAxis(a, a.min)).toBe(0);
        expect(normalizeAxis(a, a.max)).toBe(1);
        expect(denormalizeAxis(a, 0)).toBe(a.min);
        expect(denormalizeAxis(a, 1)).toBe(a.max);
        expect(normalizeOpenTypeAxis(a, a.default)).toBe(0);
      });
    }
  }

  it("normalizes the two sides of an off-center default independently", () => {
    const a = roboto.axes.opsz!;
    expect(normalizeOpenTypeAxis(a, 8)).toBe(-1);
    expect(normalizeOpenTypeAxis(a, 11)).toBe(-0.5);
    expect(normalizeOpenTypeAxis(a, 14)).toBe(0);
    expect(normalizeOpenTypeAxis(a, 79)).toBe(0.5);
    expect(normalizeOpenTypeAxis(a, 144)).toBe(1);
  });

  it("maps normalized positions across negative slant values", () => {
    expect(denormalizeAxis(roboto.axes.slnt!, 0.5)).toBe(-5);
    expect(normalizeAxis(roboto.axes.slnt!, -2.5)).toBe(0.75);
    expect(denormalizeAxis(roboto.axes.slnt!, -1)).toBe(-10);
    expect(denormalizeAxis(roboto.axes.slnt!, 2)).toBe(0);
  });

  it("uses discrete values for Fraunces wonky forms", () => {
    expect(clampAxis(fraunces.axes.WONK!, 0.49)).toBe(0);
    expect(clampAxis(fraunces.axes.WONK!, 0.5)).toBe(1);
  });

  it.each([NaN, Infinity, -Infinity])("rejects non-finite axis value %s", value => {
    expect(() => clampAxis(roboto.axes.wght!, value)).toThrow(RangeError);
  });

  it("rejects inconsistent axis definitions", () => {
    const a = roboto.axes.wght!;
    expect(() => clampAxis({ ...a, min: 500 }, 400)).toThrow(RangeError);
    expect(() => clampAxis({ ...a, default: 2000 }, 400)).toThrow(RangeError);
    expect(() => clampAxis({ ...a, min: 1, default: 1, max: 1 }, 1)).toThrow(RangeError);
  });

  it("resolves every font pairing from its primary family", () => {
    expect(variableFontFor(FONT_PAIRS["fraunces-roboto"].heading)).toBe(fraunces);
    expect(variableFontFor(FONT_PAIRS["fraunces-roboto"].body)).toBe(roboto);
    expect(variableFontFor(FONT_PAIRS.swap.heading)).toBe(roboto);
    expect(variableFontFor("'Roboto Flex Variable'")).toBe(roboto);
    expect(() => variableFontFor("Arial, sans-serif")).toThrow(RangeError);
  });
});

describe("optical sizing", () => {
  it.each([
    [4, 9, 8],
    [8, 9, 8],
    [9, 9, 9],
    [16, 16, 16],
    [48.5, 48.5, 48.5],
    [144, 144, 144],
    [300, 144, 144],
  ])("maps %s px to Fraunces %s and Roboto Flex %s", (px, f, r) => {
    expect(opticalSize(fraunces.axes.opsz!, px)).toBe(f);
    expect(opticalSize(roboto.axes.opsz!, px)).toBe(r);
  });

  it("applies optical emphasis before clamping", () => {
    expect(opticalSize(roboto.axes.opsz!, 20, 1.5)).toBe(30);
    expect(opticalSize(roboto.axes.opsz!, 100, 2)).toBe(144);
    expect(opticalSize(roboto.axes.opsz!, 12, 0.5)).toBe(8);
  });

  it.each([0, -1, NaN, Infinity])("rejects invalid rendered size %s", size => {
    expect(() => opticalSize(fraunces.axes.opsz!, size)).toThrow(RangeError);
    expect(() => resolveAxes(fraunces, size, heading)).toThrow(RangeError);
  });

  it("rejects invalid optical factors", () => {
    expect(() => opticalSize(fraunces.axes.opsz!, 16, 0)).toThrow(RangeError);
    expect(() => opticalSize(fraunces.axes.opsz!, 16, NaN)).toThrow(RangeError);
    expect(() => opticalSize(fraunces.axes.opsz!, 1e308, 1e308)).toThrow(RangeError);
  });

  it("lets the browser control optical size by omitting opsz in native mode", () => {
    const r = resolveAxes(roboto, 32, { ...heading, opticalMode: "native" });
    expect(r.fontOpticalSizing).toBe("auto");
    expect(r.values).not.toHaveProperty("opsz");
    expect(r.fontVariationSettings).not.toContain("opsz");
  });

  it("keeps a fixed optical size independent of rendered size in manual mode", () => {
    const s: AxisSettings = { ...heading, opticalMode: "manual", opsz: 200 };
    expect(resolveAxes(fraunces, 12, s).values.opsz).toBe(144);
    expect(resolveAxes(fraunces, 90, s).values.opsz).toBe(144);
    expect(resolveAxes(fraunces, 90, s).clamped).toContain("opsz");
    expect(resolveAxes(fraunces, 90, s).fontOpticalSizing).toBe("none");
  });
});

describe("variable axis CSS", () => {
  it("generates deterministic declarations for all supported axes", () => {
    expect(axisDeclarations(roboto, 24, { ...heading, wght: 650, wdth: 80, slnt: -4 })).toBe(
      'font-optical-sizing: none;\nfont-variation-settings: "wght" 650, "opsz" 24, "wdth" 80, "slnt" -4;',
    );
    expect(axisDeclarations(fraunces, 24, heading)).toBe(
      'font-optical-sizing: none;\nfont-variation-settings: "wght" 480, "opsz" 24, "SOFT" 25, "WONK" 1;',
    );
  });

  it("reports unsupported axes and retains settings when switching fonts", () => {
    const settings = Object.freeze({ ...heading, wght: 1000, wdth: 10, slnt: -20, opticalMode: "manual" as const });
    const f = resolveAxes(fraunces, 30, settings);
    expect(f.values.wght).toBe(900);
    expect(f.clamped).toContain("wght");
    expect(f.unsupported).toEqual(["wdth", "slnt"]);
    expect(f.fontVariationSettings).not.toContain("wdth");
    const r = resolveAxes(roboto, 30, settings);
    expect(r.values.wght).toBe(1000);
    expect(r.values.wdth).toBe(25);
    expect(r.values.slnt).toBe(-10);
    expect(settings.wdth).toBe(10);
  });

  it("rounds serialized values and avoids negative zero", () => {
    expect(variationSettings({ wght: 400.12345, slnt: -0.0001 }, roboto)).toBe('"wght" 400.123, "slnt" 0');
    expect(variationSettings({}, roboto)).toBe("normal");
    expect(variationSettings({ wdth: 80 }, fraunces)).toBe("normal");
  });

  it("rejects unknown tags and invalid modes", () => {
    expect(() => variationSettings({ evil: 1 } as never, roboto)).toThrow(RangeError);
    expect(() => resolveAxes(roboto, 16, { ...heading, opticalMode: "other" as never })).toThrow(RangeError);
    expect(() => resolveAxes(roboto, 16, { ...heading, wght: NaN })).toThrow(RangeError);
  });

  it("exports scoped heading and body rules", () => {
    const css = exportAxesCSS(FONT_PAIRS["fraunces-roboto"], { heading: 48, body: 16 }, defaultVariableSettings(), {
      prefix: "journal", selector: ".page",
    });
    expect(css).toContain('.page .journal-heading-axes {');
    expect(css).toContain('.page .journal-body-axes {');
    expect(css).toContain('font-variation-settings: "wght" 400, "opsz" 16, "wdth" 100, "slnt" 0;');
    expect(css).toContain("font-synthesis: none;");
  });

  it.each([
    { prefix: "x; color:red" },
    { prefix: "" },
    { selector: "body { }" },
    { selector: "a, b" },
  ])("rejects unsafe export option %j", options => {
    expect(() => exportAxesCSS(FONT_PAIRS.roboto, { heading: 48, body: 16 }, defaultVariableSettings(), options)).toThrow(RangeError);
  });
});

describe("axis presets and interpolation", () => {
  it.each(Object.keys(AXIS_PRESETS) as AxisPresetId[])("creates independent copies of %s", id => {
    const a = settingsFromPreset(id);
    const b = settingsFromPreset(id);
    expect(a).toEqual(b);
    a.heading.wght = 123;
    expect(settingsFromPreset(id).heading.wght).toBe(AXIS_PRESETS[id].settings.heading.wght);
    expect(b.heading).not.toBe(a.heading);
  });

  it("interpolates axis values and clamps progress", () => {
    const a = defaultVariableSettings().heading;
    const b = settingsFromPreset("whisper").heading;
    expect(interpolateAxes(a, b, 0)).toEqual(a);
    expect(interpolateAxes(a, b, 1)).toEqual(b);
    expect(interpolateAxes(a, b, -2)).toEqual(a);
    expect(interpolateAxes(a, b, 2)).toEqual(b);
    const mid = interpolateAxes(a, b, 0.5);
    expect(mid.wght).toBe((a.wght + b.wght) / 2);
    expect(mid.opticalMode).toBe("manual");
  });
});
