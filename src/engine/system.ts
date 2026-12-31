import { type Ratio, type ScaleStep, modularScale, resolveRatio } from "./scale";
import { evaluateFluid, type FluidValue, fluidType } from "./fluid";
import { lineHeight, type LineHeight, snapToGrid, type SnapMode } from "./rhythm";
import { IDEAL_CPL, widthForCPL } from "./measure";
import { DEFAULT_ROOT_SIZE, positive } from "./units";

export interface TypographyConfig {
  minBase: number;
  maxBase: number;
  minRatio: Ratio;
  maxRatio: Ratio;
  minViewport: number;
  maxViewport: number;
  minStep: number;
  maxStep: number;
  baseline: number;
  snap: boolean;
  snapMode: SnapMode;
  rootSize: number;
  measure: number;
}

export const DEFAULT_CONFIG: Readonly<TypographyConfig> = Object.freeze({
  minBase: 16,
  maxBase: 18,
  minRatio: "minor-third",
  maxRatio: "perfect-fourth",
  minViewport: 320,
  maxViewport: 1440,
  minStep: -2,
  maxStep: 5,
  baseline: 4,
  snap: true,
  snapMode: "nearest",
  rootSize: DEFAULT_ROOT_SIZE,
  measure: IDEAL_CPL,
});

export interface TypographyStep {
  readonly step: number;
  readonly key: string;
  readonly role: string;
  readonly small: ScaleStep;
  readonly large: ScaleStep;
  readonly fontSize: FluidValue;
  /** Fluid interpolation between the two endpoint line heights. */
  readonly lineHeight: FluidValue;
  readonly smallLine: LineHeight;
  readonly largeLine: LineHeight;
}

export interface TypographySystem {
  readonly config: Readonly<TypographyConfig>;
  readonly steps: readonly TypographyStep[];
  readonly measure: FluidValue;
}

export function stepRole(step: number): string {
  if (step <= -1) return step <= -2 ? "Caption" : "Small";
  if (step === 0) return "Body";
  if (step === 1) return "Lead";
  if (step === 2) return "Subheading";
  if (step === 3) return "Heading";
  if (step === 4) return "Title";
  return "Display";
}

/** Token names cannot begin with an extra ambiguity: negative steps use "negative-N". */
export function tokenKey(step: number): string {
  return step < 0 ? `negative-${-step}` : String(step);
}

export function buildTypography(partial: Partial<TypographyConfig> = {}): TypographySystem {
  const config: TypographyConfig = { ...DEFAULT_CONFIG, ...partial };
  resolveRatio(config.minRatio);
  resolveRatio(config.maxRatio);
  positive(config.baseline, "baseline");
  positive(config.measure, "measure");

  const small = modularScale({
    base: config.minBase, ratio: config.minRatio, minStep: config.minStep,
    maxStep: config.maxStep, rootSize: config.rootSize,
  });
  const large = modularScale({
    base: config.maxBase, ratio: config.maxRatio, minStep: config.minStep,
    maxStep: config.maxStep, rootSize: config.rootSize,
  });
  const viewport = { minViewport: config.minViewport, maxViewport: config.maxViewport, rootSize: config.rootSize };

  const steps = small.map((s, index): TypographyStep => {
    const l = large[index]!;
    const smallLine = lineHeight(s.px, { base: config.minBase, unit: config.baseline, snap: config.snap, mode: config.snapMode });
    const largeLine = lineHeight(l.px, { base: config.maxBase, unit: config.baseline, snap: config.snap, mode: config.snapMode });
    return {
      step: s.step,
      key: tokenKey(s.step),
      role: stepRole(s.step),
      small: s,
      large: l,
      fontSize: fluidType({ ...viewport, minSize: s.px, maxSize: l.px }),
      lineHeight: fluidType({ ...viewport, minSize: smallLine.px, maxSize: largeLine.px }),
      smallLine,
      largeLine,
    };
  });
  return {
    config,
    steps,
    measure: fluidType({
      ...viewport,
      minSize: widthForCPL(config.measure, config.minBase),
      maxSize: widthForCPL(config.measure, config.maxBase),
    }),
  };
}

export interface ResolvedStep {
  readonly fontSize: number;
  readonly lineHeight: number;
}

/**
 * Resolve a step at a preview viewport. When snapping is enabled, the preview
 * snaps intermediate line heights; exported CSS interpolates line heights
 * continuously between the two snapped endpoints.
 */
export function resolveStep(system: TypographySystem, step: TypographyStep, viewport: number, discrete = false): ResolvedStep {
  const fontSize = evaluateFluid(step.fontSize, viewport);
  let lh = evaluateFluid(step.lineHeight, viewport);
  if (discrete && system.config.snap) {
    lh = snapToGrid(lh, system.config.baseline, system.config.snapMode);
    if (lh < fontSize || lh === 0) lh = Math.max(system.config.baseline, snapToGrid(fontSize, system.config.baseline, "ceil"));
  }
  return { fontSize, lineHeight: lh };
}
