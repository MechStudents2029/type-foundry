import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cpus } from "node:os";
import { gzipSync } from "node:zlib";
import {
  DEFAULT_CONFIG, RATIO_NAMES, VARIABLE_FONTS, buildTypography, defaultVariableSettings, resolveAxes, estimateCPL, evaluateFluid,
  evaluateFluidCSS, exportCSS, fluidType, lineHeight, modularScale, parseCSSVariables, parseFluidCSS, scaleSize,
} from "../src/engine";

const lines: string[] = [];
const log = (line = "") => lines.push(line);
let sink = 0;

const fluidInputs = Array.from({ length: 64 }, (_, i) => ({
  minSize: 12 + i * 0.37,
  maxSize: 24 + i * 0.91,
  minViewport: 320,
  maxViewport: 1200 + i * 5,
}));
const fluids = fluidInputs.map(fluidType);
const parsed = fluids.map(f => parseFluidCSS(f.css));
const systems = RATIO_NAMES.map(name => buildTypography({ maxRatio: name }));

function measure(name: string, iterations: number, fn: (i: number) => number): void {
  for (let i = 0; i < Math.min(iterations, 2000); i++) sink += fn(i);
  const samples: number[] = [];
  for (let trial = 0; trial < 5; trial++) {
    const start = performance.now();
    for (let i = 0; i < iterations; i++) sink += fn(i);
    samples.push((performance.now() - start) * 1e6 / iterations);
  }
  samples.sort((a, b) => a - b);
  const median = samples[2]!;
  log(`| ${name} | ${iterations.toLocaleString("en-US")} | ${Math.round(1e9 / median).toLocaleString("en-US")} | ${median.toFixed(1)} |`);
}

log("# type-foundry benchmarks");
log();
log(`Measured on ${new Date().toISOString()} with Node ${process.version}, ${cpus()[0]?.model.trim() ?? "unknown CPU"}.`);
log();
log("Each operation runs after a warm-up. Results are the median of five trials; inputs are reused in a cycle. Run with `npm run bench`.");
log();
log("## Engine throughput");
log();
log("| Operation | Iterations per trial | ops/sec | ns/op |");
log("| --- | ---: | ---: | ---: |");

measure("scaleSize", 500_000, i => scaleSize(16, RATIO_NAMES[i % RATIO_NAMES.length]!, (i % 8) - 2));
measure("modularScale (8 steps)", 100_000, i => modularScale({ ratio: RATIO_NAMES[i % RATIO_NAMES.length]! }).length);
measure("fluidType (derive and serialize)", 100_000, i => fluidType(fluidInputs[i % 64]!).slope);
measure("evaluateFluid (parsed numeric value)", 500_000, i => evaluateFluid(parsed[i % 64]!, 320 + (i % 1200)));
measure("lineHeight (4 px baseline)", 200_000, i => lineHeight(10 + (i % 100)).px);
measure("estimateCPL", 500_000, i => estimateCPL(320 + (i % 1200), 16));
measure("buildTypography (default 8 steps)", 10_000, i => buildTypography({ maxRatio: RATIO_NAMES[i % RATIO_NAMES.length]! }).steps.length);
measure("exportCSS (prepared system)", 10_000, i => exportCSS(systems[i % systems.length]!, { precision: 5 }).length);

const variableSettings = defaultVariableSettings().heading;
const variableFonts = [VARIABLE_FONTS.fraunces, VARIABLE_FONTS["roboto-flex"]];
measure("resolveAxes (mapped optical size)", 100_000, i => resolveAxes(variableFonts[i % 2]!, 8 + (i % 180), variableSettings).fontVariationSettings.length);

log();
log("## CSS endpoint round-trip error");
log();

let fullError = 0;
let compactError = 0;
let checks = 0;
for (const minRatio of RATIO_NAMES) {
  for (const maxRatio of RATIO_NAMES) {
    const system = buildTypography({ minRatio, maxRatio });
    const full = parseCSSVariables(exportCSS(system));
    const compact = parseCSSVariables(exportCSS(system, { precision: 5 }));
    for (const step of system.steps) {
      for (const [name, value] of [
        [`--type-size-${step.key}`, step.fontSize],
        [`--type-leading-${step.key}`, step.lineHeight],
      ] as const) {
        for (const [viewport, expected] of [
          [DEFAULT_CONFIG.minViewport, value.start],
          [DEFAULT_CONFIG.maxViewport, value.end],
        ] as const) {
          fullError = Math.max(fullError, Math.abs(evaluateFluidCSS(full[name]!, viewport) - expected));
          compactError = Math.max(compactError, Math.abs(evaluateFluidCSS(compact[name]!, viewport) - expected));
          checks++;
        }
      }
    }
  }
}

log(`Checked ${checks.toLocaleString("en-US")} endpoints across all ${RATIO_NAMES.length ** 2} combinations of named narrow and wide ratios, including font sizes and line heights.`);
log();
log("| Export | Maximum absolute endpoint error (px) |");
log("| --- | ---: |");
log(`| Full precision | ${fullError.toExponential(3)} |`);
log(`| Rounded to 5 decimal places | ${compactError.toExponential(3)} |`);

log();
log("## Production bundle");
log();
execSync("npx vite build", { stdio: "ignore" });
const dir = join("dist", "assets");
log("| File | Raw bytes | Gzip bytes (level 9) |");
log("| --- | ---: | ---: |");
const totals: Record<string, { raw: number; gzip: number }> = {};
for (const file of readdirSync(dir).sort()) {
  const buf = readFileSync(join(dir, file));
  const gzip = gzipSync(buf, { level: 9 }).length;
  log(`| ${file} | ${buf.length} | ${gzip} |`);
  const kind = file.endsWith(".js") ? "JavaScript" : file.endsWith(".css") ? "CSS" : file.endsWith(".woff2") ? "WOFF2 fonts" : "Other";
  totals[kind] ??= { raw: 0, gzip: 0 };
  totals[kind]!.raw += buf.length;
  totals[kind]!.gzip += gzip;
}
log();
for (const [kind, total] of Object.entries(totals)) {
  log(`- ${kind}: ${total.raw.toLocaleString("en-US")} bytes raw; ${total.gzip.toLocaleString("en-US")} bytes gzip.`);
}
log();
log("WOFF2 files are already compressed; their gzip figures are included only for consistency with the other measurements.");

if (!Number.isFinite(sink)) throw new Error("Benchmark produced a non-finite result");
const report = lines.join("\n") + "\n";
if (process.argv.includes("--write")) {
  mkdirSync("docs", { recursive: true });
  writeFileSync(join("docs", "benchmarks.md"), report);
}
console.log(report);
