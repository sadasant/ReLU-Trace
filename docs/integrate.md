# Integrate: use the same machine in Node and the browser

In a Node 22+ ESM project, run `npm install relu-trace`. The code below uses TypeScript; JavaScript consumers can use the same exports without the type-only import and annotations.

Save the shared definition as `machine.ts`. The first ReLU increments a counter; the host commits that value and halts because `next` is `null`.

```ts
import { defineMachine, relu, type Snapshot } from 'relu-trace';

export const machine = defineMachine({ count: { min: 0, max: 8 } }, {}, {
  add: {
    inputs: { old: 'count' },
    gates: [relu('incremented', 1, { old: 1 })],
    set: { count: 'incremented' },
    next: null,
  },
}, 'add');

export const initial: Snapshot = { instruction: machine.entry, registers: { count: 2 }, ram: {} };
```

Put this in `check.ts`. Compile both files with your TypeScript setup (for example `tsc --strict --target es2022 --module nodenext machine.ts check.ts`) and run `node --test check.js`.

```ts
import { createSession } from 'relu-trace';
import { machine, initial } from './machine.js';

const session = createSession(machine, initial, { limit: 4 });
const tick = session.step();
if (tick?.outcome !== 'committed' || tick.transition.changes.count?.value !== 3 || session.status !== 'halt') {
  throw new Error('Expected one committed increment followed by halt');
}
```

`inspect` runs a separate session to its end and returns the whole run as plain data: every tick's trace, how the run ended, and the state after any tick. It touches no DOM, so the same call works in a Node test and in a page. Put this in a browser module such as `browser.ts`. Add `<div id="debugger"></div>` to your page and load the module after the element exists. Use your app's bundler to resolve the package import, or use an import map that serves the installed `dist/index.js` with its relative dependencies, as [the playground](../playground/index.html) does.

```ts
import { inspect } from 'relu-trace';
import { machine, initial } from './machine.js';

const target = document.querySelector<HTMLElement>('#debugger');
if (!target) throw new Error('Missing debugger element');

const run = inspect(machine, initial, { limit: 4 });
let tick = 0;
const next = document.createElement('button');
const state = document.createElement('pre');
function draw() {
  next.textContent = tick < run.ticks.length ? 'Next tick' : `Ended: ${run.status}`;
  next.disabled = tick === run.ticks.length;
  state.textContent = `After tick ${tick}: ${JSON.stringify(run.stateAfter(tick).registers)}`;
}
next.onclick = () => {
  tick += 1;
  draw();
};
target.append(next, state);
draw();
```

The page shows `{"count":2}` before the first tick and `{"count":3}` after it. Which tick is on screen is a variable in your own code; the run does not change when you move through it. `run.ticks[tick - 1]` is the trace of the tick you are looking at: its inputs, RAM reads, each gate's weighted terms and output, the branch, and what it committed.

To ask what one activation was responsible for, pass `clamp: { tick, instruction, signal }`. The result is the run with that gate's output held at zero on that tick, `run.original` is the run without it, and `run.firstDifference` names the first tick and field where the two differ. For an app that already runs a machine, pass a copy from your session's `snapshot()` at the point you want to investigate; your live app's clocks and memory are not touched.

The package draws nothing. [Draw your own](draw.md) builds a circle of ticks and gates from `inspect` in about 45 lines, and [the panel guide](panel.md) covers a ready-made inspector you can copy into your project, in one file with no dependencies.

## Bring your own definition

You can replace `defineMachine(...)` above with a plain `Machine` object. Keep registers, RAM, and instruction boundaries explicit: map pre-tick inputs to names, topologically order the weighted ReLUs, then bind outputs to register destinations, condition bits, or write ports. Pass the resulting object to `createSession` or `inspect`. See the [v1 contract](machine-v1.md) and [raw relaxation definition](../examples/machines.mjs) for a guarded-write example. Do not round floating-point weights or silently translate unsupported ops.

An optional `reference(before)` callback returns the expected next instruction, changed registers, and ordered RAM writes. It runs over a detached pre-tick snapshot and never affects execution. Pass it to `inspect` as `reference` and read `run.mismatch`, the first tick that differs from it; or compare one tick yourself with `compareTick(expected, actual)`. Stop at the first difference; a later comparison on an already-diverged state does not measure the original failure.

## Your turn

The counter has one gate and runs for one tick. Before you run this, predict what it prints.

```js
const held = inspect(machine, initial, { limit: 4, clamp: { tick: 1, instruction: 'add', signal: 'incremented' } });
console.log(held.firstDifference, held.status);
```

<details>
<summary>What it prints</summary>

`{ tick: 1, field: 'Register count', expected: '3', actual: '0' }` and `halt`.

The gate computed 3 and the machine was given 0: `held.ticks[0].gates[0]` has `activation: 3` and `output: 0`. The tick still committed and the machine still halted, because `next` is `null` whatever the gate lets through. A clamp changes one gate's output on one tick. What the instruction does with that output is unchanged.

</details>

## Check a passage choice against the function that made it

The [Librarian](https://sadas.at/) picked passage 31 for two questions containing `WSP`: one about a parcel label, the other about an essay. Without `WSP`, the label went to passage 108 and the essay to passage 30. Passage 31 lost 8,300 points **in both questions**. Discounting those letters would lose the defining passage even for the reader who wanted it.

Only passage 31 has a weight for `wsp`, so removing it cannot change which rival is strongest. Keep those two passages. For each, sum the weights from the chooser's word table for the other counted stems: `someone, wrote, return, label, mean` for the label; `initial, stand, passage, chang, activ` for the essay. Each row below is `[passage number, points from other words, points from wsp]`, earlier passage first (it wins ties).

The replay doesn't stem the question, search all 144 passages, decide whether to open the archive, or generate a reply. Nor does it have the chooser's fallback: when no passage reaches 5,000 points, `choose` answers with a home passage instead. Holding `wsp` drops passage 31 to 4,931, so the replay only stands for these questions because the rivals keep 7,082 and 9,308. The reference is the JavaScript chooser's **passage number**, not a score computed by the replay, so if a rival had fallen under 5,000 too, the check below would fail rather than agree by accident.

Save this as `replay.mjs` next to your installation of `relu-trace`:

```js
// replay.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareTick, defineMachine, greaterThan, inspect, relu } from 'relu-trace';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
let passageFor;
if (process.argv[2]) {
  const recorded = read(process.argv[2]); // Real chooser returns, keyed by its exact input.
  passageFor = message => recorded[message];
} else {
  const { choose } = await import('./chooser.mjs');
  const table = read(new URL('./chooser.json', import.meta.url));
  passageFor = message => choose(table, message).passage;
}

const cases = [
  ['Someone wrote WSP on a return label. What does it mean there?', [[31, 4931, 8300], [108, 7082, 0]]],
  ['What do the initials WSP stand for in the passage about changing activations?', [[30, 9308, 0], [31, 5599, 8300]]],
];
for (const [message, finalists] of cases) {
  const [early, late] = finalists.map(([id]) => id);
  const machine = defineMachine({ passage: { min: -1, max: 143 } }, {}, {
    score: {
      gates: [
        relu('wsp', 1, {}),
        ...finalists.map(([id, rest, wsp]) => relu(`p${id}`, rest, { wsp })),
        ...greaterThan('laterWins', `p${late}`, `p${early}`),
        relu('winner', early, { laterWins: late - early }),
      ],
      set: { passage: 'winner' }, next: null,
    },
  }, 'score');
  const initial = { instruction: 'score', registers: { passage: -1 }, ram: {} };
  const held = inspect(machine, initial, { limit: 1, clamp: { tick: 1, instruction: 'score', signal: 'wsp' } });

  for (const [run, text] of [[held.original, message], [held, message.replace('WSP', '')]]) {
    const value = passageFor(text);
    assert.ok(Number.isInteger(value), `No chooser passage for: ${text}`);
    const tick = run.ticks[0];
    const diff = compareTick({ next: null, writes: [], changes: { passage: { before: -1, value } } }, tick);
    if (diff) throw new Error(`${text}\ntick ${tick.tick}, ${diff.field}: expected ${diff.expected}, got ${diff.actual}`);
    assert.equal(run.status, 'halt');
    const score = tick.gates.find(gate => gate.id === 'p31').output;
    console.log(`passage ${run.stateAfter(1).registers.passage}; passage 31 scored ${score}`);
  }
}
```

Run it with the two files the website serves. A `reference` given to `inspect` with a clamp is used for both runs. Here we need two answers: `compareTick` checks `held.original` against `choose` for the original question, and `held` against `choose` for the question **without** `WSP`. `held.firstDifference` tells you what the clamp changed, not whether either answer was right.

```sh
curl -fsSL https://sadas.at/chat/chooser.js -o chooser.mjs
curl -fsSL https://sadas.at/chat/model/chooser.json -o chooser.json
node replay.mjs
```

To repeat the recorded experiment offline, run `node replay.mjs node_modules/relu-trace/docs/chooser-decisions.json`. The package ships [the four chooser returns](chooser-decisions.json), recorded from `docs/chat/chooser.js` and `docs/chat/model/chooser.json` at `sadasant/website` revision `8ea868f49024e73c2f6ed1ea7131a8f9de2d2337`; the live site can change. In order, you should see:

```text
passage 31; passage 31 scored 13231
passage 108; passage 31 scored 4931
passage 31; passage 31 scored 13899
passage 30; passage 31 scored 5599
```

**Try a mistaken replay.** Change ``relu(`p${id}`, rest, { wsp })`` to ``relu(`p${id}`, rest + wsp, {})``: the word's weight is now always on, so holding `wsp` changes nothing. Before you run it, predict which of the four checks fails first.

<details>
<summary>What it prints</summary>

The ordinary label still agrees, so `passage 31; passage 31 scored 13231` is printed. Then the script exits with the label without `WSP` and its first disagreement: `tick 1, Register passage: expected 108, got 31`. Checked only against the original question, this replay would have passed.

</details>
