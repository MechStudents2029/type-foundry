# Changelog

All notable changes to type-foundry are documented here.

## [0.2.0] - 2027-01-01

### Added

- Variable-font controls for heading and body roles: weight, optical size, Roboto Flex width and slant, and Fraunces softness and wonky forms.
- Pure TypeScript axis clamping, normalization, optical-size mapping and CSS generation, with mapped, browser and fixed optical-sizing modes.
- Editorial article, poster and specimen layouts with shared content and animated transitions that respect reduced-motion preferences.
- Four variable-font presets and an optical study comparing text, current and display cuts at the same size.
- Toggleable baseline grid overlay derived from the Day 1 baseline engine, with optional locked leading and alignment reporting.
- Keyboard shortcuts with a help dialog and an option to disable single-key shortcuts.
- Optional axis settings in the CSS export, plus a separate axis CSS copy control.

### Changed

- Self-hosted normal fonts now use files containing the additional variable axes.
- The test suite now contains 309 tests, including checks against the axes stored in the bundled font files.
- Benchmarks now include variable-axis resolution, and CI uses updated GitHub Actions and cancels superseded pull request runs.

## [0.1.0] - 2026-12-31

### Added

- Pure TypeScript typography engine with eleven named modular ratios, custom ratios and inverse scale lookup.
- Fluid typography using rem and vw inside CSS `clamp()`, with parsing and endpoint round-trip checks.
- Baseline-grid snapping, size-dependent line heights, vertical rhythm and characters-per-line estimates.
- Responsive editorial studio with light and dark themes, self-hosted Fraunces and Roboto Flex variable fonts, editable specimens, simulated and actual viewport previews, and a fluid response chart.
- CSS custom-property export with custom prefixes, scoped selectors, optional utility classes, selectable precision, copy and download.
- GitHub Actions CI for type checking, tests and production builds.
- 215 Vitest tests and recorded engine benchmarks, endpoint errors and production bundle sizes.
