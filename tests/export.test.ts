import { describe, expect, it } from "vitest";
import {
  buildTypography, DEFAULT_CONFIG, evaluateFluidCSS, exportCSS,
  FONT_PAIRS, isOnGrid, parseCSSVariables, resolveStep, tokenKey, verticalRhythm,
} from "../src/engine";

describe("typography system", () => {
  it("builds independent small and large scales", () => {
    const system = buildTypography();
    const body = system.steps.find(s => s.step === 0)!;
    expect(body.small.px).toBe(16);
    expect(body.large.px).toBe(18);
    expect(system.steps.at(-1)!.small.px).toBeCloseTo(16 * 1.2 ** 5, 12);
    expect(system.steps.at(-1)!.large.px).toBeCloseTo(18 * (4 / 3) ** 5, 12);
    expect(system.steps.every(s => isOnGrid(s.smallLine.px, 4) && isOnGrid(s.largeLine.px, 4))).toBe(true);
  });

  it("does not mutate defaults or input configuration", () => {
    const input = { minBase: 20 };
    const system = buildTypography(input);
    expect(input).toEqual({ minBase: 20 });
    expect(DEFAULT_CONFIG.minBase).toBe(16);
    expect(system.config.minBase).toBe(20);
  });

  it("resolves exported values and optional discrete preview leading", () => {
    const system = buildTypography();
    for (const step of system.steps) {
      const resolved = resolveStep(system, step, 768);
      expect(resolved.fontSize).toBeCloseTo(evaluateFluidCSS(step.fontSize.css, 768), 12);
      expect(resolved.lineHeight).toBeCloseTo(evaluateFluidCSS(step.lineHeight.css, 768), 12);
      const discrete = resolveStep(system, step, 768, true);
      expect(isOnGrid(discrete.lineHeight, 4)).toBe(true);
      expect(discrete.lineHeight).toBeGreaterThanOrEqual(discrete.fontSize);
    }
  });

  it("names negative tokens without ambiguous hyphens", () => {
    expect(tokenKey(-2)).toBe("negative-2");
    expect(tokenKey(0)).toBe("0");
  });

  it("keeps hierarchical roles for partial ranges", () => {
    expect(buildTypography({ minStep: 3, maxStep: 4 }).steps.map(s => s.role)).toEqual(["Heading", "Title"]);
  });
});

describe("CSS custom-property export", () => {
  it("exports every size and leading value and round-trips endpoints", () => {
    const system = buildTypography();
    const vars = parseCSSVariables(exportCSS(system));
    expect(Object.keys(vars)).toHaveLength(4 + system.steps.length * 2);
    expect(vars["--type-baseline"]).toBe("0.25rem");
    for (const step of system.steps) {
      expect(vars[`--type-size-${step.key}`]).toBe(step.fontSize.css);
      expect(evaluateFluidCSS(vars[`--type-size-${step.key}`]!, 320)).toBeCloseTo(step.small.px, 10);
      expect(evaluateFluidCSS(vars[`--type-size-${step.key}`]!, 1440)).toBeCloseTo(step.large.px, 10);
      expect(evaluateFluidCSS(vars[`--type-leading-${step.key}`]!, 320)).toBeCloseTo(step.smallLine.px, 10);
      expect(evaluateFluidCSS(vars[`--type-leading-${step.key}`]!, 1440)).toBeCloseTo(step.largeLine.px, 10);
    }
  });

  it("supports custom prefixes and scoped selectors", () => {
    for (const selector of [":root", "article", ".editorial", "#specimen"]) {
      const css = exportCSS(buildTypography(), { prefix: "editorial", selector, includeUtilities: true });
      expect(css).toContain(`${selector} {`);
      expect(parseCSSVariables(css)["--editorial-size-0"]).toBeDefined();
      expect(css).not.toContain("--type-");
      const utility = selector === ":root" ? ".editorial-step-0 {" : `.unused`;
      if (selector === ":root") expect(css).toContain(utility);
      else expect(css).toContain(`${selector} .editorial-step-0 {`);
    }
  });

  it("optionally omits fonts and includes custom root conversion", () => {
    const css = exportCSS(buildTypography({ rootSize: 20, baseline: 5 }), { includeFonts: false });
    expect(css).not.toContain("--type-font-");
    expect(parseCSSVariables(css)["--type-baseline"]).toBe("0.25rem");
  });

  it("exports selected font pairings", () => {
    for (const fonts of ["fraunces-roboto", "roboto", "swap"] as const) {
      const vars = parseCSSVariables(exportCSS(buildTypography(), { fonts }));
      expect(vars["--type-font-heading"]).toBe(FONT_PAIRS[fonts].heading);
      expect(vars["--type-font-body"]).toBe(FONT_PAIRS[fonts].body);
    }
  });

  it("is deterministic and ends with one newline", () => {
    const css = exportCSS();
    expect(css).toBe(exportCSS(buildTypography()));
    expect(css.endsWith("}\n")).toBe(true);
    expect(css.endsWith("\n\n")).toBe(false);
  });

  it.each(["", "1abc", "-abc", "abc;", "x}body{", "a b", "a*/"])("rejects unsafe prefix %j", prefix => {
    expect(() => exportCSS(buildTypography(), { prefix })).toThrow(RangeError);
  });

  it.each(["", "body {}", "a, b", "</style>", ".x;color", ":root */", "@media"])("rejects unsafe selector %j", selector => {
    expect(() => exportCSS(buildTypography(), { selector })).toThrow(RangeError);
  });

  it("rejects unknown font pairings", () => {
    expect(() => exportCSS(buildTypography(), { fonts: "toString" as never })).toThrow(RangeError);
  });

  it.each([
    "nothing", ":root { --a: 1;", ":root { color: red; }",
    ":root { --a: ; }", ":root { --a: 1; --a: 2; }",
  ])("rejects malformed declaration blocks %j", css => {
    expect(() => parseCSSVariables(css)).toThrow(SyntaxError);
  });

  it("exports a flowing vertical rhythm consistent with body tokens", () => {
    const s = buildTypography();
    const body = s.steps.find(x => x.step === 0)!;
    const rhythm = verticalRhythm([{ lineHeight: body.largeLine.px, lines: 3, gap: 8 }], s.config.baseline);
    expect(rhythm.total).toBe(body.largeLine.px * 3 + 8);
  });
});
