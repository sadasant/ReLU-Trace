# Integrate: use the same machine in Node and the browser

From a source checkout, `npm ci` then `npm pack`. In a separate Node 22+ ESM project, install the tarball with `npm install /path/to/relu-trace-0.1.0.tgz`. The code below uses TypeScript; JavaScript consumers can use the same exports without the type-only import and annotations.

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

Put this in a browser module such as `browser.ts`. Add `<div id="debugger"></div>` to your page and load the module after the element exists. Use your app's bundler to resolve the package imports, or use an import map that serves the installed `dist/index.js` and `dist/browser.js` with their relative dependencies, as [the playground](../playground/index.html) does.

```ts
import { mountInspector } from 'relu-trace/browser';
import { machine, initial } from './machine.js';

const target = document.querySelector<HTMLElement>('#debugger');
if (!target) throw new Error('Missing debugger element');
export const unmount = mountInspector(target, { machine, initial, limit: 4 });
```

The inspector shows `count = 2` before you start and `count = 3` after one step. Call `unmount()` on route or component cleanup (active playback timers also stop automatically if the host element is removed from the DOM). Optional `onTick(trace, snapshot)` and `onStatusChange(status, snapshot)` callbacks let host apps observe execution without touching internal state. For an app that already runs a machine, pass a copy from your session's `snapshot()` at the point you want to investigate; your live app's clocks and memory are not touched. Mount behind a development route when snapshots contain application data. The inspector builds its Shadow DOM without `innerHTML` and applies styles via `adoptedStyleSheets` (with a `<style>` fallback), making it compatible with Trusted Types and strict-CSP hosts. Host pages can theme it by setting `--relu-bg`, `--relu-surface`, `--relu-panel`, `--relu-ink`, `--relu-muted`, `--relu-accent`, `--relu-rule`, `--relu-mono`, or `--relu-font` on the mounted container.

## Bring your own definition

You can replace `defineMachine(...)` above with a plain `Machine` object. Keep registers, RAM, and instruction boundaries explicit: map pre-tick inputs to names, topologically order the weighted ReLUs, then bind outputs to register destinations, condition bits, or write ports. Pass the resulting object to both `createSession` and `mountInspector`. See the [v1 contract](machine-v1.md) and [raw relaxation definition](../examples/machines.mjs) for a guarded-write example. Do not round floating-point weights or silently translate unsupported ops.

An optional `reference(before)` callback returns the expected next instruction, changed registers, and ordered RAM writes. It runs over a detached pre-tick snapshot and never affects execution. For headless tests, compare the output of the same callback with `compareTick(expected, actual)`. Stop at the first difference; a later comparison on an already-diverged state does not measure the original failure.
