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
  assert.deepEqual(Object.keys(rooms), ['turn', 'pair', 'three']);
  for (const [name, lab] of Object.entries(rooms)) {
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
