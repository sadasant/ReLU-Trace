# Panel: a ready-made inspector to copy

`relu-trace` has no user interface. [`examples/inspector-panel.mjs`](https://github.com/sadasant/ReLU-Trace/blob/main/examples/inspector-panel.mjs) is one that you own: a single JavaScript file that draws a debugger panel with plain DOM inside a Shadow DOM. It imports only `relu-trace`.

## Mount it

Copy the file next to your own module, then:

```js
import { mountInspector } from './inspector-panel.mjs';
import { machine, initial } from './machine.js';

const unmount = mountInspector(document.querySelector('#debugger'), { machine, initial, limit: 4 });
```

The panel steps and runs its own session, lists what each tick read, wrote and changed, breaks a gate down into its weighted inputs, and replays the run with one gate held at zero. Call `unmount()` on route or component cleanup; a running clock also stops when the panel's element leaves the document.

| Option | Meaning |
| --- | --- |
| `machine`, `initial` | The definition and the starting snapshot. Both are copied. |
| `limit` | Ticks the session may run, from 1 to 1000. Defaults to 128. |
| `reference` | `reference(before)` returns the expected transition; the panel shows the first tick that differs. |
| `onTick(trace, snapshot)` | Called after each executed tick. |
| `onStatusChange(status, snapshot)` | Called when the session halts, fails or runs out of ticks. |

It previews the first 16 cells of a RAM bank, with a toggle for the rest. Mount it behind a development route when snapshots contain application data.

## Theme it

Set any of `--relu-bg`, `--relu-surface`, `--relu-panel`, `--relu-ink`, `--relu-muted`, `--relu-accent`, `--relu-rule`, `--relu-mono`, `--relu-font`, `--relu-control-font`, `--relu-heading-font` or `--relu-radius` on the container or any ancestor. Since the file is yours, you can also edit its stylesheet, the `panelCSS` string at the top.

The panel builds its Shadow DOM with `createElement`, never `innerHTML`, and applies styles through `adoptedStyleSheets` with a `<style>` fallback, so it works under Trusted Types and a strict Content Security Policy.

## Change it, or draw your own

Everything the panel shows comes from the package:

- `createSession` steps the machine while the reader presses Step or Run, and each `Trace` it returns carries the inputs, reads, gates, branch and transition of that tick.
- `compareTick` checks a tick against the reference.
- `inspect` with a `clamp` replays the run with one gate held at zero; `firstDifference` is the line the panel prints under "CLAMP".

A view that only moves through a finished run needs `inspect` alone: keep the tick you are looking at in a variable and read `run.ticks[tick - 1]` and `run.stateAfter(tick)`. [Draw your own](draw.md) builds one that way in about 45 lines, with a gate you can hold. [The playground](https://sadasant.github.io/ReLU-Trace/) is drawn this way. Its [`model.mjs`](https://github.com/sadasant/ReLU-Trace/blob/main/playground/model.mjs) calls `inspect` for the tick, gate and clamp being looked at, and its [`circle.mjs`](https://github.com/sadasant/ReLU-Trace/blob/main/playground/circle.mjs) draws the result as SVG: ticks on an outer band, the tick's gates as diamonds on a ring, memory in the middle.

## Coming from 0.1.x

`relu-trace/browser` was removed in 0.2.0. This file is that inspector, with the same `mountInspector(container, options)` call, options, look and theme tokens. Copy it into your project and change the import:

```diff
-import { mountInspector } from 'relu-trace/browser';
+import { mountInspector } from './inspector-panel.mjs';
```

Two things differ: a `limit` outside 1 to 1000 throws a `RangeError` instead of a `ReluTraceError`, and the file is plain JavaScript with JSDoc types instead of a `.d.ts`.
