# type-foundry benchmarks

Measured on 2026-12-31T15:24:50.440Z with Node v24.24.0, Intel(R) Xeon(R) Processor.

Each operation runs after a warm-up. Results are the median of five trials; inputs are reused in a cycle. Run with `npm run bench`.

## Engine throughput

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

## CSS endpoint round-trip error

Checked 3,872 endpoints across all 121 combinations of named narrow and wide ratios, including font sizes and line heights.

| Export | Maximum absolute endpoint error (px) |
| --- | ---: |
| Full precision | 1.137e-13 |
| Rounded to 5 decimal places | 1.520e-4 |

## Production bundle

| File | Raw bytes | Gzip bytes (level 9) |
| --- | ---: | ---: |
| fraunces-latin-opsz-italic-BXu7SAbc.woff2 | 84292 | 84340 |
| fraunces-latin-opsz-normal-DMRe0_ac.woff2 | 69412 | 69455 |
| index-CEoilV90.js | 253569 | 78392 |
| index-hwPRxLbA.css | 20082 | 5036 |
| roboto-flex-latin-opsz-normal-CP1pSugM.woff2 | 90168 | 90145 |

- WOFF2 fonts: 243,872 bytes raw; 243,940 bytes gzip.
- JavaScript: 253,569 bytes raw; 78,392 bytes gzip.
- CSS: 20,082 bytes raw; 5,036 bytes gzip.

WOFF2 files are already compressed; their gzip figures are included only for consistency with the other measurements.
