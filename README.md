# type-foundry

[![CI](https://github.com/MechStudents2029/type-foundry/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MechStudents2029/type-foundry/actions/workflows/ci.yml)

Interactive editorial typography and fluid modular scale specimen lab. Choose a scale, preview every step between narrow and wide screens, and copy plain CSS custom properties.

**v0.1.0 · Day 1.** Vite + React + TypeScript (strict) + Vitest. The typography engine is pure, dependency-free TypeScript. Fraunces and Roboto Flex are bundled from Fontsource and served with the app; no API keys or external font requests are needed.

## Architecture

```text
base sizes + ratios ──▶ modular scales at two viewports
                              │
                              ├──▶ fluid clamp() for each font size
                              ├──▶ line heights snapped to a baseline grid
                              └──▶ measure and vertical rhythm
                                         │
                              ┌──────────┴──────────┐
                              ▼                     ▼
                       live React specimen      CSS export
```

Units entering the engine are CSS pixels unless a field explicitly says otherwise. The default root size is 16 px. Invalid values throw errors rather than silently producing invalid CSS.

## Modular scale theory

A modular scale multiplies a base size by the same ratio at every step:

```text
size(n) = base × ratioⁿ
n       = log(size / base) / log(ratio)
```

Step 0 is body text, negative steps are captions and small text, and positive steps are leads, headings and display type. Because the scale is geometric, the *relative* difference between adjacent steps stays constant while the absolute difference grows.

Most named ratios use simple musical intervals: a major third is 5/4 = 1.25, a perfect fourth is 4/3 ≈ 1.333, and a perfect fifth is 3/2. The augmented fourth is √2, and the golden ratio is (1 + √5) / 2 ≈ 1.618. Equal-tempered music uses different, slightly adjusted values; these names follow the simple ratios commonly used in typography. Custom numeric ratios from 1 to 4 are also supported; a ratio of 1 gives every step the same size.

The studio builds two scales. By default, the narrow scale uses a 16 px base and a minor third, and the wide scale uses an 18 px base and a perfect fourth. Each numbered step interpolates between its two sizes. This gives large headings room to grow on wide screens while keeping body text relatively stable. The same idea underlies Utopia's fluid type scales.

| Named ratio | Value |
| --- | --- |
| Minor second | 16/15 ≈ 1.067 |
| Major second | 9/8 = 1.125 |
| Minor third | 6/5 = 1.2 |
| Major third | 5/4 = 1.25 |
| Perfect fourth | 4/3 ≈ 1.333 |
| Augmented fourth | √2 ≈ 1.414 |
| Perfect fifth | 3/2 = 1.5 |
| Minor sixth | 8/5 = 1.6 |
| Golden ratio | (1 + √5)/2 ≈ 1.618 |
| Major sixth | 5/3 ≈ 1.667 |
| Octave | 2 |

## Deriving the fluid clamp()

We want a font size `S1` at viewport width `V1`, and `S2` at `V2`. The line through those two points is:

```text
S`V` = intercept + slope × V
slope     = (S₂ − S₁) / (V₂ − V₁)
intercept = S₁ − slope × V₁
```

Substitute the minimum viewport to verify the first endpoint:

```text
S(V₁) = S₁ − slope × V₁ + slope × V₁ = S₁
S(V₂) = S₁ + slope × (V₂ − V₁)
      = S₁ + (S₂ − S₁) = S₂
```

CSS expresses the intercept in rem and the viewport-dependent term in vw. For a root font size `R`:

```text
1 rem = R px
1 vw  = V / 100 px
```

Therefore the intercept becomes `intercept / R` rem, and the vw coefficient becomes `slope × 100`:

```text
slope × 100 vw = slope × 100 × (V / 100) px = slope × V px
```

For the default body step, sizes are 16 px and 18 px at viewport widths of 320 px and 1440 px, with a 16 px root:

```text
slope     = (18 − 16) / (1440 − 320) = 0.00178571…
intercept = 16 − 0.00178571… × 320   = 15.428571…
slope × 100   ≈ 0.17857
intercept / 16 ≈ 0.96429
```

```css
--type-size-0: clamp(1rem, calc(0.96429rem + 0.17857vw), 1.125rem);
```

`clamp(lower, preferred, upper)` holds the lower size below the first viewport and the upper size above the second. If both endpoint sizes are equal, the engine emits a single rem value.

Negative scale steps can **shrink** as the viewport grows when the wide-screen ratio is steeper than the narrow-screen ratio. For example, the default −2 step shrinks slightly. The engine supports this by setting the CSS lower bound to the smaller of the two sizes and the upper bound to the larger one. The studio warns when this happens.

The engine retains full numeric precision. The studio's export rounds CSS numbers to five decimal places by default, with an option to export full precision. Tests parse the exported CSS and verify both endpoints, including the preferred line before clamping. Full-precision results agree to floating-point tolerance; integer-friendly cases are checked for exact equality.

### Zoom and accessibility

Pure vw typography does not grow when a user increases their default font size. Mixing rem and vw keeps part of the calculation tied to the root size, but a large viewport-dependent component can still limit effective text resizing. The studio flags steps whose largest size exceeds 2.5 times their smallest size. This is a heuristic, not a WCAG conformance test: check zoom and text-resizing behavior for the finished design.

## Line height and vertical rhythm

Leading becomes proportionally tighter as type gets larger. At and below the base size, the suggested leading ratio is 1.5. At four times the base size and above, it is 1.1. Between those points, the ratio interpolates according to the logarithm of the font size:

```text
t       = clamp(log(size / base) / log(4), 0, 1)
leading = 1.5 + (1.1 − 1.5) × t
```

The desired line height is rounded to a multiple of the baseline unit, using nearest, upward or downward rounding. Halfway values round upward. The result is never smaller than the font size: if rounding would go below it, the engine moves up to the next grid line. Small floating-point errors near exact grid multiples are ignored.

`verticalRhythm()` stacks blocks of text. It rounds each block upward to whole grid units and rounds trailing gaps to the nearest unit, so every block boundary remains aligned.

## Measure

Measure is the estimated number of characters on a line:

```text
advance = font size × (average character width + tracking)
CPL     = floor(column width / advance)
width   = CPL × advance
```

Average character width and tracking are expressed in em. The engine defaults to half an em per character. The studio calibrates its reading estimate with a Latin alphabet sample measured on a canvas after the selected font loads. A long-form reading measure of 45–75 characters is labeled comfortable; 66 is the default target.

The exported `--type-measure` token uses the engine's half-em estimate. The CSS `ch` unit is the advance of the "0" glyph, so a width of `66ch` would not generally contain 66 average characters.

## Using the engine

```ts
import {
  buildTypography,
  exportCSS,
  fluidType,
  evaluateFluid,
} from "./src/engine";

const body = fluidType({
  minSize: 16,
  maxSize: 24,
  minViewport: 320,
  maxViewport: 1280,
});
evaluateFluid(body, 800); // 20

const system = buildTypography({
  minBase: 16,
  maxBase: 18,
  minRatio: "minor-third",
  maxRatio: "perfect-fourth",
});

const css = exportCSS(system, {
  prefix: "editorial",
  selector: ".editorial",
  includeUtilities: true,
  precision: 5,
});
```

Negative exported steps are named `--type-size-negative-1`, `--type-size-negative-2`, and so on. Prefixes and selectors are validated to prevent injected CSS.

## Studio and design system

The studio is laid out like a printed type specimen book: a vermilion opening poster, ruled sections, a specimen waterfall ordered from largest to smallest, an inspector with a response chart, an editorial reading passage, and a copyable export.

- **Typography:** Fraunces for editorial display and Roboto Flex for controls and body text. The specimen can switch between three pairings. Both bundled font families include optical-size and weight axes. Only Latin subsets are loaded, including Fraunces italic. Monospace tabular figures identify measurements.
- **Surfaces:** warm paper, pale sheets and dark ink in the light theme; dark neutral green-black surfaces and warm off-white ink in the dark theme. See [src/styles/tokens.css](src/styles/tokens.css). The initial theme follows the operating system, and the toggle remembers the user's choice.
- **Color:** vermilion marks emphasis, selected steps and the active chart. Hairline rules separate specimen rows; stronger rules begin major sections.
- **Layout:** square-edged sheets, a sticky control desk on wide screens, and a single-column layout below 851 px.
- **Preview:** the viewport slider evaluates the same fluid formulas as the exported CSS at a simulated width. Min, Tablet and Max presets jump to common points; Window follows the actual browser viewport.
- **Accessibility:** native labeled controls, visible keyboard focus, a skip link, toggle buttons with `aria-pressed`, polite copy-status messages, and a manual text area if clipboard access fails. Reduced-motion preferences disable smooth scrolling and transitions.
- **Fonts and licenses:** font license files are included in `public/licenses/`.

## Tradeoffs and limitations

- **Continuous versus fully discrete rhythm.** Exported line heights are snapped at the two viewport endpoints and interpolate linearly between them. Intermediate widths can therefore fall off the baseline grid. CSS can round calculated values in modern browsers, but this export uses broadly supported linear `clamp()` expressions. The engine also offers discrete resolution for previews.
- **Two scales versus one.** Different ratios allow expressive desktop headings, but negative steps may shrink. Use the same ratio at both ends or choose a larger narrow-screen ratio to reduce that effect.
- **Rounding CSS.** Compact exports are easier to read and introduce a very small error. Full-precision exports preserve the original calculation.
- **Estimated measure.** Character counts are estimates. Word wrapping, punctuation, language, tracking and font fallback change the actual number of characters on a line.
- **Global viewport units.** Exported type depends on viewport width. A narrow column on a wide screen still receives the wide-screen size. Container queries are not part of Day 1.
- **Root size.** Conversions assume the configured root size. If a reader changes the browser's default font size, the rendered result changes with their rem units.
- **Persistence.** Only the studio theme is saved between reloads. Typography settings reset on reload. The bundled Latin fonts fall back to system fonts for characters outside their subset.
- **Day 1 scope.** Interactive variable-axis controls, layout switching and a baseline-grid overlay are planned for Day 2. The project has not yet been deployed.

## Measured performance

Measured on December 31, 2026 at 10:24 AM ET, running Node 24 on the development machine. These are local micro-benchmarks, not browser rendering measurements; results vary between runs. Full results, including every asset, are in [docs/benchmarks.md](docs/benchmarks.md).

| Operation | Iterations per trial | ops/sec | ns/op |
| --- | ---: | ---: | ---: |
| scaleSize | 500,000 | 20,403,432 | 49.0 |
| modularScale (8 steps) | 100,000 | 2,192,073 | 456.2 |
| fluidType (derive and serialize) | 100,000 | 1,104,133 | 905.7 |
| evaluateFluid (parsed numeric value) | 500,000 | 66,137,820 | 15.1 |
| lineHeight (4 px baseline) | 200,000 | 14,107,317 | 70.9 |
| estimateCPL | 500,000 | 53,395,631 | 18.7 |
| buildTypography (default 8 steps) | 10,000 | 48,822 | 20482.7 |
| exportCSS (prepared system) | 10,000 | 30,870 | 32393.8 |

Across 3,872 endpoint checks covering all 121 combinations of named narrow and wide ratios:

| Export | Maximum absolute endpoint error |
| --- | ---: |
| Full precision | 1.137 × 10⁻¹³ px |
| Rounded to 5 decimal places | 0.000152 px |

| Production output | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| JavaScript | 253,569 | 78,392 |
| CSS | 20,082 | 5,036 |
| Three WOFF2 font files | 243,872 | 243,940 |

Gzip sizes use Node's gzip level 9. WOFF2 is already compressed, so its gzip size can be slightly larger than its original size.

## Quick start

```bash
npm ci
npm run dev
npm run typecheck
npm test
npm run build
npm run bench
npm run bench -- --write   # also save docs/benchmarks.md
```

The test suite currently contains **215 tests**. GitHub Actions runs type checking, tests and the production build on pushes to `main` and on pull requests.

## Project layout

```text
src/engine/units.ts       validation, rem/px conversion and CSS number formatting
src/engine/scale.ts       named ratios, modular scales and inverse lookup
src/engine/fluid.ts       clamp() derivation, evaluation and CSS parsing
src/engine/rhythm.ts      line heights, baseline snapping and vertical stacks
src/engine/measure.ts     characters-per-line estimates and inverse widths
src/engine/system.ts      combined responsive typography system
src/engine/export.ts      CSS custom properties and utilities
src/components/           studio controls and export panel
src/styles/               self-hosted fonts, theme tokens and studio layout
tests/                    Vitest engine tests
docs/benchmarks.md        recorded benchmark and production bundle measurements
scripts/bench.ts          throughput, endpoint-error and bundle measurements
```

## Roadmap

- [x] **Day 1:** typography engine, fluid modular scales, live specimen studio, CSS export, tests and CI.
- [ ] **Day 2:** variable-axis controls for optical size, weight and slant; interactive craft and motion; poster/editorial layout switcher; baseline grid overlay.
- [ ] **Day 3:** expanded CSS export and further studio integration.
- [ ] **Day 4:** final testing, CI and live Vercel demo.

## License

[MIT](LICENSE). Bundled fonts are licensed under the SIL Open Font License 1.1.
