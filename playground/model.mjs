// The places on the map, their tutorials, and what the table shows for one moment of a run.
import { defineMachine, inspect, relu } from 'relu-trace';
import { examples } from './examples/machines.mjs';

export const order = ['one', 'chase', 'relax', 'cycle', 'invalid', 'custom'];

// The tutorial's chapters are the three things to look at, in the order a tick happens.
export const chapters = { read: 'Read the old state', inspect: 'Inspect the activation', compare: 'Compare what changed' };

// One gate on its own: it adds −3 to x and keeps what is above zero.
const oneGate = defineMachine(
  { x: { min: 0, max: 8 }, y: { min: 0, max: 8 } },
  {},
  { pass: { inputs: { x: 'x' }, gates: [relu('out', -3, { x: 1 })], set: { y: 'out' }, next: null } },
  'pass',
);

const sumOf = view => view.gate?.sum;

// A tutorial frame says one thing and names the moment that shows it.
//   tick, gate, hold    the tick looked at, the gate picked, and a gate held at zero on that tick
//   focus               the parts of the drawing the sentence is about: 'middle', 'ring', 'band'. The rest goes faint.
//   show                what stands beside the drawing: 'gate', 'memory' or 'runs'
//   banks, registers    which banks and registers the memory shows; `both` adds the original run above the held one
//   compare             whether the reference has been brought in yet
//   ask                 what the reader presses to move on: the marks it enables, the prompt, and for a guess
//                       the right answer and what to say to a wrong one. `until` keeps asking until it holds.
//   play                ticks to walk through, one beat each, on the way to `tick`
export const places = {
  one: {
    kind: 'gate',
    name: 'One ReLU',
    short: 'One ReLU',
    lesson: 'one gate',
    machine: oneGate,
    initial: { instruction: 'pass', registers: { x: 5, y: 0 }, ram: {} },
    limit: 1,
    description: 'One gate. It adds −3 to x and keeps what is above zero. Drag the dot, or use the arrow keys.',
    frames: [
      {
        say: 'A ReLU is a gate with a bend in it. This one adds −3 to x and looks at the sum.',
        input: 5,
        ask: { enable: ['dial'], prompt: 'drag the dot', until: view => view.selected.inputs[0].value !== 5 },
      },
      {
        say: 'The sum runs along the bottom. What the gate lets through goes up.',
        ask: { enable: ['dial'], prompt: 'go below zero', until: view => sumOf(view) < 0 },
      },
      {
        say: 'Below zero, nothing comes out. The output is 0, however far below.',
        input: x => (x < 3 ? x : 1),
        ask: { enable: ['dial'], prompt: 'back above zero', until: view => sumOf(view) > 0 },
      },
      { say: 'Above zero, the sum passes through unchanged. That is the whole gate: max(0, sum).', input: x => (x > 3 ? x : 5) },
      { say: 'A machine here is a handful of these, wired by hand, run once per tick.' },
    ],
  },
  chase: {
    ...examples.chase,
    kind: 'pointer',
    short: 'Pointer chase',
    lesson: 'a branch',
    frames: [
      { say: 'The middle is the machine’s memory: five cells in a ring.', tick: 0, focus: ['middle'], chapter: 'read' },
      {
        say: 'Each cell holds the number of the cell to visit next. Cell 1 holds a 4.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
      },
      {
        say: 'The double ring is the machine. It stands on cell 1. Where does it hop?',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: {
          enable: ['cell'],
          prompt: 'press that cell',
          answer: 4,
          wrong: cell => `Not cell ${cell}. The machine is on cell 1, and cell 1 holds a 4.`,
        },
      },
      { say: 'One tick. It read cell 1, found a 4, and hopped to cell 4.', tick: 1, focus: ['middle'], chapter: 'read' },
      { say: 'The outer band is time. Its window moved from 0 to 1: one tick has run.', tick: 1, focus: ['band'], chapter: 'read' },
      {
        say: 'The ring between holds the gates that ran on this tick: five ReLUs, each showing what it let through.',
        tick: 1,
        focus: ['ring'],
        chapter: 'inspect',
        ask: { enable: ['gate-hasNext'], prompt: 'press hasNext' },
      },
      {
        say: 'hasNext came out as 1: there is a next cell. That 1 is why the machine kept going.',
        tick: 1,
        gate: 'hasNext',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
      },
      {
        say: 'This is one gate, on one tick. Hold it at 0 and the tick is replayed.',
        tick: 1,
        gate: 'hasNext',
        focus: ['ring'],
        show: 'gate',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it again' },
      },
      {
        say: 'The machine halts after one hop. The two hops it lost are dashed.',
        tick: 1,
        gate: 'hasNext',
        hold: 'hasNext',
        focus: ['middle', 'band'],
        show: 'runs',
        chapter: 'compare',
      },
      {
        say: 'The visit to cell 1 was still written. The hold changed the branch, not the write.',
        tick: 1,
        gate: 'hasNext',
        hold: 'hasNext',
        show: 'memory',
        banks: ['visits'],
        registers: [],
        both: true,
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it to release' },
      },
      { say: 'Released, it hops 1 → 4 → 2, finds a 0, and halts on the square.', tick: 3, play: [1, 2, 3], chapter: 'compare' },
    ],
    goal: {
      say: 'Your turn. Make it halt after two hops.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && view.ticks.length === 2,
      done: 'Two hops, then a halt. You held hasNext on tick 2.',
    },
  },
  relax: {
    ...examples.relax,
    kind: 'relax',
    short: 'Relaxation',
    lesson: 'a wrong write',
    frames: [
      {
        say: 'Node 1 is 12 steps away. A path through node 2 offers 6.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      {
        say: 'One tick. 6 is less than 12, so the distance is rewritten.',
        tick: 1,
        focus: ['middle', 'ring'],
        chapter: 'read',
        ask: { enable: ['gate-saved'], prompt: 'press saved' },
      },
      {
        say: 'saved is 12 − 6 = 6. Above zero, so the write goes ahead.',
        tick: 1,
        gate: 'saved',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
      },
      {
        say: 'It looks right. Now bring in the reference: a second, plain description of what this tick should do.',
        tick: 1,
        show: 'memory',
        banks: ['distance', 'predecessor'],
        registers: [],
        chapter: 'compare',
      },
      {
        say: 'The predecessor should say 2. The machine wrote 0. The distance is right and the path is wrong.',
        tick: 1,
        show: 'memory',
        banks: ['predecessor'],
        registers: [],
        compare: true,
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. Stop both writes with one hold.',
      met: view => Boolean(view.clamp) && view.ticks[0]?.outcome === 'committed' && view.ticks[0].transition.writes.length === 0,
      done: 'Nothing was written. Both writes wait on the same gates.',
    },
  },
  cycle: {
    ...examples.cycle,
    kind: 'pointer',
    short: 'Pointer cycle',
    lesson: 'a loop',
    // What the pointer bank held in the pointer chase, so the change can be drawn.
    was: { 2: 0 },
    frames: [
      {
        say: 'The same machine with one pointer changed. Cell 2 now points back to cell 1, not to 0.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      {
        say: 'It hopped to cell 4.',
        tick: 1,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'step again' },
      },
      { say: 'And on to cell 2.', tick: 2, focus: ['middle'], chapter: 'read', ask: { enable: ['step'], prompt: 'once more' } },
      {
        say: 'It is standing on cell 1 again. It will never find a 0.',
        tick: 3,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['tick-6'], prompt: 'press 6 on the band' },
      },
      { say: 'After 6 ticks the budget stops it. The wall on the band is the budget.', tick: 6, focus: ['band'], chapter: 'compare' },
      {
        say: 'A budget stop is not a halt: the next instruction is still follow.',
        tick: 6,
        show: 'memory',
        banks: [],
        registers: ['next'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. Make this machine halt.',
      met: view => Boolean(view.clamp) && view.status === 'halt',
      done: 'It halted. Holding hasNext ends the loop, on whichever tick you choose.',
    },
  },
  invalid: {
    ...examples.invalid,
    kind: 'pointer',
    short: 'Invalid pointer',
    lesson: 'a bad read',
    frames: [
      {
        say: 'The machine starts on cell 7, but the bank only has cells 0 to 4.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      { say: 'The read fails, and the whole tick is thrown away. No gate ran.', tick: 1, chapter: 'inspect' },
      {
        say: 'Nothing was committed: position is still 7 and no visit was logged.',
        tick: 1,
        show: 'memory',
        banks: ['visits'],
        registers: ['position'],
        chapter: 'compare',
      },
    ],
  },
  custom: {
    kind: 'custom',
    short: 'Your own',
    name: 'Your own machine',
    lesson: 'your own',
    frames: [],
    description: 'Paste a machine as JSON. It gets the same drawing.',
  },
};

/** Everything about one moment: the run, the tick being looked at, the state after it, and what differs. */
export function compute(place, { tick, gate, clamp, input }, { compare = true } = {}) {
  const { machine, limit, reference } = place;
  // The single gate has one input, the reader's; its one tick is always the tick being looked at.
  const alone = place.kind === 'gate';
  const initial = alone ? { ...place.initial, registers: { ...place.initial.registers, x: input } } : place.initial;
  const plain = inspect(machine, initial, { limit, reference });
  // A clamp names a gate on a tick; it only holds if that gate ran on that tick.
  const clamped = clamp && plain.ticks[clamp.tick - 1];
  const held = clamped?.gates.some(entry => entry.id === clamp.signal)
    ? { tick: clamp.tick, instruction: clamped.instruction, signal: clamp.signal }
    : undefined;
  // A held run is expected to differ from the reference, so it is not compared with it.
  const run = held ? inspect(machine, initial, { limit, clamp: held }) : plain;
  const at = alone ? 1 : Math.max(0, Math.min(tick, run.ticks.length));
  const selected = run.ticks[at - 1];
  const gates = selected?.gates ?? [];
  const checked = compare && !held && reference && selected?.outcome === 'committed';
  return {
    ticks: run.ticks,
    status: run.status,
    limit,
    tick: at,
    selected,
    gate: gates.find(entry => entry.id === gate) ?? gates.find(entry => entry.id === selected?.branch?.signal) ?? gates.at(-1),
    snapshot: run.stateAfter(at),
    ended: at === run.ticks.length ? run.status : undefined,
    clamp: held,
    original: run.original,
    // The original run at the same moment, to set beside a held one.
    originalSnapshot: run.original?.stateAfter(Math.min(at, run.original.ticks.length)),
    difference: run.firstDifference,
    mismatch: checked && plain.mismatch?.tick <= at ? plain.mismatch : undefined,
    // What the reference says this tick should have done.
    expected: checked ? reference(run.stateAfter(at - 1)) : undefined,
  };
}

export const endings = { halt: 'halted', budget: 'out of ticks', invalid: 'failed' };
export const instructionName = id => id ?? 'halt';
export const signed = number => `${number < 0 ? '−' : '+'} ${Math.abs(number)}`;
const plainNumber = number => `${number < 0 ? '−' : ''}${Math.abs(number)}`;

/** What one tick changed, as short pieces of text. */
export function changesOf(tick) {
  if (tick?.outcome !== 'committed') return [];
  return [
    ...Object.entries(tick.transition.changes).map(([name, change]) => `${name} ${change.before} → ${change.value}`),
    ...tick.transition.writes.map(write => `${write.bank}[${write.address}] ← ${write.value}`),
  ];
}

export function equationOf(gate) {
  return `ReLU(${plainNumber(gate.bias)}${gate.terms.map(term => ` ${signed(term.product)}`).join('')}) = ${gate.activation}`;
}

/** What the tick being looked at did. */
function tickLine(view) {
  const tick = view.selected;
  if (!tick) return 'Before the first tick. Nothing has changed yet.';
  if (view.mismatch?.tick === view.tick) {
    return `Tick ${tick.tick} differs from the reference. ${view.mismatch.field}: expected ${view.mismatch.expected}, got ${view.mismatch.actual}.`;
  }
  if (tick.outcome === 'invalid') return `Tick ${tick.tick} failed: ${tick.error}. Nothing was written.`;
  const changes = changesOf(tick);
  const end = view.ended === 'halt' ? ' The machine halted.' : view.ended === 'budget' ? ` Out of ticks: the budget is ${view.limit}.` : '';
  return `Tick ${tick.tick}: ${changes.length ? changes.join(', ') : 'nothing changed'}.${end}`;
}

/** One sentence for the margin: what the last action changed. */
export function describe(place, view, before) {
  if (place.kind === 'gate') {
    const { sum, activation } = view.gate;
    return `x is ${view.selected.inputs[0].value}. ${equationOf(view.gate)}: ${sum > 0 ? `${sum} is above zero and passes through` : `${plainNumber(sum)} is not above zero, so ${activation} comes out`}.`;
  }
  const clampKey = value => (value ? `${value.tick}:${value.signal}` : '');
  if (before && clampKey(before.clamp) !== clampKey(view.clamp)) {
    if (!view.clamp) return `Released. ${before.tick === view.tick ? 'The run is the original one again.' : tickLine(view)}`;
    const held = `${view.clamp.signal} is held at 0.`;
    const first = view.difference;
    if (!first) return `${held} The run does not change.`;
    const was = view.original.ticks.length;
    const now = view.ticks.length;
    const where = first.tick === view.clamp.tick ? '' : ` on tick ${first.tick}`;
    return `${held} ${first.field}: ${first.expected} → ${first.actual}${where}. The run is now ${now} tick${now === 1 ? '' : 's'}, ${endings[view.status]}; it was ${was}.`;
  }
  if (before && before.tick === view.tick && before.gate?.id !== view.gate?.id && view.gate) {
    return `${view.gate.id}: ${equationOf(view.gate)}.`;
  }
  return tickLine(view);
}
