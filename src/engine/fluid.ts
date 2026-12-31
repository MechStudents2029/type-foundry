import { clamp, cssNumber, finite, nonNegative, positive, DEFAULT_ROOT_SIZE } from "./units";

export interface FluidInput {
  minSize: number;
  maxSize: number;
  minViewport: number;
  maxViewport: number;
  rootSize?: number;
}

export interface FluidValue {
  /** Size at and below the minimum viewport. */
  readonly start: number;
  /** Size at and above the maximum viewport. */
  readonly end: number;
  /** Numeric bounds of CSS clamp(), independent of growth direction. */
  readonly min: number;
  readonly max: number;
  readonly minViewport: number;
  readonly maxViewport: number;
  readonly rootSize: number;
  /** Change in font-size px per viewport px. */
  readonly slope: number;
  /** Extrapolated font-size px at viewport width zero; may be negative. */
  readonly intercept: number;
  readonly interceptRem: number;
  readonly vw: number;
  readonly css: string;
}

function signedTerm(value: number): string {
  return value < 0 ? ` - ${cssNumber(-value)}vw` : ` + ${cssNumber(value)}vw`;
}

/**
 * Derive the straight line through (minViewport, minSize) and (maxViewport, maxSize).
 * minSize/maxSize name the sizes at those two viewport endpoints; the second may
 * be smaller, which occurs for negative steps when the desktop ratio is steeper.
 */
export function fluidType(input: FluidInput): FluidValue {
  const { minSize, maxSize, minViewport, maxViewport, rootSize = DEFAULT_ROOT_SIZE } = input;
  positive(minSize, "minSize");
  positive(maxSize, "maxSize");
  nonNegative(minViewport, "minViewport");
  positive(maxViewport, "maxViewport");
  positive(rootSize, "rootSize");
  if (maxViewport <= minViewport) throw new RangeError("maxViewport must be greater than minViewport");

  const slope = (maxSize - minSize) / (maxViewport - minViewport);
  const intercept = minSize - slope * minViewport;
  const vw = slope * 100;
  for (const [name, value] of Object.entries({ slope, intercept, vw, a: minSize / rootSize, b: maxSize / rootSize, c: intercept / rootSize })) {
    finite(value, name);
  }
  const min = Math.min(minSize, maxSize);
  const max = Math.max(minSize, maxSize);
  const interceptRem = intercept / rootSize;
  let css: string;
  if (minSize === maxSize) {
    css = `${cssNumber(minSize / rootSize)}rem`;
  } else {
    const preferred = interceptRem === 0
      ? `${cssNumber(vw)}vw`
      : `calc(${cssNumber(interceptRem)}rem${signedTerm(vw)})`;
    css = `clamp(${cssNumber(min / rootSize)}rem, ${preferred}, ${cssNumber(max / rootSize)}rem)`;
  }
  return { start: minSize, end: maxSize, min, max, minViewport, maxViewport, rootSize, slope, intercept, interceptRem, vw, css };
}

export function evaluateFluid(value: Pick<FluidValue, "min" | "max" | "slope" | "intercept">, viewport: number): number {
  nonNegative(viewport, "viewport");
  return Math.min(value.max, Math.max(value.min, value.intercept + value.slope * viewport));
}

const NUM = "(-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))";
const FIXED = new RegExp(`^${NUM}rem$`);
const CLAMP = new RegExp(`^clamp\\(\\s*${NUM}rem\\s*,\\s*(.*?)\\s*,\\s*${NUM}rem\\s*\\)$`);
const CALC = new RegExp(`^calc\\(\\s*${NUM}rem\\s+([+-])\\s+${NUM}vw\\s*\\)$`);
const SUM = new RegExp(`^${NUM}rem\\s+([+-])\\s+${NUM}vw$`);
const ONLY_VW = new RegExp(`^${NUM}vw$`);

export interface ParsedFluid {
  readonly min: number;
  readonly max: number;
  readonly slope: number;
  readonly intercept: number;
}

/** Parse the rem/vw CSS subset emitted by fluidType and return values in px. */
export function parseFluidCSS(css: string, rootSize = DEFAULT_ROOT_SIZE): ParsedFluid {
  positive(rootSize, "rootSize");
  const source = css.trim();
  const fixed = FIXED.exec(source);
  if (fixed) {
    const size = positive(Number(fixed[1]) * rootSize, "font size");
    return { min: size, max: size, slope: 0, intercept: size };
  }
  const match = CLAMP.exec(source);
  if (!match) throw new SyntaxError(`Unsupported fluid CSS: ${css}`);
  const min = positive(Number(match[1]) * rootSize, "minimum font size");
  const preferred = match[2]!.trim();
  const max = positive(Number(match[3]) * rootSize, "maximum font size");
  if (min > max) throw new RangeError("CSS minimum must not exceed maximum");
  let intercept = 0;
  let vw = 0;
  const only = ONLY_VW.exec(preferred);
  if (only) {
    vw = Number(only[1]);
  } else {
    const sum = CALC.exec(preferred) ?? SUM.exec(preferred);
    if (!sum) throw new SyntaxError(`Unsupported preferred value: ${preferred}`);
    intercept = Number(sum[1]) * rootSize;
    vw = Number(sum[3]) * (sum[2] === "-" ? -1 : 1);
  }
  finite(intercept, "intercept");
  finite(vw, "vw");
  return { min, max, intercept, slope: vw / 100 };
}

export function evaluateFluidCSS(css: string, viewport: number, rootSize = DEFAULT_ROOT_SIZE): number {
  return evaluateFluid(parseFluidCSS(css, rootSize), viewport);
}

/** Find the viewport at which the unclamped line reaches a given size. */
export function viewportForSize(value: FluidValue, size: number): number {
  finite(size, "size");
  if (value.slope === 0) throw new RangeError("A constant font size has no unique viewport");
  return (size - value.intercept) / value.slope;
}

export function fluidProgress(viewport: number, minViewport: number, maxViewport: number): number {
  nonNegative(viewport, "viewport");
  nonNegative(minViewport, "minViewport");
  positive(maxViewport, "maxViewport");
  if (maxViewport <= minViewport) throw new RangeError("maxViewport must be greater than minViewport");
  return clamp((viewport - minViewport) / (maxViewport - minViewport), 0, 1);
}

/**
 * Estimate WCAG-oriented zoom risk: if the maximum is more than twice the minimum,
 * text resizing can be limited because vw does not respond to font-size preferences.
 */
export function zoomRatio(value: Pick<FluidValue, "min" | "max">): number {
  return value.max / value.min;
}
