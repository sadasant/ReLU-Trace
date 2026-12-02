# ReLU Trace

**A browser debugger for hand-built ReLU state machines.** Step the actual circuit, inspect the numbers that drove a branch, and replay from the same state with one activation set to zero.

The circuit's weights specify the rule; the registers and RAM supply the values the rule operates on. On each tick, the host reads the old state, evaluates a named block of sparse affine + ReLU gates, and applies the outputs as register updates, RAM writes, and a next instruction or halt. ReLU Trace shows both the computation and what it changed.

## Start here

- [Open the public playground](https://sadasant.github.io/ReLU-Trace/): no install or GitHub sign-in required. Follow the [Explore guide](docs/explore.md) to change a branch without changing its RAM write.
- [Integrate the package](docs/integrate.md): build a machine or map an existing graph, mount a debugger, and run a Node assertion over the same machine.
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
| `relu-trace` | ESM builder, deterministic runtime, named traces, and a reference comparison helper. Node and browser, no DOM or runtime dependencies. |
| `relu-trace/browser` | An embeddable inspector with step/run/pause/reset, signal breakdowns, reference comparison, and single-activation replay. |

Want just the runtime? Give it a machine definition and a starting snapshot. The builder is optional. The inspector opens a separate session and does not attach to a live app. This is for small, designed circuits with bounded integer state, not for training models, importing checkpoints, proving all executions correct, or replacing a tensor runtime.

## Supported and checked

CI verifies the headless API and an installation of the packed package on Node 22, 24, and 26. It exercises the playground and installed package in Chromium, Firefox, and WebKit, including exact trace parity for the examples. WebKit in CI is not a test on an Apple device. Run `npm run test:package` to verify the tarball, or see the [contributor guide](docs/contribute.md) for browser setup.

**Release status:** not published to npm. Run `npm pack` and install the resulting tarball. No public license or release has been selected.
