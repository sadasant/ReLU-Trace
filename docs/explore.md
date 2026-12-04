# Explore: change a branch without changing a write

Open [the playground](https://sadasant.github.io/ReLU-Trace/). If you are starting from the source checkout, use the [local playground instructions](contribute.md#serve-the-playground).

The playground is a map: a trail of six places, and three networks set apart from it, which have [a section of their own](#three-networks-from-neurons-by-hand) below. Each opens with a tutorial that asks for one press at a time and ends by setting you a task. This guide covers the second place, **Pointer chase**, with the tutorial closed, so that you choose every press yourself.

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

## Three networks from Neurons by Hand

Set apart from the trail, beside it on a wide screen and under it on a narrower one, are three pages with a folded corner. They are not more lessons about the debugger. They are networks from [Neurons by Hand](https://sadasant.github.io/neurons-by-hand/), rebuilt small as machines in [`examples/by-hand.mjs`](../examples/by-hand.mjs), to use the debugger on. Each has a tutorial and ends with a task.

- **colors** is the color lab's three neurons, with its weights doubled so that every sum is a whole number. A ball goes in as red, green and blue, and the answer is the one largest score. Hold `reddish` on the first ball and no answer is left. On the mix, `190 200 30`, hold `greenish` and the answer changes to red. A lit gate was the whole reason once and not the second time.
- **paths** is the path lab's map of six stops. Each tick offers one stop a shorter way through a neighbour, with the `saved` and `improves` gates of **a wrong write**. Hold `improves` on tick 6 and the offer is thrown away, but the run grows from 38 ticks to 57 and ends with the same distances: the next pass makes the offer again.
- **Sokoban** is one crate. Each square of the room holds its distance to 0, the spot behind the crate. The machine steps to a neighbour that is one closer, asking north, east, south and west in that order, and pushes when none is. Hold `south` on tick 1 and it goes round another way and still brings the crate home.

These are small machines after those labs, not ports of them. The path lab's own round is a circuit of 223 neurons, and the film's Sokoban network stores its plan itself.

## The Sokoban notebook

The Sokoban place leads to [a notebook of its own](https://sadasant.github.io/ReLU-Trace/sokoban.html), with its own map of eight rooms. Each adds one thing: a crate that has to turn, two crates, three, a room where the order matters, a room that makes its own field, eight crates, twice, and last a room with a fault to find.

The plan is not found by gates. It is worked out before play, in ordinary code, and stored as **boards**: one for each push, each with the field of distances to the spot behind that push. The gates only decode it. `walk` is the instruction from the playground. `push` reads its board for which crate and which way, moves the crate, and turns to the next board.

- The room shows the board the machine is on, and says which: `board 2 of 4`.
- `at` is the player's address: a square on one of the boards, so square 24 of board 2 is `42 + 24 = 66`.
- `more` is the bit that says a board is left. Hold it on a push and the run halts there: a stored plan can be cut short, and nothing in the machine can tell.
- The crate in ink is the one this board pushes, and the arrow is its push. Crates in pencil are not this board's: a box waits its turn, and a tick is home. The band is cut where each board ends.

**Order matters** has two crates on a wall, where a crate only slides along the wall. One push puts the upper crate on the near ring, and the plan pushes it on to the corner: left there, it would stand between the lower crate and the corner. No gate chose that order. Hold `more` on tick 6 and the run halts with a crate on a ring and the other stranded.

**The field by gates** is the one room that stores no field. Squares side by side are roads of length 1, and the machine relaxes the distances with the `saved` and `improves` gates of the path network, one road per tick, until a pass improves nothing. Hold `go` at the end of the first pass, tick 17, and it walks on an unfinished field and fails. Hold it at the end of the second, tick 34, and the run is 17 ticks shorter: the third pass was only there to find out that nothing was left to improve.

**Eight crates** and **eight, scattered** add nothing but length: 8 boards and 40 ticks, then 26 boards and 134. With that many crates the room keeps only the player's number and those of the squares closer, which are all a walk can choose from.

**A fault** is the second room again, with a fault built in. Its tutorial shows where the run ends and does not name the gate. The run fails on tick 22, its last push, and a failed tick commits nothing, so a crate stays one square short of its ring. The gates of that tick are still on the ring: `follow` is 274, past the last address, 251; `more` is 1 on the last board; and `remain`, which counts the boards left, is 1 where it should be 0. It was wired for seven boards, and six are stored. Hold `remain` or `more` on tick 22 and both crates come home.

## The same thing in code

The playground calls one function for everything on the page. To **hold** a gate here is to **clamp** a signal there:

```js
const run = inspect(machine, initial, { limit: 6, clamp: { tick: 1, instruction: 'follow', signal: 'hasNext' } });
```

`run.firstDifference` is the line the playground printed in step 4, and `run.original` is the run it drew above the held one. The [Integrate guide](integrate.md) starts from there, and [Draw your own](draw.md) builds a small circle from the same call.
