# Portable machine definition v1

`Machine` is a plain, JSON-serializable object. Builder and raw definitions meet at this boundary; the runtime does not run functions embedded in a definition. For parsed JSON, call `parseMachine(JSON.parse(text))` to get a detached, typed definition. Unknown properties, invalid shapes, and invalid bindings throw `ReluTraceError` (`code: 'VALIDATION_ERROR'`) naming the field that failed validation; `-0` values are normalized to `0`. RAM bank sizes are bounded by `MAX_BANK_SIZE` (`1,048,576` cells). Definitions and snapshots are trusted local inputs, not a hardened interchange format for untrusted uploads.

```json
{
  "version": 1,
  "entry": "add",
  "registers": { "count": { "min": 0, "max": 8 } },
  "banks": {},
  "instructions": {
    "add": {
      "inputs": { "old": "count" },
      "gates": [{ "id": "incremented", "bias": 1, "terms": [{ "from": "old", "weight": 1 }] }],
      "set": { "count": "incremented" },
      "next": null
    }
  }
}
```

`entry` is the conventional starting instruction. An explicit snapshot has `instruction` (a defined instruction name, or `null` for already halted), `registers` (all declared names with initial values), and `ram` (all declared banks with dense arrays of exactly `size` cells each). Identifiers match `[A-Za-z_][A-Za-z0-9_-]*`. Signal identifiers are unique within their instruction. The stable identity of an activation is `(instruction, signal)`; its occurrence adds the one-based tick number. Definitions and starting state are copied on session creation; `snapshot()` returns a detached copy.

## One tick

1. Resolve `inputs` as **signal name → register name**, using the old state. Evaluate optional `reads` in array order. A read has `{ id, bank, address }`; `address` names a register input or an earlier read signal. All reads see pre-tick RAM. If you need a read address computed by gates, put the address into a register and read on the next instruction.
2. Evaluate `gates` in array order. Each term references an earlier signal (`from`), multiplied by its integer `weight`; terms are added in array order starting with `bias`. The result is `max(0, sum)`. If an intervention matches this tick, instruction, and gate, consumers see zero instead; the trace preserves both computed activation and effective output.
3. Resolve `next`: an instruction name, `null` to halt, or `{ test, yes, no }`. `test` names a bit signal; `yes` is selected for `1`. Resolve optional `set` as **register destination → signal name**. Each optional `writes` entry has `{ bank, address, value, when? }`; `address`, `value`, and `when` are signal names. Omitted `when` enables the write; `0` skips it, including dynamic address/value checks. Conditions are exactly `0` or `1`, never JS truthiness.
4. Validate every proposed update before committing any. Enabled writes commit in array order; if two target the same address, the later one wins. Each traced write's `before` records the pre-tick cell. Enabled writes of an unchanged value are still recorded. `changes` lists only registers whose values changed. Failed ticks leave all state, including the instruction, untouched.

## Numbers, stopping, and evidence

- **Checked integers:** inclusive register and RAM cell bounds; addresses between `0` and `size - 1`. Integers must be exactly representable safe JS integers. Every product and partial sum must also be a safe integer; cancellation after an overflow does not make it valid. There is no rounding/clipping to Float32. Negative gates' pre-activations are allowed; ReLU output is nonnegative. This is dynamic checking of attempted execution, not static proof of all reachable values.
- **Construction vs execution:** an invalid definition, snapshot, limit or clamp option throws `ReluTraceError` (`code: 'VALIDATION_ERROR'`) on creation. A dynamic arithmetic (`ARITHMETIC_OVERFLOW`), bit (`INVALID_CONDITION`), address (`INVALID_ADDRESS`) or bounds (`OUT_OF_RANGE`) failure sets `status = 'invalid'`; `error` and `errorCode` are available even with tracing off, and invalid trace records include `code`. The failed attempt counts as a tick. `halt` means the machine chose `null` (including on its last allowed tick); `budget` means the last permitted tick committed and left a next instruction. After any terminal outcome, `step` does not advance.
- **Tracing:** `step()` returns one trace by default (or `undefined` after a terminal outcome). `step({ trace: false })` executes without collecting explanatory records; `run()` returns an empty history by default. `run({ trace: true })` returns the traces of the remaining attempted ticks. A session never keeps a hidden history. `inspect` returns the whole history of its own separate session, so choose a `limit` whose traces fit in memory; it runs synchronously and is intended for small machines.
- **Comparison:** `compareTick` compares committed next instruction, then ordered writes (bank/address/value), then changed register values, with register names sorted (no-op `{ before, value }` entries where `before === value` in `expected.changes` are treated as unchanged). `inspect` reports the earliest differing tick as `mismatch`. It stops consulting the reference after a difference, because the actual state may now differ from the reference's. A clamp is one counterfactual with the same snapshot, not a proof that a signal is necessary in all contexts.
- **Inspection:** `inspect(machine, initial, { limit, reference?, clamp? })` creates its own session, runs it to a terminal outcome, and returns `ticks`, `status` (never `running`), and `stateAfter(n)` for `0 ≤ n ≤ ticks.length`, rebuilt from the starting snapshot and what each committed tick changed. With `clamp`, `original` is the same inspection without it and `firstDifference` is the first tick where the two differ in outcome or under `compareTick`; it is absent when no transition changed. `mismatch` is judged for each run by itself, so a clamped run usually stops matching the reference on the clamped tick while `original.mismatch` is unaffected. Unknown option keys are rejected, and an error thrown by `reference` propagates.
