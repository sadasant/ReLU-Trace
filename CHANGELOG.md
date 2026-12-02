# Changelog

All notable changes to `relu-trace` are documented in this file.

## [0.1.1] - 2026-12-02

No runtime or API changes from 0.1.0.

### Changed
- Releases publish from GitHub Actions through npm trusted publishing, with provenance and no stored npm token.
- Built with TypeScript 7.0.2; the emitted JavaScript is identical to 0.1.0.
- The Integrate guide installs from npm instead of a locally packed tarball.
- `package.json` spells out the full repository URL.

## [0.1.0] - 2026-12-01

First version published to npm.

- Initial release of `relu-trace` core runtime, builder, reference comparison helper, Shadow DOM browser inspector, static playground, and Node/Playwright test suites.

### Added
- Structured `ReluTraceError` class and `ErrorCode` union (`VALIDATION_ERROR`, `ARITHMETIC_OVERFLOW`, `OUT_OF_RANGE`, `INVALID_CONDITION`, `INVALID_ADDRESS`) on thrown errors, `Session.errorCode`, and invalid `Trace` records.
- Exported `Session` type and `MAX_BANK_SIZE` constant from `relu-trace`.
- Trusted Types and strict-CSP compatibility in `mountInspector` using DOM construction (`createElement`) and `adoptedStyleSheets`.
- Host-overridable CSS custom properties on `:host` (`--relu-*`) in the browser inspector.
- Inspector playback speed selector, `Run to end` control, `Clear clamp` without full reset, expandable RAM bank previews past 16 cells, and optional `onTick` / `onStatusChange` callbacks.
- Custom JSON machine loader with inline validation feedback in the playground.
- MIT `LICENSE`, `SECURITY.md`, Biome linting, JS/TS `typecheck`, Dependabot configuration, and tagged npm release workflow with provenance.

### Fixed
- Strict unknown-key rejection in `parseMachine`, `Snapshot`, `SessionOptions`, and `Clamp` so misspelled fields fail fast instead of being silently ignored.
- Normalized `-0` to `0` across all validated `Machine` integer fields (`min`, `max`, `size`, `bias`, `weight`).
- Fixed false-positive `"RAM writes unchanged at that tick."` message when clamping machines with zero writes.
- Styled `reference()` callback errors with distinct error state in the comparison banner.
- Prevented active `Run` timers from continuing after a detached inspector host is removed from the DOM.
- Treated no-op `{ before: x, value: x }` entries in `compareTick`'s `expected.changes` as unchanged registers.
