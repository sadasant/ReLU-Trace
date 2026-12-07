# Contribute: add an independently checkable fixture

Run `npm ci`, `npm test`, and `npm run build:playground` from a clean checkout. The package uses TypeScript and the test suite uses Node's built-in test runner. No app framework or runtime dependency is needed.

## Serve the playground

With Node 22+ and Python 3:

```sh
npm ci
npm run build:playground
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open `http://127.0.0.1:8080/`, and `http://127.0.0.1:8080/sokoban.html` for the Sokoban notebook. The two pages share one notebook: it is written once, in `playground/index.html`, and the build cuts it out for `sokoban.html`, which is why that page only works once built. Each page names its trail of places with `data-trail` on its root element. For static hosting, publish the generated `site/` directory as a unit. No backend, transpiler in the browser, or telemetry is required.

To update the public site, wait for `Check` on `main` to pass, then run **Publish playground** from `main` in **Actions**. The workflow uploads only `site/`. The built browser JavaScript and example data are public; repository access is unchanged.

## Follow one tick

1. `src/model.ts` defines the portable machine and validates name resolution, operand order, and ranges. `src/builder.ts` only emits that same representation.
2. `src/runtime.ts` owns the clock boundary: capture pre-tick sources, evaluate ReLUs, validate all proposed writes and the target conditions, then commit. Trace fields are populated during that evaluation, not by re-evaluating the circuit later.
3. `src/compare.ts` finds the first differing field. `src/inspect.ts` runs a session to its end and derives what a debugger shows: the state after any tick, the first mismatch with a reference, and where a clamped run departs from the original. Nothing in `src` touches the DOM. Two views are built on the public API alone. `examples/inspector-panel.mjs` is a panel that owns its playback and presentation. The playground is the other: `playground/model.mjs` turns a place on the map and a moment (a tick, a picked gate, a held gate) into what to show by calling `inspect`, `playground/circle.mjs` draws that as SVG, with `playground/hinge.mjs` for the ReLU itself and `playground/labs.mjs` for what the networks after Neurons by Hand put in the middle of the circle (a ball, a map of roads, a room of crates), and `playground/main.mjs` holds the page's state. The tutorial is data in `model.mjs`: each sentence names the moment that shows it, the part of the drawing it is about, and the one press that moves on. A drawing is rebuilt on every press, so motion is added after the fact: `playground/motion.mjs` moves a mark from where the last drawing had it to where the new one has it, and the next press cuts that short. Motion only shows an order the trace already has (the gates in the order they ran, then the transition, then the writes), It always plays, also when the browser asks for reduced motion, so the browser tests wait for it. Walking to another place turns the notebook's page: `paperOf` lays an opaque copy of the page over it, cut into upright strips, and `turnPage` places each strip by its own transform so the sheet bends about the holes without nested 3D.

## Add a case worth keeping

Start by writing ordinary code for a single reference transition. For example, a guarded write could store `from + edge` in `distance[to]` only when it is strictly smaller than the current distance. Declare how large the distance and address can be. Include an improving case with unequal operands, a tie that must not write, and a non-improving case. Assert the written address and value, not just that the machine halted.

Then emit the gate definition, start a `createSession`, and call `compareTick(reference(before), tick)` using a pre-tick snapshot. In the existing relaxation fixture, temporarily change the second write's `value` from `oldPred` to `source`: the intended mismatch assertion in `test/runtime.test.mjs` must fail locally. Revert that temporary mutation before contributing. Add a new playground entry only if it teaches a different debugging question, not just another circuit of the same shape. A place is four things: its machine, in `examples/machines.mjs` or, for the networks and the Sokoban rooms, `examples/by-hand.mjs`; its entry in `places` in `playground/model.mjs`, with the tutorial and the task; its key in `order` there, on the trail of the page it belongs to; and its glyph in `playground/map.mjs`. A room of the Sokoban notebook that plays a stored plan is one call of `stored` in `further()`, which plans the room and stores its boards, and it needs no drawing of its own.

Before proposing a change, run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build:playground`. `npm run test:package` installs the tarball into an independent consumer, runs the README's example and compares what it prints with the README, compiles the Integrate guide's snippets, runs its `replay.mjs` and its mistaken replay against the recorded `docs/chooser-decisions.json`, and cuts `circle.mjs` and `circle.css` out of the Draw guide. Change those code blocks in the guides themselves; there is no second copy. For browser changes, install the test browsers (`npx playwright install chromium firefox webkit`; on Linux add `--with-deps` if system libraries are missing), then run `npm run test:e2e` (set `PLAYWRIGHT_SITE_PORT` / `PLAYWRIGHT_CONSUMER_PORT` if ports `4173`/`4174` are busy). The suite serves the playground and the packed consumer separately using Python 3 and drives the same controls a user sees: `e2e/playground.spec.mjs` covers the playground, and `e2e/consumer.spec.mjs` covers the installed package, the example panel and the Draw guide's circle. It also compares installed browser and Node traces for all the examples. Keep new assertions on observable transitions rather than on how a tick is implemented.

## Write a guide the way the playground teaches

The playground was rebuilt around a few rules, and the guides follow them.

- **Show the result first.** A guide opens with what the reader will have at the end: the output, or a picture of it.
- **One step, one press.** Each step asks for one action and says what the reader should then see.
- **Ask before you tell.** Where a result is surprising, ask the reader to predict it and put the answer behind a `<details>`.
- **End on a task.** The last section sets something to do, with a way to check it.
- **Use the same words everywhere.** A tick, a gate, a register, a RAM bank. The playground *holds* a gate; the code *clamps* a signal. Say so once where a reader crosses from one to the other.
- **Run the code in the guide.** `scripts/check-package.mjs` cuts the README's example, the Integrate guide's four files and the Draw guide's two files out of the Markdown and runs them against the installed package, so they cannot drift from it. Add a new file a reader will copy to that script.

The images in the README and the Draw guide live in `.github/readme/`, outside `docs/`, which ships in the npm tarball.
