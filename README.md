# ReLU Trace

**A browser debugger for hand-built ReLU state machines.**

[![The playground: a pointer chase with the gate hasNext held at zero, the two hops the run lost dashed, and the original run drawn above the held one](.github/readme/held.png)](https://sadasant.github.io/ReLU-Trace/)

A ReLU is the smallest decision a neural network makes: keep a number if it is above zero, otherwise make it zero. Most networks in use today are stacks of [rectified linear units](https://en.wikipedia.org/wiki/Rectifier_(neural_networks)).

A hand-built ReLU state machine is a small program written as weights instead of code. Each tick it reads its memory, runs a handful of ReLUs a person wired, and writes the result back.

When one goes wrong, the cause is one gate, on one tick, letting through a number it should have stopped. This debugger lets you stand on that tick and replay it with the gate held at zero.

**[Open the playground](https://sadasant.github.io/ReLU-Trace/).** It needs no install or sign-in. It starts from a single ReLU and asks for one press at a time:

![Stepping one tick, picking the gate hasNext on the ring, then pressing it again to hold it at zero: the machine halts after one hop instead of three](.github/readme/hold.gif)

## A run as data

```sh
npm install relu-trace
```

The package runs a machine and hands back the whole run. It works in Node 22+ and in the browser, as ES modules with no dependencies, and it draws nothing.

```js
import { defineMachine, greaterThan, inspect, relu } from 'relu-trace';

// Count down to zero. One instruction, run once per tick.
const machine = defineMachine({ count: { min: 0, max: 9 } }, {}, {
  down: {
    inputs: { count: 'count' },
    gates: [relu('less', -1, { count: 1 }), relu('zero', 0, {}), ...greaterThan('more', 'less', 'zero')],
    set: { count: 'less' },
    next: { test: 'more', yes: 'down', no: null },
  },
}, 'down');
const initial = { instruction: 'down', registers: { count: 3 }, ram: {} };

const run = inspect(machine, initial, { limit: 8 });

// 1. Read the old state: how the run ended, and the state after any tick.
console.log(run.status, run.ticks.length, run.stateAfter(1).registers);

// 2. Inspect the activation: the gate that picked the branch on tick 1.
const more = run.ticks[0].gates.find(gate => gate.id === 'more');
console.log(`${more.id} = ReLU(${more.sum}) = ${more.output}`);

// 3. Compare what changed: hold that gate at zero on tick 1 and replay.
const held = inspect(machine, initial, { limit: 8, clamp: { tick: 1, instruction: 'down', signal: 'more' } });
const { tick, field, expected, actual } = held.firstDifference;
console.log(`tick ${tick}, ${field}: ${expected} → ${actual}. ${held.ticks.length} tick, was ${held.original.ticks.length}.`);
```

```text
halt 3 { count: 2 }
more = ReLU(1) = 1
tick 1, Next instruction: down → Halt. 1 tick, was 3.
```

## Three things to look at

The playground's tutorial and the result of `inspect` are organised the same way.

| Look at | In the playground | In code |
| --- | --- | --- |
| **Read the old state** | The middle of the circle, and the numerals on the outer band. | `run.stateAfter(tick)` is the registers, RAM and next instruction after that many ticks; tick 0 is the start. `run.status` is how the run ended: `halt`, `budget` or `invalid`. |
| **Inspect the activation** | A gate on the ring. Press it to see the sum behind it. | `run.ticks[tick - 1].gates`: each gate's `bias`, weighted `terms`, `sum` and `output`. The same trace has the tick's `inputs`, `reads`, `branch` and `transition`. |
| **Compare what changed** | Press the picked gate again to hold it at zero. | Pass `clamp` and read `run.firstDifference` and `run.original`. Pass a `reference` and read `run.mismatch`, the first tick that differs from it. |

The playground and the code use different words for one thing. To **hold** a gate in the playground is to **clamp** a signal in code: `clamp: { tick, instruction, signal }` forces that gate's output to zero on that tick, and nowhere else. A gate's `activation` is what it computed and its `output` is what the machine was given; they differ only on a held gate.

## Guides

- [Explore](docs/explore.md): the pointer chase in the playground with the tutorial closed, one press at a time, then three networks from [Neurons by Hand](https://sadasant.github.io/neurons-by-hand/) and a notebook of Sokoban rooms.
- [Integrate](docs/integrate.md): build a machine or map an existing graph, read a whole run as data, run a Node assertion over the same machine, and check a replay with a gate held against the real function it stands for.
- [Draw your own](docs/draw.md): a circle of ticks and gates from `inspect`, in about 45 lines.
- [Copy the panel](docs/panel.md): a ready-made inspector in one file.
- [Machine format and tick semantics](docs/machine-v1.md): the contract shared by the builder, the runtime and `inspect`.
- [Contribute](docs/contribute.md): follow a tick through the runtime, add a test that would catch a wrong transition, and serve or publish the playground.

## What is in the package

| Export | What it does |
| --- | --- |
| `inspect` | Runs a separate session to its end and returns the run as plain data, as above. |
| `createSession` | The deterministic runtime, one tick at a time: `step()`, `run()`, `snapshot()`, `status`. |
| `defineMachine`, `relu`, `greaterThan` | An optional builder. A machine is a plain JSON-serializable object, so another tool can emit one. |
| `parseMachine` | Validates a definition, for example parsed JSON, and returns a detached copy. |
| `compareTick` | The first field where one tick differs from an expected transition. |
| `ReluTraceError` | Thrown with a `code` and the path of the field that failed. |

Give the runtime a machine definition and a starting snapshot. `inspect` opens its own session and does not attach to a live app. This is for small, designed circuits with bounded integer state, not for training models, importing checkpoints, proving all executions correct, or replacing a tensor runtime.

Two views are built on these exports alone. The playground is one: [`playground/model.mjs`](playground/model.mjs) calls `inspect`, and [`playground/circle.mjs`](playground/circle.mjs) and [`playground/hinge.mjs`](playground/hinge.mjs) draw the result as SVG. [`playground/labs.mjs`](playground/labs.mjs) draws the middle of the circle for the networks in [`examples/by-hand.mjs`](examples/by-hand.mjs): a ball, a map of roads, a room of crates. [`examples/inspector-panel.mjs`](examples/inspector-panel.mjs) is the other: a Trusted-Types-safe, themeable Shadow DOM panel in one file that you copy. Versions before 0.2.0 shipped it as `relu-trace/browser`.

## Supported and checked

CI runs linting, TypeScript checks, `npm audit`, the headless API test suite, and an installation of the packed package on Node 22, 24, and 26. Against that installed package it runs the code in this README and compares what it prints, compiles the Integrate guide's snippets, replays its passage choice against four recorded chooser decisions (and checks that its mistaken replay fails where the guide says), and draws the Draw guide's circle. It exercises the playground (its tutorial and the tasks that end it, the controls in the drawing, custom JSON loading, and that the page fits one screen at every step), the example panel, and the installed package in Chromium, Firefox, and WebKit, including exact trace parity for the examples. WebKit in CI is not a test on an Apple device. Run `npm run test:package` to verify the tarball, or see the [contributor guide](docs/contribute.md) for browser setup.

**Release & license:** MIT licensed ([`LICENSE`](LICENSE)). Tagged `v*.*.*` releases publish to npm with provenance via [`.github/workflows/release.yml`](.github/workflows/release.yml); locally, run `npm pack` to install a tarball directly.
