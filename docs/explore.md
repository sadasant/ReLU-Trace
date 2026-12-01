# Explore: change a branch without changing a write

Open a hosted ReLU Trace playground. If you are starting from the source checkout, use the [local playground instructions](../README.md#start-here).

1. Select **Pointer chase**. RAM holds `1 → 4`, `4 → 2`, and `2 → 0`. A _register_ holds a named number, such as the current position. A _RAM bank_ is a numbered row of cells. A _tick_ executes one named instruction. Before touching the controls, predict where the first tick goes.
2. Press **Step** once. Session state moves from tick 0 to tick 1; **Tick trace** shows `follow → follow`. It reads `pointers[1] = 4` and writes `visits[0]` from `0` to `1`. The trace shows the old `position = 1`; **Session state** shows the new `position = 4`.
3. Look at **Activation**, with `hasNext` selected. A ReLU keeps the positive part of its weighted sum. The two terms here are `4 × 1` and `3 × −1`; with bias zero the result is `1`, a yes signal. The circuit uses two earlier gates to turn any positive pointer into one, not four.
4. Press **Clamp to zero & replay**. It doesn't edit the weights or starting RAM. It forces only this activation at this tick to output zero. The first difference is `follow → Halt`; `visits[0]` is still written with `1`. The intervention changed control flow, not the logging rule.
5. Press **Reset**, then **Run** to completion. The ordinary run halts with the visits `1 · 4 · 2` at the start of its visit bank. Use **History** to inspect tick 1 without modifying the final state.

Try **Shortest-path relaxation** next. The distance improves from 12 to 6, so checking only the distance would pass. The reference shows the second write should set `predecessor[1]` to `2`, but the machine writes `0`. Then run **Pointer cycle** and step **Invalid pointer**: a budget stop still has a next instruction; an invalid tick commits nothing.
