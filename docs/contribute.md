# Contribute: add an independently checkable fixture

Run `npm ci`, `npm test`, and `npm run build:playground` from a clean checkout. The package uses TypeScript and the test suite uses Node's built-in test runner. No app framework or runtime dependency is needed.

## Follow one tick

1. `src/model.ts` defines the portable machine and validates name resolution, operand order, and ranges. `src/builder.ts` only emits that same representation.
2. `src/runtime.ts` owns the clock boundary: capture pre-tick sources, evaluate ReLUs, validate all proposed writes and the target conditions, then commit. Trace fields are populated during that evaluation, not by re-evaluating the circuit later.
3. `src/compare.ts` finds the first differing field. `src/inspect.ts` runs a session to its end and derives what a debugger shows: the state after any tick, the first mismatch with a reference, and where a clamped run departs from the original. Nothing in `src` touches the DOM. `examples/inspector-panel.mjs` owns playback and presentation, using only the public API, and `playground/main.mjs` mounts that file.

## Add a case worth keeping

Start by writing ordinary code for a single reference transition. For example, a guarded write could store `from + edge` in `distance[to]` only when it is strictly smaller than the current distance. Declare how large the distance and address can be. Include an improving case with unequal operands, a tie that must not write, and a non-improving case. Assert the written address and value, not just that the machine halted.

Then emit the gate definition, start a `createSession`, and call `compareTick(reference(before), tick)` using a pre-tick snapshot. In the existing relaxation fixture, temporarily change the second write's `value` from `oldPred` to `source`: the intended mismatch assertion in `test/runtime.test.mjs` must fail locally. Revert that temporary mutation before contributing. Add a new playground entry only if it teaches a different debugging question, not just another circuit of the same shape.

Before proposing a change, run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build:playground`. `npm run test:package` installs the tarball into an independent consumer and compiles the Integrate guide's snippets. For browser changes, install the test browsers (`npx playwright install chromium firefox webkit`; on Linux add `--with-deps` if system libraries are missing), then run `npm run test:e2e` (set `PLAYWRIGHT_SITE_PORT` / `PLAYWRIGHT_CONSUMER_PORT` if ports `4173`/`4174` are busy). The suite serves the playground and the packed consumer separately using Python 3 and drives the same controls a user sees. It also compares installed browser and Node traces for all the examples. Keep new assertions on observable transitions rather than on how a tick is implemented.
