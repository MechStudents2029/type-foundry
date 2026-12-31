export const DEFAULT_ROOT_SIZE = 16;

/** Validate a finite number and return it unchanged. */
export function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be a finite number`);
  return value;
}

export function positive(value: number, name: string): number {
  finite(value, name);
  if (value <= 0) throw new RangeError(`${name} must be greater than zero`);
  return value;
}

export function nonNegative(value: number, name: string): number {
  finite(value, name);
  if (value < 0) throw new RangeError(`${name} must not be negative`);
  return value;
}

export function integer(value: number, name: string, min: number, max: number): number {
  finite(value, name);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export function clamp(value: number, min: number, max: number): number {
  finite(value, "value");
  finite(min, "min");
  finite(max, "max");
  if (min > max) throw new RangeError("min must not exceed max");
  return Math.min(max, Math.max(min, value));
}

export function pxToRem(px: number, rootSize = DEFAULT_ROOT_SIZE): number {
  finite(px, "px");
  return px / positive(rootSize, "rootSize");
}

export function remToPx(rem: number, rootSize = DEFAULT_ROOT_SIZE): number {
  finite(rem, "rem");
  return rem * positive(rootSize, "rootSize");
}

/** Decimal CSS notation without trailing zeros, negative zero or exponents. */
export function cssNumber(value: number): string {
  finite(value, "value");
  if (Object.is(value, -0) || value === 0) return "0";
  const text = String(value);
  if (!/[eE]/.test(text)) return text;
  // toFixed supports at most 100 digits; preserve common small decimal values.
  const [mantissa = "", expText = "0"] = text.toLowerCase().split("e");
  const exp = Number(expText);
  const sign = mantissa.startsWith("-") ? "-" : "";
  const unsigned = sign ? mantissa.slice(1) : mantissa;
  const [whole = "", fraction = ""] = unsigned.split(".");
  const digits = whole + fraction;
  const point = whole.length + exp;
  if (point <= 0) return sign + "0." + "0".repeat(-point) + digits;
  if (point >= digits.length) return sign + digits + "0".repeat(point - digits.length);
  return sign + digits.slice(0, point) + "." + digits.slice(point);
}

export function round(value: number, decimals = 4): number {
  finite(value, "value");
  integer(decimals, "decimals", 0, 10);
  const factor = 10 ** decimals;
  const scaled = value * factor;
  if (!Number.isFinite(scaled)) return value;
  const result = Math.sign(value) * Math.round(Math.abs(scaled)) / factor;
  return result === 0 ? 0 : result;
}

export function rem(px: number, rootSize = DEFAULT_ROOT_SIZE): string {
  return `${cssNumber(pxToRem(px, rootSize))}rem`;
}
