import { integer, nonNegative, positive } from "./units";

/** Average proportional Latin glyph width, as a fraction of the em. An approximation. */
export const DEFAULT_CHAR_WIDTH = 0.5;
export const MIN_COMFORTABLE_CPL = 45;
export const IDEAL_CPL = 66;
export const MAX_COMFORTABLE_CPL = 75;

export type MeasureRating = "narrow" | "comfortable" | "wide";

export interface MeasureOptions {
  /** Average glyph advance divided by font size. */
  charWidth?: number;
  /** Additional tracking in em; negative values tighten text. */
  tracking?: number;
}

export function characterAdvance(fontSize: number, options: MeasureOptions = {}): number {
  positive(fontSize, "fontSize");
  const { charWidth = DEFAULT_CHAR_WIDTH, tracking = 0 } = options;
  positive(charWidth, "charWidth");
  if (!Number.isFinite(tracking)) throw new RangeError("tracking must be a finite number");
  const advance = fontSize * (charWidth + tracking);
  if (!Number.isFinite(advance) || advance <= 0) throw new RangeError("Character advance must be positive and finite");
  return advance;
}

/** Estimated whole characters fitting in a line. */
export function estimateCPL(width: number, fontSize: number, options: MeasureOptions = {}): number {
  nonNegative(width, "width");
  const result = width / characterAdvance(fontSize, options);
  if (!Number.isFinite(result)) throw new RangeError("Characters per line is outside the representable range");
  return Math.floor(result + Number.EPSILON * Math.max(1, result) * 4);
}

/** Width needed for a target number of characters. */
export function widthForCPL(cpl: number, fontSize: number, options: MeasureOptions = {}): number {
  nonNegative(cpl, "cpl");
  const width = cpl * characterAdvance(fontSize, options);
  if (!Number.isFinite(width)) throw new RangeError("Measure width is outside the representable range");
  return width;
}

export function rateMeasure(cpl: number): MeasureRating {
  nonNegative(cpl, "cpl");
  if (cpl < MIN_COMFORTABLE_CPL) return "narrow";
  if (cpl > MAX_COMFORTABLE_CPL) return "wide";
  return "comfortable";
}

export function countCharacters(text: string): number {
  if (typeof Intl.Segmenter === "function") {
    let count = 0;
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    count = [...segmenter.segment(text)].length;
    return count;
  }
  return Array.from(text).length;
}

/** Calibrate average glyph width from a measured sample at the same font size. */
export function averageCharWidth(sampleWidth: number, text: string, fontSize: number): number {
  positive(sampleWidth, "sampleWidth");
  positive(fontSize, "fontSize");
  const count = countCharacters(text);
  if (count === 0) throw new RangeError("Sample text must not be empty");
  return sampleWidth / count / fontSize;
}

/** Rough line count based on average capacity, not word-aware browser wrapping. */
export function estimateLines(text: string, cpl: number): number {
  integer(cpl, "cpl", 1, Number.MAX_SAFE_INTEGER);
  if (text.length === 0) return 0;
  return text.split(/\r\n|\r|\n/).reduce((total, paragraph) => {
    return total + Math.max(1, Math.ceil(countCharacters(paragraph) / cpl));
  }, 0);
}
