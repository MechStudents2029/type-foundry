import { isOnGrid, lineHeight, snapToGrid } from "./rhythm";
import { resolveStep, type TypographyStep, type TypographySystem } from "./system";
import { clamp, cssNumber, finite, integer, nonNegative, positive, round } from "./units";

export const LAYOUTS = ["editorial", "poster", "specimen"] as const;
export type Layout = typeof LAYOUTS[number];
export const LAYOUT_LABELS: Record<Layout, string> = {
  editorial: "Editorial article",
  poster: "Poster",
  specimen: "Specimen",
};

export function nextLayout(layout: Layout, direction: 1 | -1 = 1): Layout {
  const i = LAYOUTS.indexOf(layout);
  if (i < 0) throw new RangeError("Unknown layout");
  return LAYOUTS[(i + direction + LAYOUTS.length) % LAYOUTS.length]!;
}

export interface CompositionType {
  fontSize: number;
  lineHeight: number;
}

/**
 * Derive a composition size from the Day 1 scale.
 * maxSize adapts large display type to the available canvas width.
 */
export function compositionType(
  system: TypographySystem,
  step: TypographyStep,
  viewport: number,
  multiplier = 1,
  maxSize = Infinity,
  lockToGrid = true,
): CompositionType {
  positive(multiplier, "composition multiplier");
  if (maxSize !== Infinity) positive(maxSize, "maximum composition size");
  const base = resolveStep(system, step, viewport);
  const fontSize = Math.min(positive(base.fontSize * multiplier, "composition size"), maxSize);
  const c = system.config;
  const snap = lockToGrid && c.snap;
  if (fontSize === base.fontSize) {
    return { fontSize, lineHeight: resolveStep(system, step, viewport, snap).lineHeight };
  }
  const leading = lineHeight(fontSize, {
    base: resolveBase(system, viewport),
    unit: c.baseline,
    snap,
    mode: c.snapMode,
  }).px;
  return { fontSize, lineHeight: leading };
}

function resolveBase(system: TypographySystem, viewport: number): number {
  const c = system.config;
  const t = clamp((viewport - c.minViewport) / (c.maxViewport - c.minViewport), 0, 1);
  return c.minBase + (c.maxBase - c.minBase) * t;
}

/** A spacing length of at least one baseline unit. */
export function compositionSpace(units: number, baseline: number): number {
  positive(baseline, "baseline");
  integer(units, "spacing units", 1, 1000);
  return units * baseline;
}

export interface BaselineGrid {
  unit: number;
  majorEvery: number;
  major: number;
  backgroundImage: string;
  backgroundSize: string;
  labels: { y: number; label: string }[];
}

/**
 * Generate a gradient grid originating at the top of the composition's content.
 * Lines grow downward from each multiple and are clipped by the overlay.
 */
export function baselineGrid(unit: number, height: number, strength = 1): BaselineGrid {
  positive(unit, "baseline");
  nonNegative(height, "grid height");
  if (finite(strength, "grid strength") < 0 || strength > 1) throw new RangeError("Grid strength must be between 0 and 1");
  const thickness = Math.min(1, unit / 2);
  // Choose a labeling interval of roughly 32px or more, in whole baseline units.
  let majorEvery = Math.max(1, Math.ceil(32 / unit));
  // Use familiar multiples while keeping the same underlying baseline.
  if (unit >= 2 && unit <= 10) {
    const candidates = [1, 2, 4, 5, 8, 10, 16, 20];
    majorEvery = candidates.find(n => n * unit >= 32) ?? majorEvery;
  }
  const major = unit * majorEvery;
  finite(major, "major grid interval");
  const minorAlpha = round(0.17 * strength, 3);
  const majorAlpha = round(0.36 * strength, 3);
  const gradient = (alpha: number, interval: number) => {
    const color = `color-mix(in srgb, var(--grid-ink) ${cssNumber(round(alpha * 100, 2))}%, transparent)`;
    return `repeating-linear-gradient(to bottom, ${color} 0, ${color} ${cssNumber(thickness)}px, transparent ${cssNumber(thickness)}px, transparent ${cssNumber(interval)}px)`;
  };
  const labels: { y: number; label: string }[] = [];
  // Bound label count for unusually tall canvases without changing the grid itself.
  const labelEvery = Math.max(1, Math.ceil(height / major / 200));
  for (let i = 0; ; i += labelEvery) {
    const y = i * major;
    if (y >= height) break;
    labels.push({ y, label: cssNumber(round(y, 2)) });
  }
  return {
    unit,
    majorEvery,
    major,
    backgroundImage: `${gradient(majorAlpha, major)}, ${gradient(minorAlpha, unit)}`,
    backgroundSize: "100% 100%",
    labels,
  };
}

export interface Alignment {
  offset: number;
  aligned: boolean;
  nearest: number;
}

/** Signed distance from a block edge to the nearest baseline grid line. */
export function gridAlignment(position: number, unit: number, tolerance = 0.75): Alignment {
  finite(position, "position");
  positive(unit, "baseline");
  nonNegative(tolerance, "tolerance");
  const abs = Math.abs(position);
  const nearest = Math.sign(position) * snapToGrid(abs, unit, "nearest");
  const offset = position - nearest;
  return {
    offset: Math.abs(offset) < 1e-9 ? 0 : offset,
    aligned: position >= 0 && (isOnGrid(position, unit) || Math.abs(offset) <= tolerance),
    nearest: nearest === 0 ? 0 : nearest,
  };
}

export const SHORTCUTS = [
  { keys: "1", action: "editorial", description: "Editorial article layout" },
  { keys: "2", action: "poster", description: "Poster layout" },
  { keys: "3", action: "specimen", description: "Specimen layout" },
  { keys: "L", action: "next-layout", description: "Next layout (Shift + L: previous)" },
  { keys: "G", action: "grid", description: "Show or hide the baseline grid" },
  { keys: "O", action: "optical", description: "Cycle optical sizing for the edited role" },
  { keys: "[ / ]", action: "lighter", description: "Decrease or increase weight by 25" },
  { keys: "T", action: "theme", description: "Switch between light and dark themes" },
  { keys: "C", action: "composition", description: "Go to the composition studio" },
  { keys: "?", action: "help", description: "Open keyboard shortcuts" },
] as const;

export type ShortcutAction =
  | Layout
  | "next-layout"
  | "previous-layout"
  | "grid"
  | "optical"
  | "lighter"
  | "heavier"
  | "theme"
  | "composition"
  | "help";

export interface ShortcutInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  editable?: boolean;
}

export function shortcutAction(input: ShortcutInput): ShortcutAction | null {
  if (input.defaultPrevented || input.isComposing || input.editable ||
      input.ctrlKey || input.metaKey || input.altKey) return null;
  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;
  if (key === "[" || key === "]") {
    if (input.shiftKey) return null;
    return key === "[" ? "lighter" : "heavier";
  }
  if (input.repeat) return null;
  if (key === "?") return "help";
  if (input.shiftKey) return key === "l" ? "previous-layout" : null;
  switch (key) {
    case "1": return "editorial";
    case "2": return "poster";
    case "3": return "specimen";
    case "l": return "next-layout";
    case "g": return "grid";
    case "o": return "optical";
    case "t": return "theme";
    case "c": return "composition";
    default: return null;
  }
}
