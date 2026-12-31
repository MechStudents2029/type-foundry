import { clamp, integer, nonNegative, positive } from "./units";

export type SnapMode = "nearest" | "ceil" | "floor";

function checkMode(mode: SnapMode): void {
  if (mode !== "nearest" && mode !== "ceil" && mode !== "floor") {
    throw new RangeError(`Unknown snapping mode: ${String(mode)}`);
  }
}

/** Snap a non-negative length to a multiple of unit. Halfway values round upward. */
export function snapToGrid(value: number, unit = 4, mode: SnapMode = "nearest"): number {
  nonNegative(value, "value");
  positive(unit, "unit");
  checkMode(mode);
  const quotient = value / unit;
  if (!Number.isFinite(quotient)) throw new RangeError("Grid ratio is outside the representable range");
  const nearest = Math.round(quotient);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(quotient)) * 4;
  const adjusted = Math.abs(quotient - nearest) <= tolerance ? nearest : quotient;
  let units: number;
  switch (mode) {
    case "nearest": units = Math.floor(adjusted + 0.5); break;
    case "ceil": units = Math.ceil(adjusted); break;
    case "floor": units = Math.floor(adjusted); break;
    default: throw new RangeError("Unknown snapping mode");
  }
  const result = units * unit;
  if (!Number.isFinite(result)) throw new RangeError("Snapped length is outside the representable range");
  return result === 0 ? 0 : result;
}

export function isOnGrid(value: number, unit = 4, tolerance = 1e-8): boolean {
  nonNegative(value, "value");
  positive(unit, "unit");
  nonNegative(tolerance, "tolerance");
  return Math.abs(value - Math.round(value / unit) * unit) <= tolerance;
}

/**
 * Suggest proportionally tighter leading for larger type.
 * Body leading is used at and below base; display leading at 4× base and above.
 */
export function recommendedLeading(fontSize: number, base = 16, body = 1.5, display = 1.1): number {
  positive(fontSize, "fontSize");
  positive(base, "base");
  positive(body, "body");
  positive(display, "display");
  if (body < 1 || display < 1) throw new RangeError("Leading ratios must be at least 1");
  const t = clamp(Math.log(fontSize / base) / Math.log(4), 0, 1);
  return body + (display - body) * t;
}

export interface LineHeight {
  readonly px: number;
  readonly ratio: number;
  readonly units: number;
  readonly desired: number;
}

export interface LineHeightOptions {
  base?: number;
  unit?: number;
  leading?: number;
  snap?: boolean;
  mode?: SnapMode;
}

/** Compute leading, keeping the resulting line box at least as tall as the font size. */
export function lineHeight(fontSize: number, options: LineHeightOptions = {}): LineHeight {
  positive(fontSize, "fontSize");
  const { base = 16, unit = 4, snap = true, mode = "nearest" } = options;
  positive(unit, "unit");
  positive(base, "base");
  checkMode(mode);
  const leading = options.leading ?? recommendedLeading(fontSize, base);
  positive(leading, "leading");
  if (leading < 1) throw new RangeError("leading must be at least 1");
  const desired = fontSize * leading;
  if (!Number.isFinite(desired)) throw new RangeError("Line height is outside the representable range");
  if (!snap) return { px: desired, ratio: leading, units: desired / unit, desired };
  let px = snapToGrid(desired, unit, mode);
  if (px < fontSize || px === 0) {
    px = Math.max(unit, snapToGrid(fontSize, unit, "ceil"));
  }
  return { px, ratio: px / fontSize, units: px / unit, desired };
}

export interface RhythmBlock {
  readonly lineHeight: number;
  readonly lines: number;
  /** Space after this block, before snapping. */
  readonly gap?: number;
}

export interface RhythmEntry {
  readonly start: number;
  readonly end: number;
  readonly height: number;
  readonly gap: number;
  readonly units: number;
}

/** Lay out consecutive blocks; every block and trailing gap occupy whole grid units. */
export function verticalRhythm(blocks: readonly RhythmBlock[], unit = 4, offset = 0): {
  entries: RhythmEntry[];
  total: number;
} {
  positive(unit, "unit");
  nonNegative(offset, "offset");
  let cursor = snapToGrid(offset, unit, "ceil");
  const entries: RhythmEntry[] = [];
  for (const block of blocks) {
    positive(block.lineHeight, "block.lineHeight");
    integer(block.lines, "block.lines", 0, 100000);
    const gapInput = nonNegative(block.gap ?? 0, "block.gap");
    const height = snapToGrid(block.lineHeight * block.lines, unit, "ceil");
    const gap = snapToGrid(gapInput, unit, "nearest");
    const start = cursor;
    const end = start + height;
    if (!Number.isFinite(end + gap)) throw new RangeError("Vertical rhythm is outside the representable range");
    entries.push({ start, end, height, gap, units: (height + gap) / unit });
    cursor = end + gap;
  }
  return { entries, total: cursor };
}
