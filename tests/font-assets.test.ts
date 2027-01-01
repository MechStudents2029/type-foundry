import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { AXIS_TAGS, VARIABLE_FONTS, type VariableFontId } from "../src/engine";

interface FontAxis {
  min: number;
  default: number;
  max: number;
}

/** Read the fvar table directly from a WOFF2 file. */
function readAxes(path: string): Record<string, FontAxis> {
  const b = readFileSync(path);
  expect(b.toString("ascii", 0, 4)).toBe("wOF2");
  const count = b.readUInt16BE(12);
  let offset = 48;
  const uint128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const c = b[offset++]!;
      value = value * 128 + (c & 127);
      if ((c & 128) === 0) return value;
    }
    throw new Error("Invalid WOFF2 integer");
  };
  const tables: { fvar: boolean; length: number }[] = [];
  for (let i = 0; i < count; i++) {
    const flags = b[offset++]!;
    const index = flags & 63;
    let tag = "";
    if (index === 63) {
      tag = b.toString("ascii", offset, offset + 4);
      offset += 4;
    }
    const original = uint128();
    const version = flags >> 6;
    const outlines = index === 10 || index === 11 || tag === "glyf" || tag === "loca";
    const transformed = outlines ? version === 0 : version !== 0;
    tables.push({ fvar: index === 47 || tag === "fvar", length: transformed ? uint128() : original });
  }
  const compressedLength = b.readUInt32BE(20);
  const data = brotliDecompressSync(b.subarray(offset, offset + compressedLength));
  let position = 0;
  const result: Record<string, FontAxis> = {};
  for (const table of tables) {
    if (table.fvar) {
      const start = data.readUInt16BE(position + 4);
      const axes = data.readUInt16BE(position + 8);
      const size = data.readUInt16BE(position + 10);
      for (let i = 0; i < axes; i++) {
        const a = position + start + i * size;
        result[data.toString("ascii", a, a + 4)] = {
          min: data.readInt32BE(a + 4) / 65536,
          default: data.readInt32BE(a + 8) / 65536,
          max: data.readInt32BE(a + 12) / 65536,
        };
      }
    }
    position += table.length;
  }
  return result;
}

const root = new URL("../", import.meta.url);
const css = readFileSync(new URL("src/styles/fonts.css", root), "utf8");

describe("self-hosted variable font assets", () => {
  const cases: [VariableFontId, string, string][] = [
    ["fraunces", "fraunces", "fraunces-latin-full-normal.woff2"],
    ["roboto-flex", "roboto-flex", "roboto-flex-latin-standard-normal.woff2"],
  ];

  it.each(cases)("matches %s axis metadata to the font loaded by CSS", (id, dir, file) => {
    const asset = `@fontsource-variable/${dir}/files/${file}`;
    expect(css).toContain(asset);
    const actual = readAxes(new URL(`node_modules/${asset}`, root).pathname);
    const expected = VARIABLE_FONTS[id].axes;
    const exposed = Object.fromEntries(
      AXIS_TAGS.filter(tag => actual[tag]).map(tag => [tag, actual[tag]]),
    );
    const declared = Object.fromEntries(
      Object.values(expected).map(a => [a.tag, { min: a.min, default: a.default, max: a.max }]),
    );
    expect(exposed).toEqual(declared);
  });

  it("only references bundled local font packages", () => {
    const sources = [...css.matchAll(/url\("([^"]+)"\)/g)].map(m => m[1]!);
    expect(sources.length).toBe(3);
    for (const source of sources) {
      expect(source).toMatch(/^@fontsource-variable\//);
      expect(readFileSync(new URL(`node_modules/${source}`, root)).length).toBeGreaterThan(0);
    }
  });

  it("keeps Fraunces italic compatible with heading weight and optical size", () => {
    const actual = readAxes(new URL("node_modules/@fontsource-variable/fraunces/files/fraunces-latin-opsz-italic.woff2", root).pathname);
    expect(actual.opsz).toEqual({ min: 9, default: 9, max: 144 });
    expect(actual.wght?.min).toBe(100);
    expect(actual.wght?.max).toBe(900);
  });
});
