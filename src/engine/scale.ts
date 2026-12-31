import { finite, integer, positive, DEFAULT_ROOT_SIZE } from "./units";

/** Just-intonation approximations commonly used by typographic modular scales. */
export const RATIOS = {
  "minor-second": { label: "Minor second", value: 16 / 15, description: "Subtle hierarchy for dense interfaces." },
  "major-second": { label: "Major second", value: 9 / 8, description: "Quiet contrast for compact reading." },
  "minor-third": { label: "Minor third", value: 6 / 5, description: "Balanced hierarchy for mobile editorial text." },
  "major-third": { label: "Major third", value: 5 / 4, description: "A versatile contrast for articles and interfaces." },
  "perfect-fourth": { label: "Perfect fourth", value: 4 / 3, description: "Clear section headings without overwhelming the body." },
  "augmented-fourth": { label: "Augmented fourth", value: Math.SQRT2, description: "Distinctive contrast between editorial levels." },
  "perfect-fifth": { label: "Perfect fifth", value: 3 / 2, description: "Strong headings for magazine layouts." },
  "minor-sixth": { label: "Minor sixth", value: 8 / 5, description: "Dramatic hierarchy for short-form features." },
  "golden-ratio": { label: "Golden ratio", value: (1 + Math.sqrt(5)) / 2, description: "Expressive display type and large jumps." },
  "major-sixth": { label: "Major sixth", value: 5 / 3, description: "Bold contrast for covers." },
  "octave": { label: "Octave", value: 2, description: "Doubling sizes for posters." },
} as const;

export type RatioName = keyof typeof RATIOS;
export type Ratio = RatioName | number;
export const RATIO_NAMES = Object.keys(RATIOS) as RatioName[];

export function resolveRatio(ratio: Ratio): number {
  if (typeof ratio === "number") {
    finite(ratio, "ratio");
    if (ratio < 1 || ratio > 4) throw new RangeError("ratio must be between 1 and 4");
    return ratio;
  }
  if (!Object.prototype.hasOwnProperty.call(RATIOS, ratio)) {
    throw new RangeError(`Unknown modular scale ratio: ${String(ratio)}`);
  }
  return RATIOS[ratio].value;
}

export function ratioLabel(ratio: Ratio): string {
  resolveRatio(ratio);
  return typeof ratio === "number" ? `Custom ×${Number(ratio.toFixed(3))}` : RATIOS[ratio].label;
}

/** size(n) = base × ratio^n. Fractional steps interpolate geometrically. */
export function scaleSize(base: number, ratio: Ratio, step: number): number {
  positive(base, "base");
  finite(step, "step");
  const r = resolveRatio(ratio);
  const value = base * r ** step;
  if (!Number.isFinite(value) || value <= 0) throw new RangeError("Scale size is outside the representable range");
  return value;
}

export function stepToken(step: number): string {
  integer(step, "step", -20, 20);
  return step < 0 ? `-${-step}` : String(step);
}

export interface ScaleStep {
  readonly step: number;
  readonly token: string;
  readonly px: number;
  readonly rem: number;
}

export interface ScaleOptions {
  base?: number;
  ratio?: Ratio;
  minStep?: number;
  maxStep?: number;
  rootSize?: number;
}

export function modularScale(options: ScaleOptions = {}): ScaleStep[] {
  const { base = 16, ratio = "major-third", minStep = -2, maxStep = 5, rootSize = DEFAULT_ROOT_SIZE } = options;
  positive(base, "base");
  positive(rootSize, "rootSize");
  resolveRatio(ratio);
  integer(minStep, "minStep", -20, 20);
  integer(maxStep, "maxStep", -20, 20);
  if (minStep > maxStep) throw new RangeError("minStep must not exceed maxStep");
  const result: ScaleStep[] = [];
  for (let step = minStep; step <= maxStep; step++) {
    const px = scaleSize(base, ratio, step);
    result.push({ step, token: stepToken(step), px, rem: px / rootSize });
  }
  return result;
}

/** Invert a modular scale; returns a fractional step when size lies between steps. */
export function stepForSize(size: number, base: number, ratio: Ratio): number {
  positive(size, "size");
  positive(base, "base");
  const r = resolveRatio(ratio);
  if (r === 1) {
    if (size === base) return 0;
    throw new RangeError("A unison scale cannot recover a step from a different size");
  }
  const step = Math.log(size / base) / Math.log(r);
  const nearest = Math.round(step);
  return Math.abs(step - nearest) < 1e-10 ? (nearest === 0 ? 0 : nearest) : step;
}

/** Recover the geometric ratio between two positive sizes separated by a given number of steps. */
export function ratioBetween(start: number, end: number, steps: number): number {
  positive(start, "start");
  positive(end, "end");
  integer(steps, "steps", 1, 40);
  return resolveRatio((end / start) ** (1 / steps));
}
