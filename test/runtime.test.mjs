import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareTick, createSession, defineMachine, greaterThan, inspect, MAX_BANK_SIZE, parseMachine, relu, ReluTraceError } from 'relu-trace';
import { examples } from '../examples/machines.mjs';

test('pointer chase matches a plain reference on each real tick and records pre-tick contributions', () => {
  const { machine, initial, limit, reference } = examples.chase;
  const session = createSession(machine, initial, { limit });
  const visits = [];
  while (session.status === 'running') {
    const before = session.snapshot();
    const tick = session.step();
    assert.equal(compareTick(reference(before), tick), undefined);
    visits.push(tick.transition.writes[0].value);
    if (tick.tick === 1) {
      assert.deepEqual(tick.reads, [{ id: 'nextPointer', bank: 'pointers', address: 1, value: 4 }]);
      assert.deepEqual(tick.gates.find(g => g.id === 'hasNext').terms.map(t => [t.input, t.weight, t.product]), [[4, 1, 4], [3, -1, -3]]);
      assert.deepEqual(tick.branch, { signal: 'hasNext', value: 1 });
    }
  }
  assert.deepEqual(visits, [1, 4, 2]);
  assert.equal(session.status, 'halt');
  assert.equal(session.step(), undefined);
  const untraced = createSession(machine, initial, { limit });
  assert.deepEqual(untraced.run(), []);
  assert.deepEqual(untraced.snapshot(), session.snapshot());
  assert.deepEqual(initial.ram.visits, Array(8).fill(0));
});

test('a single clamp alters the branch without altering the write and can be replayed from the same start', () => {
  const { machine, initial, limit } = examples.chase;
  const baseline = createSession(machine, initial, { limit }).run({ trace: true });
  const replay = createSession(machine, initial, { limit, clamp: { tick: 1, instruction: 'follow', signal: 'hasNext' } });
  const [tick] = replay.run({ trace: true });
  const signal = tick.gates.find(g => g.id === 'hasNext');
  assert.deepEqual([signal.activation, signal.output, replay.status], [1, 0, 'halt']);
  assert.deepEqual(tick.transition.writes, baseline[0].transition.writes);
  assert.deepEqual(compareTick(baseline[0].transition, tick), { field: 'Next instruction', expected: 'follow', actual: 'Halt' });
  assert.deepEqual(createSession(machine, initial, { limit }).run({ trace: true }), baseline);
});

test('a later clamp is scoped by tick; clamping a data gate propagates to downstream gates', () => {
  const { machine, initial, limit } = examples.chase;
  const [first, second, ...rest] = createSession(machine, initial, {
    limit, clamp: { tick: 2, instruction: 'follow', signal: 'hasNext_difference' },
  }).run({ trace: true });
  assert.equal(first.transition.next, 'follow');
  assert.deepEqual([second.gates.find(g => g.id === 'hasNext').output, second.transition.next], [0, null]);
  assert.deepEqual(rest, []);
});

test('the raw definition can get the score right while taking a wrong predecessor', () => {
  const { machine, initial, limit, reference } = examples.relax;
  const session = createSession(JSON.parse(JSON.stringify(machine)), initial, { limit });
  assert.deepEqual(compareTick(reference(initial), session.step()), {
    field: 'RAM write 2', expected: 'predecessor[1] ← 2', actual: 'predecessor[1] ← 0',
  });
  assert.deepEqual(session.snapshot().ram, { distance: [0, 6, 4], predecessor: [0, 0, 0] });
  assert.equal(session.status, 'halt', 'halt wins on the final permitted tick');
  for (const candidate of [12, 19]) {
    const control = { ...initial, registers: { ...initial.registers, candidate } };
    const next = createSession(machine, control, { limit });
    assert.deepEqual(next.step().transition.writes, []);
    assert.deepEqual(next.snapshot().ram, initial.ram);
  }
});

test('budget and invalid are distinct; a failed address leaves the session state untouched', () => {
  const cycle = examples.cycle;
  const loop = createSession(cycle.machine, cycle.initial, { limit: cycle.limit });
  assert.deepEqual(loop.run({ trace: true }).map(t => t.transition.writes[0].value), [1, 4, 2, 1, 4, 2]);
  assert.equal(loop.status, 'budget');
  assert.equal(loop.snapshot().instruction, 'follow');
  const invalid = examples.invalid;
  const session = createSession(invalid.machine, invalid.initial, { limit: invalid.limit });
  const tick = session.step();
  assert.equal(tick.outcome, 'invalid');
  assert.match(tick.error, /address 7 is outside \[0, 4\]/);
  assert.equal(session.status, 'invalid');
  assert.deepEqual(session.snapshot(), invalid.initial);
});

test('late validation failure cannot commit an earlier register update or pending write', () => {
  const { machine, initial, limit } = examples.chase;
  const edited = structuredClone(machine);
  edited.instructions.follow.writes.push({ bank: 'visits', address: 'cursor', value: 'position', when: 'nextPointer' });
  const session = createSession(edited, initial, { limit });
  assert.match(session.step().error, /nextPointer must be 0 or 1 \(got 4\)/);
  assert.deepEqual(session.snapshot(), initial);
  edited.instructions.follow.next.test = 'nextPointer';
  assert.match(createSession(edited, initial, { limit }).step().error, /must be 0 or 1/);
});

test('checked integer operations reject overflow even if later terms would cancel it', () => {
  const { machine, initial, limit } = examples.chase;
  const edited = structuredClone(machine);
  edited.instructions.follow.gates.push(relu('overflow', Number.MAX_SAFE_INTEGER, { nextPointer: 1, position: -4 }));
  assert.match(createSession(edited, initial, { limit }).step().error, /overflow partial sum/);
  const sparse = structuredClone(initial);
  delete sparse.ram.pointers[3];
  assert.throws(() => createSession(machine, sparse, { limit }), /pointers\[3\] must be a safe integer/);
  edited.instructions.follow.gates.unshift(relu('forward', 0, { hasNext: 1 }));
  assert.throws(() => createSession(edited, initial, { limit }), /unknown or forward signal/);
});

test('greaterThan handles both negative inputs and both sides of equality', () => {
  const machine = defineMachine({ left: { min: -9, max: 9 }, right: { min: -9, max: 9 } }, {}, {
    test: { inputs: { left: 'left', right: 'right' }, gates: greaterThan('gt', 'left', 'right'), next: { test: 'gt', yes: 'yes', no: null } },
    yes: { gates: [], next: null },
  }, 'test');
  for (const [left, right, expected] of [[-2, -5, 1], [-5, -2, 0], [-3, -3, 0]]) {
    assert.equal(createSession(machine, { instruction: 'test', registers: { left, right }, ram: {} }, { limit: 2 }).step().branch.value, expected);
  }
});

test('portable JSON rejects malformed fields before execution and names their location', () => {
  const { machine, initial, limit } = examples.chase;
  const raw = JSON.stringify(machine);
  const invalid = JSON.parse(raw);
  invalid.instructions.follow.inputs = null;
  assert.throws(() => parseMachine(invalid), /instructions\.follow\.inputs must be an object/);
  assert.throws(() => createSession(invalid, initial, { limit }), /instructions\.follow\.inputs must be an object/);
  invalid.instructions.follow = null;
  assert.throws(() => parseMachine(invalid), /instructions\.follow must be an object/);
  const numeric = JSON.parse(raw);
  numeric.instructions.follow.gates[1].terms[0].weight = '1';
  assert.throws(() => parseMachine(numeric), /instructions\.follow\.gates\[1\]\.terms\[0\]\.weight must be a safe integer/);
  assert.throws(() => parseMachine({ ...machine, version: 2 }), /definition version 1/);
  assert.throws(() => createSession(machine, { ...initial, ram: [] }, { limit }), /Snapshot RAM must be an object/);

  const fromJSON = parseMachine(JSON.parse(raw));
  assert.equal(createSession(fromJSON, initial, { limit }).step().transition.next, 'follow');
});

test('strict validation rejects unknown keys and normalizes -0 across machine fields', () => {
  const { machine, initial, limit } = examples.chase;
  const withTopExtra = { ...structuredClone(machine), extra: true };
  assert.throws(
    () => parseMachine(withTopExtra),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /unexpected property extra/.test(err.message),
  );

  const withInstructionTypo = structuredClone(machine);
  withInstructionTypo.instructions.follow.write = [];
  assert.throws(
    () => parseMachine(withInstructionTypo),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /instructions\.follow: unexpected property write/.test(err.message),
  );

  const withGateExtra = structuredClone(machine);
  withGateExtra.instructions.follow.gates[0].activation = 'relu';
  assert.throws(
    () => parseMachine(withGateExtra),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /gates\[0\]: unexpected property activation/.test(err.message),
  );

  assert.throws(
    () => createSession(machine, { ...initial, extra: 1 }, { limit }),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /Snapshot: unexpected property extra/.test(err.message),
  );

  const negZero = parseMachine({
    version: 1,
    entry: 'a',
    registers: { r: { min: -0, max: 5 } },
    banks: { b: { min: -0, max: 5, size: 1 } },
    instructions: {
      a: {
        inputs: { x: 'r' },
        gates: [{ id: 'g', bias: -0, terms: [{ from: 'x', weight: -0 }] }],
        next: null,
      },
    },
  });
  assert.equal(Object.is(negZero.registers.r.min, 0), true);
  assert.equal(Object.is(negZero.banks.b.min, 0), true);
  assert.equal(Object.is(negZero.instructions.a.gates[0].bias, 0), true);
  assert.equal(Object.is(negZero.instructions.a.gates[0].terms[0].weight, 0), true);

  const tick = createSession(negZero, { instruction: 'a', registers: { r: -0 }, ram: { b: [-0] } }, { limit: 1 }).step();
  assert.equal(Object.is(tick.gates[0].bias, 0), true);
  assert.equal(Object.is(tick.gates[0].sum, 0), true);
  assert.equal(Object.is(tick.gates[0].activation, 0), true);
});

test('parseMachine and createSession reject non-cloneable, oversized, and malformed options/clamps', () => {
  const { machine, initial } = examples.chase;
  assert.throws(
    () => parseMachine({ ...structuredClone(machine), fn: () => {} }),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR',
  );
  assert.throws(
    () => parseMachine({
      version: 1,
      entry: 'a',
      registers: {},
      banks: { huge: { min: 0, max: 1, size: MAX_BANK_SIZE + 1 } },
      instructions: { a: { gates: [], next: null } },
    }),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /banks\.huge\.size/.test(err.message),
  );
  assert.throws(
    () => createSession(machine, initial, undefined),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /Session options must be an object/.test(err.message),
  );
  assert.throws(
    () => createSession(machine, initial, { limit: 0 }),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /Tick limit must be positive/.test(err.message),
  );
  assert.throws(
    () => createSession(machine, initial, { limit: 4, clamp: { tick: 5, instruction: 'follow', signal: 'hasNext' } }),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /Clamp tick is outside/.test(err.message),
  );
  assert.throws(
    () => createSession(machine, initial, { limit: 4, clamp: { tick: 1, instruction: 'follow', signal: 'position' } }),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /Clamp must name a gate/.test(err.message),
  );
  assert.throws(
    () => createSession(machine, initial, { limit: 4, clamp: { tick: 1, instruction: 'follow', signal: 'hasNext', value: 0 } }),
    err => err instanceof ReluTraceError && err.code === 'VALIDATION_ERROR' && /Clamp: unexpected property value/.test(err.message),
  );
});

test('starting already halted does not execute ticks and reports halt status', () => {
  const { machine, initial, limit } = examples.chase;
  const halted = createSession(machine, { ...initial, instruction: null }, { limit });
  assert.equal(halted.status, 'halt');
  assert.equal(halted.ticks, 0);
  assert.equal(halted.error, undefined);
  assert.equal(halted.errorCode, undefined);
  assert.equal(halted.step(), undefined);
  assert.deepEqual(halted.run({ trace: true }), []);
});

test('multiple writes to the same cell commit in order, record pre-tick before, and preserve unchanged writes', () => {
  const machine = defineMachine(
    { addr: { min: 0, max: 3 }, first: { min: 0, max: 9 }, second: { min: 0, max: 9 } },
    { mem: { min: 0, max: 9, size: 4 } },
    {
      writeTwice: {
        inputs: { addr: 'addr', first: 'first', second: 'second' },
        gates: [],
        writes: [
          { bank: 'mem', address: 'addr', value: 'first' },
          { bank: 'mem', address: 'addr', value: 'second' },
        ],
        next: null,
      },
    },
    'writeTwice',
  );
  const session = createSession(
    machine,
    { instruction: 'writeTwice', registers: { addr: 1, first: 5, second: 7 }, ram: { mem: [0, 5, 0, 0] } },
    { limit: 2 },
  );
  const tick = session.step();
  assert.equal(tick.outcome, 'committed');
  assert.deepEqual(tick.transition.writes, [
    { bank: 'mem', address: 1, before: 5, value: 5 },
    { bank: 'mem', address: 1, before: 5, value: 7 },
  ]);
  assert.deepEqual(session.snapshot().ram.mem, [0, 7, 0, 0]);
});

test('guarded write with when = 0 skips dynamic address and value range checks', () => {
  const machine = defineMachine(
    { badAddr: { min: 0, max: 99 }, badVal: { min: 0, max: 99 }, flag: { min: 0, max: 1 } },
    { mem: { min: 0, max: 5, size: 2 } },
    {
      guarded: {
        inputs: { badAddr: 'badAddr', badVal: 'badVal', flag: 'flag' },
        gates: [],
        writes: [{ bank: 'mem', address: 'badAddr', value: 'badVal', when: 'flag' }],
        next: null,
      },
    },
    'guarded',
  );
  const session = createSession(
    machine,
    { instruction: 'guarded', registers: { badAddr: 50, badVal: 50, flag: 0 }, ram: { mem: [1, 2] } },
    { limit: 2 },
  );
  const tick = session.step();
  assert.equal(tick.outcome, 'committed');
  assert.deepEqual(tick.transition.writes, []);
  assert.equal(session.status, 'halt');
});

test('dynamic runtime errors report distinct errorCode values without mutating state', () => {
  // 1. Register out of range
  const regOverflow = defineMachine({ x: { min: 0, max: 2 } }, {}, {
    inc: { inputs: { x: 'x' }, gates: [relu('y', 1, { x: 1 })], set: { x: 'y' }, next: null },
  }, 'inc');
  const regSession = createSession(regOverflow, { instruction: 'inc', registers: { x: 2 }, ram: {} }, { limit: 2 });
  const regTick = regSession.step();
  assert.equal(regTick.outcome, 'invalid');
  assert.equal(regTick.code, 'OUT_OF_RANGE');
  assert.equal(regSession.errorCode, 'OUT_OF_RANGE');
  assert.equal(regSession.snapshot().registers.x, 2);

  // 2. RAM write value out of range
  const ramValOverflow = defineMachine({ v: { min: 0, max: 10 }, a: { min: 0, max: 1 } }, { m: { min: 0, max: 5, size: 2 } }, {
    w: { inputs: { v: 'v', a: 'a' }, gates: [], writes: [{ bank: 'm', address: 'a', value: 'v' }], next: null },
  }, 'w');
  const ramSession = createSession(ramValOverflow, { instruction: 'w', registers: { v: 8, a: 0 }, ram: { m: [0, 0] } }, { limit: 2 });
  const ramTick = ramSession.step();
  assert.equal(ramTick.outcome, 'invalid');
  assert.equal(ramTick.code, 'OUT_OF_RANGE');

  // 3. Product overflow & negative overflow
  const prodOverflow = defineMachine({ x: { min: -Number.MAX_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER } }, {}, {
    mul: { inputs: { x: 'x' }, gates: [relu('p', 0, { x: 2 })], next: null },
  }, 'mul');
  const posTick = createSession(prodOverflow, { instruction: 'mul', registers: { x: Number.MAX_SAFE_INTEGER }, ram: {} }, { limit: 1 }).step();
  assert.equal(posTick.outcome, 'invalid');
  assert.equal(posTick.code, 'ARITHMETIC_OVERFLOW');
  const negTick = createSession(prodOverflow, { instruction: 'mul', registers: { x: Number.MIN_SAFE_INTEGER }, ram: {} }, { limit: 1 }).step();
  assert.equal(negTick.outcome, 'invalid');
  assert.equal(negTick.code, 'ARITHMETIC_OVERFLOW');

  // 4. Invalid address and invalid condition codes
  const invAddrSession = createSession(examples.invalid.machine, examples.invalid.initial, { limit: 2 });
  const invAddrTick = invAddrSession.step();
  assert.equal(invAddrTick.outcome, 'invalid');
  assert.equal(invAddrTick.code, 'INVALID_ADDRESS');

  const badCond = defineMachine({ c: { min: 0, max: 5 } }, {}, {
    branch: { inputs: { c: 'c' }, gates: [], next: { test: 'c', yes: null, no: null } },
  }, 'branch');
  const badCondTick = createSession(badCond, { instruction: 'branch', registers: { c: 2 }, ram: {} }, { limit: 1 }).step();
  assert.equal(badCondTick.outcome, 'invalid');
  assert.equal(badCondTick.code, 'INVALID_CONDITION');
});

test('greaterThan with identical signal names always yields 0', () => {
  const machine = defineMachine({ x: { min: -9, max: 9 } }, {}, {
    self: { inputs: { x: 'x' }, gates: greaterThan('gt', 'x', 'x'), next: { test: 'gt', yes: 'self', no: null } },
  }, 'self');
  for (const x of [-5, 0, 7]) {
    const tick = createSession(machine, { instruction: 'self', registers: { x }, ram: {} }, { limit: 2 }).step();
    assert.equal(tick.branch.value, 0);
  }
});

test('session detaches from later mutations to definition, initial snapshot, and returned snapshots', () => {
  const machine = structuredClone(examples.chase.machine);
  const initial = structuredClone(examples.chase.initial);
  const session = createSession(machine, initial, { limit: examples.chase.limit });
  machine.instructions.follow.next = null;
  initial.registers.position = 7;
  initial.ram.pointers[1] = 0;
  const snap0 = session.snapshot();
  snap0.registers.position = 0;
  snap0.ram.pointers[1] = 0;

  const tick = session.step();
  assert.equal(tick.outcome, 'committed');
  assert.equal(tick.transition.next, 'follow');
  assert.equal(session.snapshot().registers.position, 4);
});

test('compareTick handles write-count mismatches, register diffs, no-op reference entries, and invalid outcomes', () => {
  const baseTrace = {
    tick: 1,
    instruction: 'step',
    inputs: [],
    reads: [],
    gates: [],
    outcome: 'committed',
    transition: {
      next: 'step',
      changes: { b: { before: 0, value: 2 } },
      writes: [{ bank: 'm', address: 0, before: 0, value: 1 }],
    },
  };

  // Extra expected write
  assert.deepEqual(
    compareTick({ next: 'step', changes: { b: { before: 0, value: 2 } }, writes: [
      { bank: 'm', address: 0, before: 0, value: 1 },
      { bank: 'm', address: 1, before: 0, value: 2 },
    ] }, baseTrace),
    { field: 'RAM write 2', expected: 'm[1] ← 2', actual: 'No write' },
  );

  // Missing expected write
  assert.deepEqual(
    compareTick({ next: 'step', changes: { b: { before: 0, value: 2 } }, writes: [] }, baseTrace),
    { field: 'RAM write 1', expected: 'No write', actual: 'm[0] ← 1' },
  );

  // No-op register change in expected is ignored rather than flagged as a mismatch
  assert.equal(
    compareTick({
      next: 'step',
      changes: { a: { before: 5, value: 5 }, b: { before: 0, value: 2 } },
      writes: [{ bank: 'm', address: 0, before: 0, value: 1 }],
    }, baseTrace),
    undefined,
  );

  // Register diff sorted alphabetically
  assert.deepEqual(
    compareTick({
      next: 'step',
      changes: { z: { before: 0, value: 9 }, a: { before: 0, value: 1 }, b: { before: 0, value: 3 } },
      writes: [{ bank: 'm', address: 0, before: 0, value: 1 }],
    }, baseTrace),
    { field: 'Register a', expected: '1', actual: 'Unchanged' },
  );

  // Invalid outcome
  assert.deepEqual(
    compareTick({ next: null, changes: {}, writes: [] }, {
      tick: 1, instruction: 'step', inputs: [], reads: [], gates: [],
      outcome: 'invalid', error: 'boom', code: 'OUT_OF_RANGE',
    }),
    { field: 'Outcome', expected: 'Committed', actual: 'boom' },
  );
});

test('inspect returns the state after every tick exactly as a stepped session reaches it', () => {
  for (const key of ['chase', 'cycle', 'relax', 'invalid']) {
    const { machine, initial, limit } = examples[key];
    const run = inspect(machine, initial, { limit });
    const session = createSession(machine, initial, { limit });
    assert.deepEqual(run.stateAfter(0), session.snapshot(), key);
    for (let tick = 1; tick <= run.ticks.length; tick++) {
      session.step();
      assert.deepEqual(run.stateAfter(tick), session.snapshot(), `${key} after tick ${tick}`);
    }
    assert.equal(run.status, session.status, key);
    assert.equal(run.ticks.length, session.ticks, key);
    // Looking at the end must not move the start.
    assert.deepEqual(run.stateAfter(0), createSession(machine, initial, { limit }).snapshot(), key);
    assert.equal(run.original, undefined);
    assert.equal(run.firstDifference, undefined);
  }
  assert.deepEqual(['chase', 'cycle', 'relax', 'invalid'].map(key => inspect(examples[key].machine, examples[key].initial, { limit: examples[key].limit }).status),
    ['halt', 'budget', 'halt', 'invalid']);

  const { machine, initial, limit } = examples.chase;
  const run = inspect(machine, initial, { limit });
  run.stateAfter(1).ram.visits[0] = 7;
  assert.equal(run.stateAfter(1).ram.visits[0], 1);
  for (const tick of [-1, 4, 1.5, '1']) {
    assert.throws(() => run.stateAfter(tick), error => error instanceof ReluTraceError && error.code === 'VALIDATION_ERROR' && error.path === 'tick', String(tick));
  }
  assert.throws(() => inspect(machine, initial, { limit, onTick() {} }), /unexpected property onTick/);
  assert.throws(() => inspect(machine, initial, { limit, reference: {} }), /Reference must be a function/);
  assert.throws(() => inspect(machine, initial, {}), /Tick limit must be a safe integer/);
});

test('inspect with a clamp keeps the original run and names the first tick where the two differ', () => {
  const { machine, initial, limit, reference } = examples.chase;
  const held = inspect(machine, initial, { limit, clamp: { tick: 2, instruction: 'follow', signal: 'hasNext' } });
  assert.equal(held.status, 'halt');
  assert.deepEqual([held.ticks.length, held.original.ticks.length], [2, 3]);
  assert.deepEqual(held.firstDifference, { tick: 2, field: 'Next instruction', expected: 'follow', actual: 'Halt' });
  // The clamp changed the branch, not the write: the visit of tick 2 is logged in both runs.
  assert.deepEqual(held.stateAfter(2).ram.visits, held.original.stateAfter(2).ram.visits);
  assert.deepEqual(held.original.stateAfter(3).ram.visits.slice(0, 3), [1, 4, 2]);
  assert.equal(held.original.original, undefined);

  // The gate named zero is already 0, so holding it changes no transition; the original is still reported.
  const idle = inspect(machine, initial, { limit, clamp: { tick: 1, instruction: 'follow', signal: 'zero' } });
  assert.equal(idle.firstDifference, undefined);
  assert.deepEqual(idle.ticks, idle.original.ticks);

  // Each run is compared with the reference by itself: the clamped run stops matching on the clamped tick.
  const judged = inspect(machine, initial, { limit, reference, clamp: { tick: 2, instruction: 'follow', signal: 'hasNext' } });
  assert.deepEqual(judged.mismatch, { tick: 2, field: 'Next instruction', expected: 'follow', actual: 'Halt' });
  assert.equal(judged.original.mismatch, undefined);

  // A held data gate shows up as the register it feeds: the cursor stays where it was.
  const data = inspect(machine, initial, { limit, clamp: { tick: 1, instruction: 'follow', signal: 'increment' } });
  assert.deepEqual(data.firstDifference, { tick: 1, field: 'Register cursor', expected: '1', actual: 'Unchanged' });
});

test('inspect reports the first tick that differs from the reference, from the state before that tick', () => {
  const relax = examples.relax;
  assert.deepEqual(inspect(relax.machine, relax.initial, { limit: relax.limit, reference: relax.reference }).mismatch,
    { tick: 1, field: 'RAM write 2', expected: 'predecessor[1] ← 2', actual: 'predecessor[1] ← 0' });

  // The chase reference follows the pointer stored at the position before the tick, so it only agrees when given that state.
  const { machine, initial, limit, reference } = examples.chase;
  assert.equal(inspect(machine, initial, { limit, reference }).mismatch, undefined);

  // A reference that is wrong from the second tick on is asked twice. What it does to its copy of the state
  // reaches neither the run nor its own next call: with the pointers erased it would expect a halt instead.
  const seen = [];
  const run = inspect(machine, initial, {
    limit,
    reference(before) {
      seen.push(before.registers.cursor);
      const expected = reference(before);
      before.ram.pointers.fill(0);
      return before.registers.cursor === 1 ? { ...expected, writes: [] } : expected;
    },
  });
  assert.deepEqual(seen, [0, 1]);
  assert.deepEqual(run.mismatch, { tick: 2, field: 'RAM write 1', expected: 'No write', actual: 'visits[1] ← 4' });
  assert.deepEqual(run.stateAfter(3).ram.visits.slice(0, 4), [1, 4, 2, 0]);
  assert.throws(() => inspect(machine, initial, { limit, reference() { throw new Error('bad reference'); } }), /bad reference/);
});
