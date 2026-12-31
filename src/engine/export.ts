import type { TypographySystem } from "./system";
import { buildTypography } from "./system";
import { ratioLabel } from "./scale";
import { cssNumber, integer, pxToRem, round } from "./units";

export interface ExportOptions {
  prefix?: string;
  selector?: string;
  includeFonts?: boolean;
  includeUtilities?: boolean;
  /** Decimal places for exported lengths. Omit to preserve full numeric precision. */
  precision?: number;
}

export type FontPair = "fraunces-roboto" | "roboto" | "swap";

export const FONT_PAIRS = {
  "fraunces-roboto": {
    label: "Fraunces + Roboto Flex",
    heading: '"Fraunces Variable", Georgia, serif',
    body: '"Roboto Flex Variable", Arial, sans-serif',
  },
  roboto: {
    label: "Roboto Flex throughout",
    heading: '"Roboto Flex Variable", Arial, sans-serif',
    body: '"Roboto Flex Variable", Arial, sans-serif',
  },
  swap: {
    label: "Roboto Flex + Fraunces",
    heading: '"Roboto Flex Variable", Arial, sans-serif',
    body: '"Fraunces Variable", Georgia, serif',
  },
} as const;

function validatePrefix(prefix: string): string {
  if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(prefix)) {
    throw new RangeError("Prefix must start with a letter and contain only letters, digits and hyphens");
  }
  return prefix;
}

function validateSelector(selector: string): string {
  // A single simple scope: :root, an element, a class or an id.
  if (!(selector === ":root" || /^(?:[a-zA-Z][a-zA-Z0-9-]*|[.#][a-zA-Z_][a-zA-Z0-9_-]*)$/.test(selector))) {
    throw new RangeError("Selector must be :root, an element, a class or an id");
  }
  return selector;
}

/** Export deterministic, dependency-free CSS. Comments contain only validated or controlled text. */
export function exportCSS(
  system: TypographySystem = buildTypography(),
  options: ExportOptions & { fonts?: FontPair } = {},
): string {
  const prefix = validatePrefix(options.prefix ?? "type");
  const selector = validateSelector(options.selector ?? ":root");
  const { includeFonts = true, includeUtilities = false, fonts = "fraunces-roboto", precision } = options;
  if (precision !== undefined) integer(precision, "precision", 2, 10);
  const compact = (value: string): string => {
    if (precision === undefined) return value;
    return value.replace(/-?(?:\d+(?:\.\d+)?|\.\d+)(rem|vw)/g, (match: string, unit: string) => {
      const numeric = Number(match.slice(0, -unit.length));
      const rounded = round(numeric, precision);
      return cssNumber(rounded === 0 && unit === "rem" && numeric > 0 ? numeric : rounded) + unit;
    });
  };
  if (!Object.prototype.hasOwnProperty.call(FONT_PAIRS, fonts)) throw new RangeError("Unknown font pairing");
  const c = system.config;
  const pair = FONT_PAIRS[fonts];
  const p = `--${prefix}-`;
  const length = (px: number) => `${cssNumber(pxToRem(px, c.rootSize))}rem`;

  const lines: string[] = [
    "/* Type Foundry — fluid modular scale */",
    `/* ${ratioLabel(c.minRatio)} at ${cssNumber(c.minViewport)}px → ${ratioLabel(c.maxRatio)} at ${cssNumber(c.maxViewport)}px */`,
    `/* Assumes a ${cssNumber(c.rootSize)}px root font size. */`,
    `${selector} {`,
    `  ${p}baseline: ${compact(length(c.baseline))};`,
    `  ${p}measure: ${compact(system.measure.css)};`,
  ];
  if (includeFonts) {
    lines.push(`  ${p}font-heading: ${pair.heading};`);
    lines.push(`  ${p}font-body: ${pair.body};`);
  }
  for (const step of system.steps) {
    lines.push("");
    lines.push(`  /* Step ${step.step}: ${step.role} */`);
    lines.push(`  ${p}size-${step.key}: ${compact(step.fontSize.css)};`);
    lines.push(`  ${p}leading-${step.key}: ${compact(step.lineHeight.css)};`);
  }
  lines.push("}");

  if (includeUtilities) {
    const scope = selector === ":root" ? "" : `${selector} `;
    lines.push("");
    for (const step of system.steps) {
      lines.push(
        `${scope}.${prefix}-step-${step.key} {`,
        `  font-size: var(${p}size-${step.key});`,
        `  line-height: var(${p}leading-${step.key});`,
        `  font-family: var(${p}${step.step >= 2 ? "font-heading" : "font-body"}, ${step.step >= 2 ? pair.heading.split(",")[0] : pair.body.split(",")[0]}, ${step.step >= 2 ? "serif" : "sans-serif"});`,
        "}",
      );
    }
    lines.push(
      `${scope}.${prefix}-measure {`,
      `  max-inline-size: var(${p}measure);`,
      "}",
    );
  }
  return lines.join("\n") + "\n";
}

/** Read top-level custom properties from the first declaration block of an export. */
export function parseCSSVariables(css: string): Record<string, string> {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const open = clean.indexOf("{");
  const close = clean.indexOf("}", open + 1);
  if (open < 0 || close < 0) throw new SyntaxError("Expected a CSS declaration block");
  const result: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const declaration of clean.slice(open + 1, close).split(";")) {
    const trimmed = declaration.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon < 0 || !trimmed.startsWith("--")) throw new SyntaxError(`Invalid custom property: ${trimmed}`);
    const name = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim();
    if (!/^--[a-zA-Z0-9_-]+$/.test(name) || value === "") throw new SyntaxError(`Invalid custom property: ${trimmed}`);
    if (Object.prototype.hasOwnProperty.call(result, name)) throw new SyntaxError(`Duplicate custom property: ${name}`);
    result[name] = value;
  }
  return result;
}
