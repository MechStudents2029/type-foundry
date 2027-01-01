# type-foundry benchmarks

Measured on 2027-01-01T15:29:08.895Z with Node v24.24.0, Intel(R) Xeon(R) Processor.

Each operation runs after a warm-up. Results are the median of five trials; inputs are reused in a cycle. Run with `npm run bench`.

## Engine throughput

| Operation | Iterations per trial | ops/sec | ns/op |
| --- | ---: | ---: | ---: |
| scaleSize | 500,000 | 20,694,228 | 48.3 |
| modularScale (8 steps) | 100,000 | 1,987,947 | 503.0 |
| fluidType (derive and serialize) | 100,000 | 1,119,783 | 893.0 |
| evaluateFluid (parsed numeric value) | 500,000 | 65,934,278 | 15.2 |
| lineHeight (4 px baseline) | 200,000 | 14,167,447 | 70.6 |
| estimateCPL | 500,000 | 53,594,629 | 18.7 |
| buildTypography (default 8 steps) | 10,000 | 50,264 | 19895.0 |
| exportCSS (prepared system) | 10,000 | 25,740 | 38849.8 |
| resolveAxes (mapped optical size) | 100,000 | 858,961 | 1164.2 |

## CSS endpoint round-trip error

Checked 3,872 endpoints across all 121 combinations of named narrow and wide ratios, including font sizes and line heights.

| Export | Maximum absolute endpoint error (px) |
| --- | ---: |
| Full precision | 1.137e-13 |
| Rounded to 5 decimal places | 1.520e-4 |

## Production bundle

| File | Raw bytes | Gzip bytes (level 9) |
| --- | ---: | ---: |
| fraunces-latin-full-normal-8Z6T7TWC.woff2 | 125364 | 125422 |
| fraunces-latin-opsz-italic-BXu7SAbc.woff2 | 84292 | 84340 |
| index-DnHADi0T.css | 34588 | 7733 |
| index-vGpltne3.js | 282401 | 87294 |
| roboto-flex-latin-standard-normal-Dc3i5HMH.woff2 | 266208 | 266294 |

- WOFF2 fonts: 475,864 bytes raw; 476,056 bytes gzip.
- CSS: 34,588 bytes raw; 7,733 bytes gzip.
- JavaScript: 282,401 bytes raw; 87,294 bytes gzip.

WOFF2 files are already compressed; their gzip figures are included only for consistency with the other measurements.
