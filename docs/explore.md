# Explore: change a branch without changing a write

Open [the playground](https://sadasant.github.io/ReLU-Trace/). If you are starting from the source checkout, use the [local playground instructions](contribute.md#serve-the-playground).

The playground is a map of six places. Each opens with a tutorial that asks for one press at a time and ends by setting you a task. This guide covers the second place, **Pointer chase**, with the tutorial closed, so that you choose every press yourself.

## Read the drawing

A _register_ holds a named number, such as the current position. A _RAM bank_ is a numbered row of cells. A _tick_ executes one named instruction.

- The **outer band** is time. It holds one numeral per tick, with a window on the tick you are looking at. Past the last tick is how the run ends: a square for a halt, a wall for the tick budget, a cross for a failed tick.
- The **ring inside it** holds the gates that ran on that tick, in order. Each is a diamond showing its output, with its name written along the ring.
- The **middle** is the machine's memory. For the pointer chase it is the pointer bank: beside each cell is the cell it points to, so cell 1 points to 4, 4 to 2, and 2 to 0, the square that means stop. The double ring is the machine.
- The line with the hooked arrow says what your last press changed.

## Change the branch

1. Walk to **a branch** on the map and press **tutorial** at the top of the page to close it. Everything with a dotted ring can now be pressed. Before pressing anything, predict where the first tick goes.
2. Press **step** once. The line reads `Tick 1: position 1 → 4, cursor 0 → 1, visits[0] ← 1.` Beside the drawing, `position` and `cursor` hold their new values, `pointers[1]` has a dashed outline because it was read, and `visits[0]` is filled because it was written.
3. Look at the gate that is already picked, `hasNext`. A ReLU keeps the positive part of its weighted sum: `ReLU(0 + 4 − 3) = 1`, a yes signal. Under the equation each term is named: `+ 4` came from `hasNext_difference` and `− 3` from `hasNext_excess`. Press those gates on the ring to see how they turn any positive pointer into a one, not a four.
4. Press `hasNext` to pick it again, then press it once more to hold it at zero. This doesn't edit the weights or the starting RAM. It forces only this gate, on this tick, to output zero. The line reads `Next instruction: follow → Halt`, the two hops the run lost are dashed, and the two runs are drawn one above the other: three ticks against one. `visits[0]` is still written with `1`: the hold changed control flow, not the logging rule.
5. Press the held gate to release it, then press `3` on the outer band. The original run halts with the visits `1 · 4 · 2` at the start of its bank. Press `1` on the band to look at the first tick again; moving along the band never changes the run.

On a phone the gate and the memory share the space under the drawing. Two tabs, **gate** and **memory**, turn between them.

## The other places on the map

- **one gate** is a single ReLU. Drag its dot across zero to see what a gate stops and what it lets through.
- **a wrong write** is one step of a shortest-path relaxation. The distance improves from 12 to 6, so checking only the distance would pass. With the tutorial closed, the line reports that tick 1 differs from the reference, and the value the reference expected, `2`, is pencilled over `predecessor[1]`, where the machine wrote `0`.
- **a loop** and **a bad read**: a budget stop still has a next instruction, and a failed read commits nothing.
- **your own** takes a machine as JSON, `{ machine, initial, limit }`, in the [machine format](machine-v1.md), and draws it on the same page. Errors name the field they are about.

## The same thing in code

The playground calls one function for everything on the page. To **hold** a gate here is to **clamp** a signal there:

```js
const run = inspect(machine, initial, { limit: 6, clamp: { tick: 1, instruction: 'follow', signal: 'hasNext' } });
```

`run.firstDifference` is the line the playground printed in step 4, and `run.original` is the run it drew above the held one. The [Integrate guide](integrate.md) starts from there, and [Draw your own](draw.md) builds a small circle from the same call.
