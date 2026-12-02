# Draw your own: a circle from `inspect`

`relu-trace` draws nothing, so the view is yours. This guide builds the smallest version of [the playground](https://sadasant.github.io/ReLU-Trace/)'s drawing: ticks around the outside, the gates of one tick inside them, the registers in the middle. Press a tick to look at it. Press a gate to hold it at zero and replay the run.

![The circle drawn by this guide for the pointer chase: two ticks around the outside, five named gates inside them with hasNext held, the registers in the middle, and a line saying what the hold changed](../.github/readme/draw.png)

It is two files, about 45 lines of JavaScript and 7 of CSS, with no dependency but the package. Every mark is a `<button>`, so the keyboard and a screen reader work without extra code.

## The code

Save this as `circle.mjs`.

```js
import { inspect } from 'relu-trace';

/** Draw a run as a circle of buttons: ticks around the outside, that tick's gates inside them, registers in the middle. */
export function drawCircle(target, machine, initial, { limit }) {
  let tick = 0;
  let clamp;

  /** A button on a circle: turn to its angle, walk out to the radius, turn back upright. */
  function mark(name, value, text, label, pressed, turn, radius, press) {
    const button = Object.assign(document.createElement('button'), { name, value, textContent: text, onclick: press });
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(pressed));
    button.style.transform = `rotate(${turn}turn) translateY(-${radius}em) rotate(-${turn}turn)`;
    return button;
  }

  function draw() {
    const run = inspect(machine, initial, { limit, clamp });
    const trace = run.ticks[tick - 1];

    const registers = document.createElement('pre');
    registers.textContent = Object.entries(run.stateAfter(tick).registers).map(([name, value]) => `${name} ${value}`).join('\n');

    // A tick keeps its place however long the run is: the circle has room for every tick the limit allows.
    const ticks = Array.from({ length: run.ticks.length + 1 }, (_, n) =>
      mark('tick', n, n, `Tick ${n}`, n === tick, n / (limit + 1), 9.4, () => {
        tick = n;
        draw();
      }),
    );

    const gates = (trace?.gates ?? []).map((gate, n, all) => {
      const held = clamp?.tick === tick && clamp.signal === gate.id;
      return mark('gate', gate.id, gate.output, `${gate.id}, output ${gate.output}`, held, n / all.length, 5.6, () => {
        clamp = held ? undefined : { tick, instruction: trace.instruction, signal: gate.id };
        draw();
      });
    });

    const circle = document.createElement('div');
    circle.className = 'circle';
    circle.append(registers, ...ticks, ...gates);

    // Every press says what it changed.
    const said = document.createElement('p');
    said.setAttribute('role', 'status');
    const change = run.firstDifference;
    said.textContent = !clamp
      ? `Tick ${tick} of ${run.ticks.length}. The run ends in ${run.status}.`
      : change
        ? `${clamp.signal} is held at zero on tick ${clamp.tick}. ${change.field}: ${change.expected} → ${change.actual}.`
        : `${clamp.signal} is held at zero on tick ${clamp.tick}. Nothing changed.`;

    // The buttons are new on every draw, so hand the focus to the one that replaced the one pressed.
    const { name, value } = target.contains(document.activeElement) ? document.activeElement : {};
    target.replaceChildren(circle, said);
    if (name) target.querySelector(`[name="${name}"][value="${value}"]`)?.focus();
  }

  draw();
}
```

Save this as `circle.css`. It uses only the page's own text colour.

```css
.circle { position: relative; width: 22em; height: 22em; border: 1px solid; border-radius: 50%; }
.circle pre { position: absolute; inset: 0; display: grid; place-content: center; margin: 0; font: inherit; text-align: center; }
.circle button { position: absolute; left: 50%; top: 50%; width: 2.4em; height: 2.4em; margin: -1.2em; border: 1px solid; border-radius: 50%; background: none; color: inherit; font: inherit; cursor: pointer; }
.circle button[name="gate"] { border-radius: 0; }
.circle button[name="gate"]::after { content: attr(value); position: absolute; top: 112%; left: 50%; translate: -50%; font-size: .6em; font-weight: 400; white-space: nowrap; }
.circle button[aria-pressed="true"] { box-shadow: inset 0 0 0 2px; font-weight: 700; }
.circle button:focus-visible { outline: 2px dashed; outline-offset: 3px; }
```

Then draw a machine. This uses the counter from the [Integrate guide](integrate.md); any `Machine` and starting `Snapshot` will do.

```js
import { drawCircle } from './circle.mjs';
import { machine, initial } from './machine.js';

drawCircle(document.querySelector('#circle'), machine, initial, { limit: 4 });
```

## Why it is this short

Three decisions carry it, and they are the same three the playground is built on.

- **The run is data, and the tick is yours.** `inspect` returns the whole run at once. Which tick is on screen is the variable `tick`; moving it never runs the machine again. `run.ticks[tick - 1]` is what that tick did, and `run.stateAfter(tick)` is the state it left.
- **Holding a gate is one more call.** A held gate is a `clamp`: `{ tick, instruction, signal }`. `draw` passes it to `inspect` and gets back the run with that gate's output forced to zero on that tick. Nothing is patched in place, so releasing the gate is `clamp = undefined` and another `draw`.
- **Every press says what it changed.** With a clamp, `run.firstDifference` names the first tick and field where the held run departs from the original. The line under the circle prints it, in a `role="status"` element so that a screen reader announces it.

Each gate button shows `gate.output`, what the machine was given. `gate.activation` is what the gate computed. They differ only on a held gate.

## Where to take it

- **Memory.** `run.stateAfter(tick).ram` holds every bank as an array. `trace.reads` are the cells this tick read, and `trace.transition.writes` the cells it wrote, each with `bank`, `address` and `value`.
- **The sum behind a gate.** A gate's `bias` and `terms` are what it added up: each term has the signal it came `from`, its `weight`, the `input` it saw and their `product`. `gate.sum` is the total before the ReLU.
- **The original beside the held run.** `run.original` is the same run without the clamp, with its own `ticks`, `status` and `stateAfter`.
- **A reference.** Pass `reference` to `inspect` and `run.mismatch` is the first tick that differs from it.
- **A drawing.** The playground draws the same data as SVG, with gate names written along the ring: see [`playground/circle.mjs`](https://github.com/sadasant/ReLU-Trace/blob/main/playground/circle.mjs).

## Your turn

Make the line under the circle say how long each run is while a gate is held, for example `The run is now 1 tick; it was 3.`

<details>
<summary>One way to do it</summary>

Both lengths are already in the result of the one `inspect` call: `run.ticks.length` is the held run and `run.original.ticks.length` is the run without the clamp. Add them to the two sentences that start with `clamp.signal`.

</details>
