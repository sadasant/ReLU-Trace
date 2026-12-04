// The places on the map, their tutorials, and what the table shows for one moment of a run.
import { defineMachine, inspect, relu } from 'relu-trace';
import { further, labs, readout, room } from './examples/by-hand.mjs';
import { examples } from './examples/machines.mjs';

// A page is one trail of places. The playground's ends with three networks from Neurons by Hand, and the last of those,
// Sokoban, goes on in a notebook of its own. The page says which trail it is with data-trail on its root element.
const trail = document.documentElement.dataset.trail ?? 'playground';
export const order = { playground: ['one', 'chase', 'relax', 'cycle', 'invalid', 'custom', 'colors', 'roads', 'crates'], sokoban: ['turn', 'pair', 'three', 'order', 'field', 'eight', 'scatter', 'wrong'] }[trail];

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
//   tick, gate, hold    the tick looked at, the gate picked, and the { instruction, signal } held at zero on that tick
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
        hold: { instruction: 'follow', signal: 'hasNext' },
        focus: ['middle', 'band'],
        show: 'runs',
        chapter: 'compare',
      },
      {
        say: 'The visit to cell 1 was still written. The hold changed the branch, not the write.',
        tick: 1,
        gate: 'hasNext',
        hold: { instruction: 'follow', signal: 'hasNext' },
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
  // Three machines after the labs of Neurons by Hand, on a second trail. Each is read, inspected and held as the others are.
  colors: {
    ...labs.colors,
    kind: 'colors',
    short: 'Three colors',
    lesson: 'colors',
    from: 'Neurons by Hand',
    banks: [],
    registers: ['reddish', 'greenish', 'bluish'],
    frames: [
      {
        say: 'A ball goes in as three numbers: red 220, green 80, blue 60.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      {
        say: 'One tick, three gates, one for each color. Only reddish let anything through.',
        tick: 1,
        focus: ['ring'],
        chapter: 'inspect',
        ask: { enable: ['gate-reddish'], prompt: 'press reddish' },
      },
      {
        say: 'reddish counts red twice and takes green and blue away: 440 − 80 − 60 = 300.',
        tick: 1,
        gate: 'reddish',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
      },
      {
        say: 'greenish lands below zero, so 0 comes out. A negative weight only subtracts.',
        tick: 1,
        gate: 'greenish',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
      },
      {
        say: 'The answer is the largest score. Is reddish the reason it says red? Hold it at 0.',
        tick: 1,
        gate: 'reddish',
        focus: ['ring'],
        show: 'gate',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it again' },
      },
      {
        say: 'Nothing is left: all three scores are 0, and the ball has no color. Here, the answer rested on one gate.',
        tick: 1,
        gate: 'reddish',
        hold: { instruction: 'look', signal: 'reddish' },
        show: 'memory',
        banks: [],
        registers: ['reddish', 'greenish', 'bluish'],
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it to release' },
      },
      {
        say: 'A lit gate is not yet an explanation. The same gates on a mix: two are lit now, and it says green.',
        tick: 1,
        ball: 1,
        focus: ['middle', 'ring'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. On this ball, make it say red.',
      met: view => Boolean(view.clamp) && view.snapshot.registers.red === 190 && view.tick === 1 && readout(view.snapshot.registers) === 'red',
      done: 'It says red. Holding greenish changed the answer; on the first ball, holding reddish removed it.',
    },
  },
  roads: {
    ...labs.roads,
    kind: 'roads',
    short: 'Road home',
    lesson: 'paths',
    from: 'Neurons by Hand',
    banks: ['distance', 'parent'],
    registers: ['next', 'road', 'changed'],
    frames: [
      {
        say: 'Six stops and nine roads. Camp is 0 from itself. Every other stop says ?: no way there is known yet.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      {
        say: 'A tick offers one road. Camp offered A a way in 0 + 4, and A had none, so it took it.',
        tick: 1,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['tick-6'], prompt: 'press 6 on the band' },
      },
      {
        say: 'Tick 6. B makes A an offer: 1 to reach B, and 2 for the road. A already has a 4.',
        tick: 6,
        focus: ['middle', 'ring'],
        chapter: 'inspect',
        ask: { enable: ['gate-saved'], prompt: 'press saved' },
      },
      {
        say: 'saved is 4 − 3 = 1: what A gains by going through B. Above zero, so the offer is taken.',
        tick: 6,
        gate: 'saved',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
      },
      {
        say: 'distance[1] is 3 and parent[1] is 2: A goes through B. More roads, but a shorter way.',
        tick: 6,
        show: 'memory',
        banks: ['distance', 'parent'],
        registers: [],
        chapter: 'inspect',
      },
      {
        say: 'improves is the bit both writes wait on. Hold it on this tick, and B’s offer is thrown away.',
        tick: 6,
        gate: 'improves',
        focus: ['ring'],
        show: 'gate',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it again' },
      },
      {
        say: 'A keeps its 4, for now. But the run grew from 38 ticks to 57: the next pass makes the same offer again.',
        tick: 6,
        gate: 'improves',
        hold: { instruction: 'relax', signal: 'improves' },
        focus: ['middle', 'band'],
        show: 'runs',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it to release' },
      },
      {
        say: 'Released, at the end: Home is 8 away, by five roads. The inked roads lead each stop back to Camp.',
        tick: 38,
        focus: ['middle'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. With one hold, make Home look closer than 8.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && view.final.ram.distance[5] < 8,
      done: 'Home looks closer than it is. An offer held at 0 always wins.',
    },
  },
  crates: {
    ...labs.crates,
    kind: 'crates',
    short: 'Sokoban',
    lesson: 'Sokoban',
    from: 'Neurons by Hand',
    // Where this place leads when its tutorial and its task are done: a notebook of its own.
    leadsTo: { href: './sokoban.html', short: 'the Sokoban notebook' },
    banks: [],
    frames: [
      {
        say: 'A room, seven squares by six. The crossed box is the crate. The ring two squares above it is where it belongs.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
      },
      {
        say: 'Each square holds its distance to 0, the spot behind the crate. The double ring is the player, 6 away.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
      },
      {
        say: 'It steps to a neighbour that is one closer, asking north, east, south, west in that order. Where does it go?',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: {
          enable: ['cell'],
          prompt: 'press that square',
          answer: 12,
          wrong: cell => (cell === 4 ? 'West is one closer too, but south is asked before west.' : 'That square is 7 from the spot: further, not closer.'),
        },
      },
      {
        say: 'One tick. south and west both came out as 1: both are one closer. It went south.',
        tick: 1,
        focus: ['middle', 'ring'],
        chapter: 'inspect',
        ask: { enable: ['gate-goWest'], prompt: 'press goWest' },
      },
      {
        say: 'goWest is west, less each direction asked before it. south said yes: 1 − 1 = 0.',
        tick: 1,
        gate: 'goWest',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
      },
      {
        say: 'So south is why it did not go west. Hold south at 0 on this tick.',
        tick: 1,
        gate: 'south',
        focus: ['ring'],
        show: 'gate',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it again' },
      },
      {
        say: 'It went west instead. The way it would have walked is dashed.',
        tick: 1,
        gate: 'south',
        hold: { instruction: 'walk', signal: 'south' },
        focus: ['middle'],
        chapter: 'compare',
      },
      {
        say: 'It still pushes the crate home, another way round: every square has a neighbour that is closer.',
        tick: 9,
        hold: { tick: 1, instruction: 'walk', signal: 'south' },
        play: [2, 3, 4, 5, 6, 7, 8, 9],
        focus: ['middle'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. Get the crate home without the player ever standing behind it.',
      met: view =>
        Boolean(view.clamp) &&
        view.status === 'halt' &&
        view.final.registers.crate === room.target &&
        // The spot behind the crate is the square below where it started.
        !view.ticks.some(tick => tick.outcome === 'committed' && tick.transition.changes.player?.value === labs.crates.initial.registers.crate + room.columns),
      done: 'The crate is home, and nobody pushed it. push never checks where the player stands: only walk made that true.',
    },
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

const counted = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
const homeIn = (lab, state) => state.ram.crates.filter(crate => lab.targets.includes(crate)).length;

/** What every room that plays a stored plan has: its drawing, what its memory shows, and a band cut into boards, one per push. */
function storedRoom(lab, lesson) {
  const many = lab.initial.ram.crates.length;
  return {
    ...lab,
    kind: 'boards',
    parts: { by: 'push', opens: true },
    short: lab.name,
    lesson,
    description: `${counted[many]} crate${many === 1 ? '' : 's'}, and ${lab.boards} boards stored before play: one for each push.`,
    banks: ['crates'],
    registers: ['next', 'at', 'board'],
  };
}

/** One of the first rooms of the Sokoban notebook. Their tutorial is the same, told with each room's numbers; the task is the room's own. */
function chapter(lab, lesson, goal) {
  const run = inspect(lab.machine, lab.initial, { limit: lab.limit });
  const first = run.ticks.find(tick => tick.instruction === 'push').tick;
  const far = lab.initial.ram.distance[lab.initial.registers.at];
  const many = lab.initial.ram.crates.length;
  const hold = { instruction: 'push', signal: 'more' };
  return {
    ...storedRoom(lab, lesson),
    frames: [
      {
        say:
          many === 1
            ? `One crate to bring home. Before play, ${lab.boards} boards were stored: one for each push of the plan.`
            : `${counted[many]} crates: the inked one is pushed first. Before play, ${lab.boards} boards were stored, one per push.`,
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
      },
      {
        say: `The room shows board 1: every square’s distance to 0, the spot behind the first push. The player is ${far} away.`,
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      {
        say: 'It walks as it did with one crate: a square closer each tick, until no neighbour is closer.',
        tick: first - 1,
        play: Array.from({ length: first - 1 }, (_, index) => index + 1),
        focus: ['middle'],
        chapter: 'read',
      },
      {
        say: `Tick ${first - 1}: moved is 0. Nothing was closer, so the next instruction is push.`,
        tick: first - 1,
        gate: 'moved',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      {
        say: 'push read its board, moved the crate, and turned to board 2. Every distance changed.',
        tick: first,
        focus: ['middle', 'ring'],
        show: 'memory',
        banks: ['crates'],
        registers: ['at', 'board'],
        chapter: 'inspect',
        ask: { enable: ['gate-more'], prompt: 'press more' },
      },
      {
        say: 'more is the bit that says a board is left to play. Hold it at 0 on this push.',
        tick: first,
        gate: 'more',
        focus: ['ring'],
        show: 'gate',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it again' },
      },
      {
        say: `It stops after one push: ${first} ticks, not ${run.ticks.length}. A stored plan can be cut short, and no gate can tell.`,
        tick: first,
        gate: 'more',
        hold,
        focus: ['middle', 'band'],
        show: 'runs',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it to release' },
      },
      {
        say: `Released, at the end of the run: ${lab.boards} pushes, and ${many === 1 ? 'the crate is' : many === 2 ? 'both are' : `all ${counted[many].toLowerCase()} are`} home.`,
        tick: run.ticks.length,
        focus: ['middle'],
        chapter: 'compare',
      },
    ],
    goal,
  };
}

function sokobanRooms() {
  const rooms = further();
  return {
    turn: chapter(rooms.turn, 'a turn', {
      say: 'Your turn. Stop the run one push short of home.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && view.final.ram.crates.join() === rooms.turn.shortOfHome.join(),
      done: 'One push short. The crate stands beside its ring, and nothing in the machine knows the plan was longer.',
    }),
    pair: chapter(rooms.pair, 'two crates', {
      say: 'Your turn. With one hold, send a crate to the corner, square 0.',
      met: view => Boolean(view.clamp) && view.final.ram.crates.includes(0),
      done: 'A crate is in the corner. The boards were stored before play and still describe the room as it should have been.',
    }),
    three: chapter(rooms.three, 'three crates', {
      say: 'Your turn. End the run with exactly two crates home.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && homeIn(rooms.three, view.final) === 2,
      done: 'Two are home and one is not. The plan is a list: bend it at one push, and the pushes before it still stand.',
    }),
    order: orderRoom(rooms.order),
    field: fieldRoom(rooms.field),
    eight: eightRoom(rooms.eight),
    scatter: scatterRoom(rooms.scatter),
    wrong: wrongRoom(rooms.wrong),
  };
}

const span = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** Two crates on a wall. The plan passes the near ring by, and the reader's task is to find out why. */
function orderRoom(lab) {
  const run = inspect(lab.machine, lab.initial, { limit: lab.limit });
  const pushes = run.ticks.filter(tick => tick.instruction === 'push').map(tick => tick.tick);
  // After its second push the upper crate is in the corner, and the player has the lower crate to walk round.
  const [first, second, third] = pushes;
  return {
    ...storedRoom(lab, 'order matters'),
    frames: [
      {
        say: 'Two crates on the wall, two rings above them. On a wall, a crate only slides along the wall.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: [`tick-${first}`], prompt: `press ${first} on the band` },
      },
      {
        say: `Tick ${first}. One push, and the upper crate is on the near ring. The plan does not leave it there.`,
        tick: first,
        focus: ['middle', 'band'],
        chapter: 'read',
        ask: { enable: [`tick-${second}`], prompt: `press ${second} on the band` },
      },
      {
        say: 'It goes on to the corner. Left on the near ring, it would wall the lower crate off from the corner.',
        tick: second,
        focus: ['middle'],
        show: 'memory',
        banks: ['crates'],
        registers: ['board'],
        chapter: 'inspect',
      },
      {
        say: 'The player walks round the lower crate to get under it. Board 3’s field leads the way.',
        tick: third - 2,
        play: span(second + 1, third - 2),
        focus: ['middle'],
        chapter: 'inspect',
      },
      {
        say: `${lab.boards} pushes, and both are home. The order was worked out before play, with the boards. No gate chose it.`,
        tick: run.ticks.length,
        focus: ['middle'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. Stop the upper crate on the near ring.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && view.final.ram.crates.join() === [lab.targets[1], lab.initial.ram.crates[1]].join(),
      done: 'It is on a ring, and it walls the lower crate off from the other. No gate can tell: the order lived in the plan.',
    },
  };
}

/** The room that stores no field. It relaxes one, with the gates of the road home, and then walks down it. */
function fieldRoom(lab) {
  const run = inspect(lab.machine, lab.initial, { limit: lab.limit });
  const passes = run.ticks.filter(tick => tick.instruction === 'again').map(tick => tick.tick);
  const taken = run.ticks.find(tick => tick.transition.writes.length).tick;
  // How long the last pass is: every pass reads every road once.
  const pass = passes.at(-1) - passes.at(-2);
  const hold = { instruction: 'again', signal: 'go' };
  const { crate } = lab.initial.registers;
  const unreached = run.stateAfter(passes[0]).ram.distance.filter((value, at) => value === lab.grid.blocked && at !== crate).length;
  return {
    ...lab,
    kind: 'field',
    parts: { by: 'again', opens: false },
    short: 'The field',
    lesson: 'the field',
    description: 'Nine squares, and no field stored. The machine makes one by gates, as the road home found its distances, then walks and pushes.',
    banks: ['distance'],
    registers: ['next', 'road', 'changed'],
    frames: [
      {
        say: 'A small room, and no field is stored. Only the spot behind the crate is known: 0. The rest say ?.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: [`tick-${taken}`], prompt: `press ${taken} on the band` },
      },
      {
        say: `Squares side by side are roads, each 1 long. On tick ${taken} the spot offers its neighbour 0 + 1.`,
        tick: taken,
        focus: ['middle', 'ring'],
        chapter: 'read',
        ask: { enable: ['gate-improves'], prompt: 'press improves' },
      },
      {
        say: `A ? is stored as ${lab.grid.blocked}, so saved is ${lab.grid.blocked - 1} and improves is 1. The offer is taken.`,
        tick: taken,
        gate: 'improves',
        focus: ['ring'],
        show: 'gate',
        chapter: 'inspect',
      },
      {
        say: `One pass, and ${counted[unreached].toLowerCase()} squares still say ?: their roads were read too soon. go starts another pass.`,
        tick: passes[0],
        gate: 'go',
        focus: ['middle', 'ring'],
        show: 'gate',
        chapter: 'inspect',
        ask: { enable: ['hold'], prompt: 'press go to hold it' },
      },
      {
        say: 'Held, it walks at once, on a field that is not finished. Its own square says ?, and the walk fails.',
        tick: passes[0],
        gate: 'go',
        hold,
        focus: ['middle', 'band'],
        show: 'runs',
        chapter: 'compare',
        ask: { enable: ['hold'], prompt: 'press it to release' },
      },
      {
        say: `Released. Pass 2 fills the room, pass ${passes.length} improves nothing, and only then does it walk and push.`,
        tick: run.ticks.length,
        focus: ['middle', 'band'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: `Your turn. Skip pass ${passes.length}, with the crate still home.`,
      // Other holds end the run sooner too, by skipping a walk or the push. Only a run that is one pass shorter has skipped the pass.
      met: view => Boolean(view.clamp) && view.status === 'halt' && view.final.registers.crate === lab.target && view.ticks.length === run.ticks.length - pass,
      done: `Pass ${passes.length} improved nothing: it was only there to find that out. Without it the run is ${pass} ticks shorter.`,
    },
  };
}

/** Eight crates, one push each. Nothing is new but how the room is drawn, and the tutorial says so. */
function eightRoom(lab) {
  const run = inspect(lab.machine, lab.initial, { limit: lab.limit });
  const first = run.ticks.find(tick => tick.instruction === 'push').tick;
  return {
    ...storedRoom(lab, 'eight crates'),
    frames: [
      {
        say: 'Eight crates, one push each. From here on, only the player and squares closer keep their number.',
        tick: 0,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: ['step'], prompt: 'press step' },
      },
      {
        say: 'The crate in ink is this board’s, and the arrow is its push. The crates in pencil wait their turn.',
        tick: 1,
        focus: ['middle'],
        chapter: 'read',
        ask: { enable: [`tick-${first}`], prompt: `press ${first} on the band` },
      },
      {
        say: 'Pushed home, it is a pencil tick, and board 2 inks the next crate. The band is cut into boards.',
        tick: first,
        focus: ['middle', 'band'],
        chapter: 'inspect',
      },
      {
        say: `${lab.boards} boards, ${run.ticks.length} ticks, and nothing new was needed: a walk and a push, eight times.`,
        tick: run.ticks.length,
        focus: ['middle', 'band'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. End the run with exactly four crates home.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && homeIn(lab, view.final) === 4,
      done: 'Four are home. The other four boards were stored all the same, and nothing read them.',
    },
  };
}

/** The same eight, strewn about: a long plan, and still the two instructions of the first room. */
function scatterRoom(lab) {
  const run = inspect(lab.machine, lab.initial, { limit: lab.limit });
  const pushes = run.ticks.filter(tick => tick.instruction === 'push').map(tick => tick.tick);
  // A third of the way in, on the walk to a push that turns its crate.
  const turning = pushes[7] + 3;
  return {
    ...storedRoom(lab, 'a long plan'),
    short: 'Scattered',
    frames: [
      {
        say: `The same eight crates, strewn about. The plan is ${lab.boards} boards long, and it is still walk and push.`,
        tick: 0,
        focus: ['middle', 'band'],
        chapter: 'read',
        ask: { enable: [`tick-${turning}`], prompt: `press ${turning} on the band` },
      },
      {
        say: `Board 9 of ${lab.boards}. A crate that turns needs the player on another side, so every turn costs a walk.`,
        tick: turning,
        focus: ['middle', 'band'],
        chapter: 'inspect',
      },
      {
        say: `${run.ticks.length} ticks, ${lab.boards} pushes, eight crates home, by the two instructions of the first room.`,
        tick: run.ticks.length,
        focus: ['middle', 'band'],
        chapter: 'compare',
      },
    ],
    goal: {
      say: 'Your turn. Leave exactly one crate short of home.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && homeIn(lab, view.final) === 7,
      done: `Seven are home and one is not. All ${lab.boards} boards are still in memory; no gate can tell.`,
    },
  };
}

/** The second room with one gate wired wrong. The tutorial only shows where the run ends; finding the gate is the reader's task. */
function wrongRoom(lab) {
  const run = inspect(lab.machine, lab.initial, { limit: lab.limit });
  const last = run.ticks.length;
  return {
    ...storedRoom(lab, 'a fault'),
    frames: [
      {
        say: `The second room again: two crates, ${lab.boards} boards. This time one gate is wired wrong.`,
        tick: 0,
        focus: ['middle', 'band'],
        chapter: 'read',
        ask: { enable: [`tick-${last}`], prompt: `press ${last} on the band` },
      },
      {
        say: `Tick ${last} failed, and a failed tick is thrown away whole. Its push never happened: a crate is one square short.`,
        tick: last,
        focus: ['middle', 'band'],
        chapter: 'inspect',
      },
      {
        say: 'Its gates still ran, and they are on the ring. One of them let through a number it should have stopped.',
        tick: last,
        focus: ['ring'],
        chapter: 'inspect',
      },
    ],
    goal: {
      say: 'Your turn. Hold the gate at fault, so both crates come home.',
      met: view => Boolean(view.clamp) && view.status === 'halt' && homeIn(lab, view.final) === lab.targets.length,
      done: `Both are home. remain was wired for ${lab.boards + 1} boards, and ${lab.boards} were stored.`,
    },
  };
}

/** Everything about one moment: the run, the tick being looked at, the state after it, and what differs. */
export function compute(place, { tick, gate, clamp, input, ball = 0 }, { compare = true } = {}) {
  const { machine, limit, reference } = place;
  // The single gate has one input, the reader's; its one tick is always the tick being looked at.
  const alone = place.kind === 'gate';
  // The color network is tried on one of a few balls: the same gates, another starting state.
  const initial = alone ? { ...place.initial, registers: { ...place.initial.registers, x: input } } : place.balls ? place.balls[ball][1] : place.initial;
  // A held run is expected to differ from the reference, so it is not compared with it.
  const run = inspect(machine, initial, { limit, reference: clamp ? undefined : reference, clamp });
  const at = alone ? 1 : Math.max(0, Math.min(tick, run.ticks.length));
  const selected = run.ticks[at - 1];
  const gates = selected?.gates ?? [];
  const checked = compare && !clamp && reference && selected?.outcome === 'committed';
  return {
    ticks: run.ticks,
    status: run.status,
    limit,
    tick: at,
    selected,
    gate: gates.find(entry => entry.id === gate) ?? gates.find(entry => entry.id === selected?.branch?.signal) ?? gates.at(-1),
    snapshot: run.stateAfter(at),
    // Where the run ends, whichever tick is being looked at.
    final: run.stateAfter(run.ticks.length),
    ended: at === run.ticks.length ? run.status : undefined,
    clamp,
    original: run.original,
    // The original run at the same moment, to set beside a held one.
    originalSnapshot: run.original?.stateAfter(Math.min(at, run.original.ticks.length)),
    difference: run.firstDifference,
    mismatch: checked && run.mismatch?.tick <= at ? run.mismatch : undefined,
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

// The rooms of the Sokoban notebook are planned and run when its page is the one open.
if (trail === 'sokoban') Object.assign(places, sokobanRooms());
