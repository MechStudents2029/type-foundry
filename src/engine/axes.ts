import { clamp, cssNumber, finite, positive, round } from "./units";

export const AXIS_TAGS = ["wght", "opsz", "wdth", "slnt", "SOFT", "WONK"] as const;
export type AxisTag = typeof AXIS_TAGS[number];
export type VariableFontId = "fraunces" | "roboto-flex";
export type OpticalMode = "auto" | "native" | "manual";

export interface Axis {
  readonly tag: AxisTag;
  readonly label: string;
  readonly min: number;
  readonly default: number;
  readonly max: number;
  readonly step: number;
  readonly unit: string;
}

export interface VariableFont {
  readonly id: VariableFontId;
  readonly name: string;
  readonly family: string;
  readonly axes: Partial<Record<AxisTag, Axis>>;
}

const META: Record<AxisTag, { label: string; step: number; unit: string }> = {
  wght: { label: "Weight", step: 1, unit: "" },
  opsz: { label: "Optical size", step: 0.1, unit: "" },
  wdth: { label: "Width", step: 1, unit: "%" },
  slnt: { label: "Slant", step: 0.1, unit: "°" },
  SOFT: { label: "Softness", step: 1, unit: "" },
  WONK: { label: "Wonky forms", step: 1, unit: "" },
};

function axis(tag: AxisTag, min: number, def: number, max: number): Axis {
  return Object.freeze({ tag, min, default: def, max, ...META[tag] });
}

/** Values read from the fvar tables of the bundled Fontsource WOFF2 files. */
export const VARIABLE_FONTS: Readonly<Record<VariableFontId, VariableFont>> = {
  fraunces: {
    id: "fraunces",
    name: "Fraunces",
    family: '"Fraunces Variable", Georgia, serif',
    axes: {
      wght: axis("wght", 100, 900, 900),
      opsz: axis("opsz", 9, 9, 144),
      SOFT: axis("SOFT", 0, 0, 100),
      WONK: axis("WONK", 0, 1, 1),
    },
  },
  "roboto-flex": {
    id: "roboto-flex",
    name: "Roboto Flex",
    family: '"Roboto Flex Variable", Arial, sans-serif',
    axes: {
      wght: axis("wght", 100, 400, 1000),
      opsz: axis("opsz", 8, 14, 144),
      wdth: axis("wdth", 25, 100, 151),
      slnt: axis("slnt", -10, 0, 0),
    },
  },
};

export function variableFontFor(family: string): VariableFont {
  const first = family.split(",")[0]!.trim().replace(/^["']|["']$/g, "");
  const font = Object.values(VARIABLE_FONTS).find(
    f => f.family.split(",")[0]!.replace(/"/g, "") === first,
  );
  if (!font) throw new RangeError(`Unknown variable font family: ${family}`);
  return font;
}

function validateAxis(a: Axis): void {
  finite(a.min, "axis minimum");
  finite(a.default, "axis default");
  finite(a.max, "axis maximum");
  if (a.min > a.default || a.default > a.max || a.min === a.max) {
    throw new RangeError(`Invalid axis range for ${a.tag}`);
  }
}

export function supportedAxis(font: VariableFont, tag: AxisTag): Axis | undefined {
  return Object.prototype.hasOwnProperty.call(font.axes, tag) ? font.axes[tag] : undefined;
}

/** Clamp an OpenType user-space value. Discrete wonky forms use the nearest endpoint. */
export function clampAxis(a: Axis, value: number): number {
  validateAxis(a);
  let result = clamp(value, a.min, a.max);
  if (a.tag === "WONK") result = Math.floor(result + 0.5);
  return result === 0 ? 0 : result;
}

/** Linear position of a value along the user-space axis, from 0 to 1. */
export function normalizeAxis(a: Axis, value: number): number {
  return (clampAxis(a, value) - a.min) / (a.max - a.min);
}

/** Convert a normalized position back to user-space units. */
export function denormalizeAxis(a: Axis, position: number): number {
  validateAxis(a);
  const t = clamp(position, 0, 1);
  return clampAxis(a, a.min + (a.max - a.min) * t);
}

/**
 * OpenType linear normalization around the default value.
 * Custom avar remapping inside the font is applied later by the shaping engine.
 */
export function normalizeOpenTypeAxis(a: Axis, value: number): number {
  const v = clampAxis(a, value);
  let result = 0;
  if (v < a.default) result = -(a.default - v) / (a.default - a.min);
  else if (v > a.default) result = (v - a.default) / (a.max - a.default);
  return result === 0 ? 0 : result;
}

/** Map rendered CSS pixels directly to opsz, with optional proportional emphasis. */
export function opticalSize(a: Axis, renderedPx: number, factor = 1): number {
  positive(renderedPx, "rendered font size");
  positive(factor, "optical factor");
  const mapped = renderedPx * factor;
  finite(mapped, "optical size");
  return clampAxis(a, mapped);
}

export interface AxisSettings {
  wght: number;
  /** Fixed optical size used only in manual mode. */
  opsz: number;
  wdth: number;
  slnt: number;
  SOFT: number;
  WONK: number;
  opticalMode: OpticalMode;
  /** Multiplier applied to rendered pixels in engine-controlled auto mode. */
  opticalFactor: number;
}

export type TypeRole = "heading" | "body";
export type VariableSettings = Record<TypeRole, AxisSettings>;

export const DEFAULT_VARIABLE_SETTINGS: Readonly<VariableSettings> = {
  heading: { wght: 480, opsz: 72, wdth: 100, slnt: 0, SOFT: 25, WONK: 1, opticalMode: "auto", opticalFactor: 1 },
  body: { wght: 400, opsz: 14, wdth: 100, slnt: 0, SOFT: 0, WONK: 0, opticalMode: "auto", opticalFactor: 1 },
};

export function defaultVariableSettings(): VariableSettings {
  return {
    heading: { ...DEFAULT_VARIABLE_SETTINGS.heading },
    body: { ...DEFAULT_VARIABLE_SETTINGS.body },
  };
}

export interface AxisPreset {
  readonly label: string;
  readonly description: string;
  readonly settings: VariableSettings;
}

function preset(heading: Partial<AxisSettings>, body: Partial<AxisSettings> = {}): VariableSettings {
  return {
    heading: { ...DEFAULT_VARIABLE_SETTINGS.heading, ...heading },
    body: { ...DEFAULT_VARIABLE_SETTINGS.body, ...body },
  };
}

export const AXIS_PRESETS = {
  editorial: {
    label: "Editorial",
    description: "Balanced headings and comfortable reading text.",
    settings: preset({}),
  },
  billboard: {
    label: "Billboard",
    description: "Heavy, condensed display type with an inclined stance.",
    settings: preset({ wght: 850, wdth: 62, slnt: -6, SOFT: 0, WONK: 1 }, { wght: 450, wdth: 90 }),
  },
  expanded: {
    label: "Expanded",
    description: "Wide letterforms and softened serif details.",
    settings: preset({ wght: 700, wdth: 135, slnt: 0, SOFT: 100, WONK: 0 }, { wght: 380, wdth: 105, SOFT: 50 }),
  },
  whisper: {
    label: "Whisper",
    description: "Fine strokes, a gentle slant and quiet body text.",
    settings: preset({ wght: 180, wdth: 110, slnt: -3, SOFT: 70, WONK: 0, opticalMode: "manual", opsz: 144 }, { wght: 300 }),
  },
} satisfies Record<string, AxisPreset>;

export type AxisPresetId = keyof typeof AXIS_PRESETS;

export function settingsFromPreset(id: AxisPresetId): VariableSettings {
  const p = AXIS_PRESETS[id];
  if (!p) throw new RangeError("Unknown axis preset");
  return { heading: { ...p.settings.heading }, body: { ...p.settings.body } };
}

export interface ResolvedAxes {
  readonly values: Partial<Record<AxisTag, number>>;
  readonly clamped: readonly AxisTag[];
  readonly unsupported: readonly AxisTag[];
  readonly fontVariationSettings: string;
  readonly fontOpticalSizing: "auto" | "none";
}

export function variationSettings(values: Partial<Record<AxisTag, number>>, font: VariableFont): string {
  const entries: string[] = [];
  for (const key of Object.keys(values)) {
    if (!(AXIS_TAGS as readonly string[]).includes(key)) {
      throw new RangeError(`Unknown font axis: ${key}`);
    }
  }
  for (const tag of AXIS_TAGS) {
    const value = values[tag];
    if (value === undefined) continue;
    finite(value, tag);
    const a = supportedAxis(font, tag);
    if (!a) continue;
    const bounded = clampAxis(a, round(value, 3));
    entries.push(`"${tag}" ${cssNumber(bounded)}`);
  }
  return entries.length ? entries.join(", ") : "normal";
}

export function resolveAxes(font: VariableFont, renderedPx: number, settings: AxisSettings): ResolvedAxes {
  positive(renderedPx, "rendered font size");
  positive(settings.opticalFactor, "optical factor");
  if (!["auto", "native", "manual"].includes(settings.opticalMode)) {
    throw new RangeError("Unknown optical sizing mode");
  }
  const values: Partial<Record<AxisTag, number>> = {};
  const clamped: AxisTag[] = [];
  const unsupported: AxisTag[] = [];
  for (const tag of AXIS_TAGS) {
    finite(settings[tag], tag);
    const a = supportedAxis(font, tag);
    if (!a) {
      unsupported.push(tag);
      continue;
    }
    if (tag === "opsz" && settings.opticalMode === "native") continue;
    const requested = tag === "opsz" && settings.opticalMode === "auto"
      ? renderedPx * settings.opticalFactor
      : settings[tag];
    finite(requested, tag);
    const value = clampAxis(a, requested);
    if (value !== requested) clamped.push(tag);
    values[tag] = value;
  }
  return {
    values,
    clamped,
    unsupported,
    fontVariationSettings: variationSettings(values, font),
    fontOpticalSizing: settings.opticalMode === "native" ? "auto" : "none",
  };
}

export function axisDeclarations(font: VariableFont, renderedPx: number, settings: AxisSettings): string {
  const r = resolveAxes(font, renderedPx, settings);
  return `font-optical-sizing: ${r.fontOpticalSizing};\nfont-variation-settings: ${r.fontVariationSettings};`;
}

function checkPrefix(prefix: string): string {
  if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(prefix)) {
    throw new RangeError("Prefix must start with a letter and contain only letters, digits and hyphens");
  }
  return prefix;
}

function checkSelector(selector: string): string {
  if (!(selector === ":root" || /^(?:[a-zA-Z][a-zA-Z0-9-]*|[.#][a-zA-Z_][a-zA-Z0-9_-]*)$/.test(selector))) {
    throw new RangeError("Selector must be :root, an element, a class or an id");
  }
  return selector;
}

/** Export variable-axis examples for the current preview viewport. */
export function exportAxesCSS(
  families: { heading: string; body: string },
  sizes: { heading: number; body: number },
  settings: VariableSettings,
  options: { prefix?: string; selector?: string } = {},
): string {
  const prefix = checkPrefix(options.prefix ?? "type");
  const selector = checkSelector(options.selector ?? ":root");
  const scope = selector === ":root" ? "" : `${selector} `;
  const lines = [
    "/* Type Foundry — variable axes at the current preview sizes */",
  ];
  for (const role of ["heading", "body"] as const) {
    const font = variableFontFor(families[role]);
    lines.push(
      "",
      `/* ${font.name}: ${role}, ${cssNumber(round(sizes[role], 3))}px */`,
      `${scope}.${prefix}-${role}-axes {`,
      `  font-family: ${font.family};`,
      `  font-weight: ${cssNumber(round(clampAxis(font.axes.wght!, settings[role].wght), 3))};`,
      "  font-synthesis: none;",
      ...axisDeclarations(font, sizes[role], settings[role]).split("\n").map(line => `  ${line}`),
      "}",
    );
  }
  return lines.join("\n") + "\n";
}

/** Linear interpolation between presets; optical modes switch at the midpoint. */
export function interpolateAxes(from: AxisSettings, to: AxisSettings, progress: number): AxisSettings {
  const t = clamp(progress, 0, 1);
  const mix = (a: number, b: number) => finite(a + (finite(b, "axis") - finite(a, "axis")) * t, "interpolated axis");
  const result = { ...to };
  for (const tag of AXIS_TAGS) result[tag] = mix(from[tag], to[tag]);
  result.WONK = Math.floor(result.WONK + 0.5);
  result.opticalFactor = mix(from.opticalFactor, to.opticalFactor);
  result.opticalMode = t < 0.5 ? from.opticalMode : to.opticalMode;
  return result;
}
