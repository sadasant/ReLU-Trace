import { compareTick, type Difference } from './compare.js';
import { integer, requireAllowedKeys, requireRecord, requireThat } from './model.js';
import type { Clamp, Machine, Reference, Snapshot, Status, Trace } from './model.js';
import { createSession } from './runtime.js';

export type InspectOptions = { limit: number; reference?: Reference; clamp?: Clamp };

/** A difference and the tick it was found on. */
export type TickDifference = Difference & { tick: number };

/** A finished run as plain data. Which tick is being looked at is the caller's to keep. */
export type Inspection = {
  /** The trace of every tick, in order. */
  ticks: Trace[];
  status: Exclude<Status, 'running'>;
  /** Registers, RAM and next instruction after that many ticks. Tick 0 is the starting snapshot. */
  stateAfter: (tick: number) => Snapshot;
  /** The first tick of this run that differs from `reference`. `expected` is the reference's value. */
  mismatch?: TickDifference;
  /** The same run without the clamp. Present when a clamp was given. */
  original?: Inspection;
  /** The first tick where the clamped run departs from the original. `expected` is the original's value. */
  firstDifference?: TickDifference;
};

const inspectOptionKeys = ['limit', 'reference', 'clamp'] as const;

/** Apply what a tick committed, as the runtime does. An invalid tick commits nothing. */
function commit(state: Snapshot, tick: Trace): void {
  if (tick.outcome !== 'committed') return;
  for (const [name, change] of Object.entries(tick.transition.changes)) state.registers[name] = change.value;
  for (const write of tick.transition.writes) state.ram[write.bank][write.address] = write.value;
  state.instruction = tick.transition.next;
}

function departure(original: Trace[], clamped: Trace[]): TickDifference | undefined {
  for (const expected of original) {
    const actual = clamped[expected.tick - 1];
    // A run only ends earlier after a difference in target or outcome on a previous tick.
    if (!actual) return undefined;
    const diff = expected.outcome === 'committed' ? compareTick(expected.transition, actual)
      : actual.outcome === 'invalid' && actual.error === expected.error ? undefined
      : { field: 'Outcome', expected: expected.error, actual: actual.outcome === 'invalid' ? actual.error : 'Committed' };
    if (diff) return { tick: expected.tick, ...diff };
  }
  return undefined;
}

function finish(machine: Machine, initial: Snapshot, limit: number, reference?: Reference, clamp?: Clamp): Inspection {
  const session = createSession(machine, initial, { limit, clamp });
  const start = session.snapshot();
  const ticks = session.run({ trace: true });
  let mismatch: TickDifference | undefined;
  if (reference) {
    const state = structuredClone(start);
    for (const tick of ticks) {
      // The reference sees a detached copy of the state before the tick, and is not asked again after a mismatch.
      const diff = compareTick(reference(structuredClone(state)), tick);
      if (diff) {
        mismatch = { tick: tick.tick, ...diff };
        break;
      }
      commit(state, tick);
    }
  }
  return {
    ticks,
    status: session.status as Inspection['status'],
    stateAfter(tick) {
      const count = integer(tick, 'Tick', 'VALIDATION_ERROR', 'tick');
      requireThat(count >= 0 && count <= ticks.length, `Tick ${count} is outside [0, ${ticks.length}]`, 'VALIDATION_ERROR', 'tick');
      const state = structuredClone(start);
      for (const record of ticks.slice(0, count)) commit(state, record);
      return state;
    },
    ...(mismatch && { mismatch }),
  };
}

/**
 * Run a separate session to its end and return everything a debugger shows, with no DOM involved.
 * With a clamp, the run without it is included, and where the two first differ.
 * An error thrown by `reference` propagates.
 */
export function inspect(machine: Machine, initial: Snapshot, options: InspectOptions): Inspection {
  requireRecord(options, 'Inspect options');
  requireAllowedKeys(options, inspectOptionKeys, 'Inspect options');
  const { limit, reference, clamp } = options;
  requireThat(reference === undefined || typeof reference === 'function', 'Reference must be a function', 'VALIDATION_ERROR', 'Inspect options.reference');
  const run = finish(machine, initial, limit, reference, clamp);
  if (clamp === undefined) return run;
  const original = finish(machine, initial, limit, reference);
  const firstDifference = departure(original.ticks, run.ticks);
  return { ...run, original, ...(firstDifference && { firstDifference }) };
}
