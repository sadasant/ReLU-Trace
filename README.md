# ReLU Trace

**A browser debugger for hand-built ReLU state machines.** Step the actual circuit, inspect the numbers that drove a branch, and replay from the same state with one activation set to zero.

The circuit's weights specify the rule; the registers and RAM supply the values the rule operates on. On each tick, the host reads the old state, evaluates a named block of sparse affine + ReLU gates, and applies the outputs as register updates, RAM writes, and a next instruction or halt. ReLU Trace shows both the computation and what it changed.

## Start here

- [Open the public playground](https://sadasant.github.io/ReLU-Trace/): no install or GitHub sign-in required. It starts from a single ReLU and walks through four machines, asking for one press at a time; the [Explore guide](docs/explore.md) covers the same ground with the tutorial closed.
- [Integrate the package](docs/integrate.md): build a machine or map an existing graph, read a whole run as data, and run a Node assertion over the same machine.
- [Copy the panel](docs/panel.md): a ready-made inspector in one file.
- [Contribute a fixture](docs/contribute.md): follow a tick through the runtime and add a test that would catch a wrong transition.
- [Machine format and tick semantics](docs/machine-v1.md): the contract shared by the builder, runtime, and debugger.

To serve the playground locally with Node 22+ and Python 3:

```sh
npm ci
npm test
npm run build:playground
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open `http://127.0.0.1:8080/`. For static hosting, publish the generated `site/` directory as a unit. No backend, transpiler in the browser, or telemetry is required.

To update the public site, wait for `Check` on `main` to pass, then run **Publish playground** from `main` in **Actions**. The workflow uploads only `site/`. The built browser JavaScript and example data are public; repository access is unchanged.

## What you can use

| Import | What it gives you |
| --- | --- |
| `relu-trace` | ESM builder, deterministic runtime (`createSession`, `Session`), named traces, structured `ReluTraceError` codes, a reference comparison helper, and `inspect`, which returns a finished run as plain data: every tick, the state after any tick, the first mismatch with a reference, and what holding one activation at zero changed. Node and browser, no DOM or runtime dependencies. |

The package draws nothing. For a user interface, copy [`examples/inspector-panel.mjs`](examples/inspector-panel.mjs): a Trusted-Types-safe, themeable Shadow DOM panel with step/run/pause/run-to-end/reset, signal breakdowns, reference comparison, and single-activation clamp & clear, built only on the exports above. Versions before 0.2.0 shipped it as `relu-trace/browser`. The playground is a second view on the same exports: [`playground/model.mjs`](playground/model.mjs) calls `inspect`, and [`playground/circle.mjs`](playground/circle.mjs) and [`playground/hinge.mjs`](playground/hinge.mjs) draw the result as SVG.

Give the runtime a machine definition and a starting snapshot. The builder is optional. `inspect` opens a separate session and does not attach to a live app. This is for small, designed circuits with bounded integer state, not for training models, importing checkpoints, proving all executions correct, or replacing a tensor runtime.

## Supported and checked

CI runs linting, TypeScript checks, `npm audit`, the headless API test suite, and an installation of the packed package on Node 22, 24, and 26. It exercises the playground (its tutorial and the tasks that end it, the controls in the drawing, custom JSON loading, and that the page fits one screen at every step), the example panel, and the installed package in Chromium, Firefox, and WebKit, including exact trace parity for the examples. WebKit in CI is not a test on an Apple device. Run `npm run test:package` to verify the tarball, or see the [contributor guide](docs/contribute.md) for browser setup.

**Release & license:** MIT licensed ([`LICENSE`](LICENSE)). Tagged `v*.*.*` releases publish to npm with provenance via [`.github/workflows/release.yml`](.github/workflows/release.yml); locally, run `npm pack` to install a tarball directly.
