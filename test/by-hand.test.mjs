import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspect } from 'relu-trace';
import { further, labs, readout, room, stops } from '../examples/by-hand.mjs';

const end = run => run.stateAfter(run.ticks.length);

test('three colors: the readout is the one largest channel, a tie, or silence, and a hold can remove an answer or change it', () => {
  const { machine, balls } = labs.colors;
  const look = (ball, clamp) => inspect(machine, balls[ball][1], { limit: 1, clamp: clamp && { tick: 1, instruction: 'look', signal: clamp } });
  // 2 × 220 − 80 − 60, and the other two sums are below zero.
  assert.deepEqual(look(0).ticks[0].gates.map(gate => [gate.id, gate.sum, gate.output]), [['reddish', 300, 300], ['greenish', -120, 0], ['bluish', -180, 0]]);
  assert.deepEqual([0, 1, 2, 3].map(ball => readout(end(look(ball)).registers)), ['red', 'green', 'a tie', 'silence']);
  // On the first ball the answer rests on one gate. On the mix, 190 200 30, another gate is lit behind it.
  assert.equal(readout(end(look(0, 'reddish')).registers), 'silence');
  assert.equal(readout(end(look(1, 'greenish')).registers), 'red');
  assert.equal(readout(end(look(1, 'bluish')).registers), 'green');
});

test('the road home: the distances and the way back are those of the path lab, by five roads', () => {
  const { machine, initial, limit, unknown } = labs.roads;
  const run = inspect(machine, initial, { limit });
  assert.equal(run.status, 'halt');
  const { distance, parent } = end(run).ram;
  // Neurons by Hand, lesson 3: Camp → B → A → C → D → Home costs 1 + 2 + 1 + 1 + 3.
  assert.deepEqual(distance, [0, 3, 1, 4, 5, 8]);
  const way = [5];
  while (way[0] !== 0) way.unshift(parent[way[0]]);
  assert.deepEqual(way.map(stop => stops[stop]), ['Camp', 'B', 'A', 'C', 'D', 'Home']);
  // Before the first tick only Camp is known, and a distance is never written larger than it was.
  assert.deepEqual(initial.ram.distance, [0, unknown, unknown, unknown, unknown, unknown]);
  for (const tick of run.ticks) for (const write of tick.transition.writes) if (write.bank === 'distance') assert.ok(write.value < write.before, `tick ${tick.tick}`);

  // An offer that is thrown away is made again on the next pass: the run is longer, and it ends in the same place.
  const held = inspect(machine, initial, { limit, clamp: { tick: 6, instruction: 'relax', signal: 'improves' } });
  assert.equal(held.status, 'halt');
  assert.ok(held.ticks.length > run.ticks.length);
  assert.deepEqual(end(held).ram.distance, distance);
});

const beside = (a, b) => Math.abs((a % room.columns) - (b % room.columns)) + Math.abs(Math.floor(a / room.columns) - Math.floor(b / room.columns)) === 1;
const squares = room.columns * room.rows;

test('one crate: every step is to a square beside the player, and the crate is pushed home from behind', () => {
  const { machine, initial, limit } = labs.crates;
  const run = inspect(machine, initial, { limit });
  assert.equal(run.status, 'halt');
  assert.equal(end(run).registers.crate, room.target);
  for (const tick of run.ticks) {
    const [before, after] = [run.stateAfter(tick.tick - 1).registers, run.stateAfter(tick.tick).registers];
    if (tick.instruction === 'walk') {
      assert.equal(after.crate, before.crate);
      assert.ok(after.player === before.player || beside(after.player, before.player), `tick ${tick.tick}`);
      assert.notEqual(after.player, before.crate);
    } else {
      // The player stood one square south of the crate, and both moved one square north.
      assert.equal(before.player, before.crate + room.columns, `tick ${tick.tick}`);
      assert.deepEqual([after.crate, after.player], [before.crate - room.columns, before.crate]);
    }
  }
});

test('the Sokoban notebook: each stored plan replays as legal moves that bring every crate home', () => {
  const rooms = further();
  assert.deepEqual(Object.keys(rooms), ['turn', 'pair', 'three', 'order', 'field', 'eight', 'scatter', 'wrong']);
  // Every room but the one that makes its own field plays a stored plan. The page and the guides say how long each plan is.
  // The last room is built to go wrong, and has a test of its own.
  const sound = Object.entries(rooms).filter(([name, lab]) => lab.boards && name !== 'wrong');
  const stored = Object.fromEntries(sound.map(([name, lab]) => [name, lab.boards]));
  assert.deepEqual(stored, { turn: 4, pair: 6, three: 7, order: 5, eight: 8, scatter: 26 });
  assert.deepEqual(['eight', 'scatter'].map(name => inspect(rooms[name].machine, rooms[name].initial, { limit: rooms[name].limit }).ticks.length), [40, 134]);
  for (const [name, lab] of sound) {
    const run = inspect(lab.machine, lab.initial, { limit: lab.limit });
    assert.equal(run.status, 'halt', name);
    assert.deepEqual(end(run).ram.crates.toSorted((a, b) => a - b), lab.targets.toSorted((a, b) => a - b), name);
    let pushes = 0;
    for (const tick of run.ticks) {
      const where = `${name}, tick ${tick.tick}`;
      const [before, after] = [run.stateAfter(tick.tick - 1), run.stateAfter(tick.tick)];
      const [from, to] = [before.registers.at % squares, after.registers.at % squares];
      if (tick.instruction === 'walk') {
        assert.deepEqual(after.ram.crates, before.ram.crates, where);
        assert.ok(from === to || beside(from, to), where);
        assert.ok(!before.ram.crates.includes(to), where);
        continue;
      }
      pushes += 1;
      // `shortOfHome` is the room as it stands before the last push.
      if (pushes === lab.boards) assert.deepEqual(lab.shortOfHome, before.ram.crates, where);
      const moved = before.ram.crates.flatMap((crate, which) => (after.ram.crates[which] === crate ? [] : [[crate, after.ram.crates[which]]]));
      assert.equal(moved.length, 1, where);
      const [[old, now]] = moved;
      // One square, in a line with the player behind it, onto a square that was free. The player takes the crate's place.
      assert.ok(now >= 0 && now < squares && beside(old, now), where);
      assert.equal(from, old - (now - old), where);
      assert.ok(beside(from, old), where);
      assert.ok(!before.ram.crates.includes(now), where);
      assert.equal(to, old, where);
    }
    // A board is stored for each push.
    assert.equal(pushes, lab.boards, name);
  }
});

test('a fault: the last push asks for a board that was never stored, and only a hold on that push brings both crates home', () => {
  const { pair, wrong } = further();
  const [good, run] = [pair, wrong].map(lab => inspect(lab.machine, lab.initial, { limit: lab.limit }));
  // The same room and the same six boards. Until the last push, a run of one cannot be told from a run of the other.
  assert.equal(wrong.boards, 6);
  assert.equal(run.ticks.length, 22);
  assert.deepEqual(run.stateAfter(21), good.stateAfter(21));
  const last = run.ticks[21];
  assert.deepEqual([run.status, last.instruction, last.outcome, last.code], ['invalid', 'push', 'invalid', 'OUT_OF_RANGE']);
  // Board 6 of 6 has none after it. `remain` says one is left, so `more` is 1, and `follow` sends the player a board too far:
  // square 22 of a seventh board, 22 + 6 × 42, when the last address is 6 × 42 − 1.
  const outputs = tick => Object.fromEntries(tick.gates.map(gate => [gate.id, gate.output]));
  assert.deepEqual(outputs(good.ticks[21]), { lift: 21, remain: 0, spare: 0, more: 0, turn: 5, follow: 232 });
  assert.deepEqual(outputs(last), { lift: 21, remain: 1, spare: 0, more: 1, turn: 6, follow: 274 });
  // The failed tick wrote nothing: the second crate is one square short of its ring.
  assert.deepEqual(end(run).ram.crates, [3, 22]);
  assert.deepEqual(wrong.targets, [3, 21]);

  // Of every gate on every tick, held alone, two end the run with both crates home: the gate wired wrong and the one it feeds.
  const cures = run.ticks.flatMap(tick =>
    tick.gates.flatMap(gate => {
      const held = inspect(wrong.machine, wrong.initial, { limit: wrong.limit, clamp: { tick: tick.tick, instruction: tick.instruction, signal: gate.id } });
      return held.status === 'halt' && end(held).ram.crates.join() === wrong.targets.join() ? [`${tick.tick} ${gate.id}`] : [];
    }),
  );
  assert.deepEqual(cures, ['22 remain', '22 more']);
});

test('order matters: the upper crate passes the near ring by, so that the lower crate can have it', () => {
  const { order } = further();
  const run = inspect(order.machine, order.initial, { limit: order.limit });
  const [corner, near] = order.targets;
  const pushes = run.ticks.filter(tick => tick.instruction === 'push').map(tick => run.stateAfter(tick.tick).ram.crates);
  // One push puts the upper crate on the near ring, and the next takes it off again, to the corner.
  assert.deepEqual(pushes.slice(0, 2).map(crates => crates[0]), [near, corner]);
  assert.deepEqual(end(run).ram.crates, [corner, near]);
});

test('the field by gates: the machine relaxes the distances a search would find, and walks only once a pass improves nothing', () => {
  const { field } = further();
  const { machine, initial, limit, grid, target } = field;
  const run = inspect(machine, initial, { limit });
  assert.equal(run.status, 'halt');
  assert.equal(end(run).registers.crate, target);
  // Three squares by three, the crate in the middle, and 0 under it: steps round the crate, counted by hand.
  assert.deepEqual(end(run).ram.distance, [3, 4, 3, 2, grid.blocked, 2, 1, 0, 1]);
  const passes = run.ticks.filter(tick => tick.instruction === 'again').map(tick => tick.tick);
  assert.equal(passes.length, 3);
  assert.ok(run.ticks.every(tick => tick.tick <= passes[2] || ['walk', 'push'].includes(tick.instruction)));
  assert.ok(run.ticks.every(tick => tick.tick > passes[2] || ['relax', 'again'].includes(tick.instruction)));

  // Sent to walk after one pass, it stands on a square the field has not reached, and the walk fails where it stands.
  const early = inspect(machine, initial, { limit, clamp: { tick: passes[0], instruction: 'again', signal: 'go' } });
  assert.equal(early.status, 'invalid');
  assert.equal(end(early).ram.distance[initial.registers.player], grid.blocked);
  assert.deepEqual([end(early).registers.player, end(early).registers.crate], [initial.registers.player, initial.registers.crate]);
  // The last pass only finds out that nothing improves. Without it the run is that much shorter and ends the same.
  const sooner = inspect(machine, initial, { limit, clamp: { tick: passes[1], instruction: 'again', signal: 'go' } });
  assert.equal(sooner.status, 'halt');
  assert.equal(end(sooner).registers.crate, target);
  assert.equal(sooner.ticks.length, run.ticks.length - (passes[2] - passes[1]));
});
