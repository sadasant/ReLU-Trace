import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareTick, createSession, defineMachine, greaterThan, parseMachine, relu } from 'relu-trace';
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
