// Three machines after the labs of Neurons by Hand (https://sadasant.github.io/neurons-by-hand/):
// a color network, a shortest path, and a walk to a crate. Each is small enough to trace by hand.
import { defineMachine, relu } from 'relu-trace';

const channel = { min: 0, max: 255 };
const score = { min: 0, max: 510 };

// The color lab's three neurons. Its weights are 1 and −½ on channels divided by 255; these are the same weights
// doubled on whole channels, so every sum is an integer. The readout is the caller's: the largest score, if one is.
const colors = defineMachine({ red: channel, green: channel, blue: channel, reddish: score, greenish: score, bluish: score }, {}, {
  look: {
    inputs: { red: 'red', green: 'green', blue: 'blue' },
    gates: [
      relu('reddish', 0, { red: 2, green: -1, blue: -1 }),
      relu('greenish', 0, { red: -1, green: 2, blue: -1 }),
      relu('bluish', 0, { red: -1, green: -1, blue: 2 }),
    ],
    set: { reddish: 'reddish', greenish: 'greenish', bluish: 'bluish' },
    next: null,
  },
}, 'look');

/** The color lab's readout: the one largest score, a tie, or silence. */
export function readout({ reddish, greenish, bluish }) {
  const scores = { red: reddish, green: greenish, blue: bluish };
  const most = Math.max(reddish, greenish, bluish);
  const leaders = Object.keys(scores).filter(name => scores[name] === most);
  return most === 0 ? 'silence' : leaders.length > 1 ? 'a tie' : leaders[0];
}

const ball = (red, green, blue) => ({ instruction: 'look', registers: { red, green, blue, reddish: 0, greenish: 0, bluish: 0 }, ram: {} });

// The path lab's default map. A road is walked both ways, so each is listed twice. They are stored reversed, and the machine
// counts `road` down, so it reads them in the order listed here. Road 0 is the stop: reaching it ends a pass.
export const stops = ['Camp', 'A', 'B', 'C', 'D', 'Home'];
const UNKNOWN = 64;
const lanes = [[0, 1, 4], [0, 2, 1], [1, 2, 2], [1, 3, 1], [2, 3, 5], [2, 4, 7], [3, 4, 1], [3, 5, 6], [4, 5, 3]];
const directed = lanes.flatMap(([a, b, cost]) => [[a, b, cost], [b, a, cost]]).reverse();
const stop = { min: 0, max: stops.length - 1 };
const roadIndex = { min: 0, max: directed.length };
const far = { min: 0, max: 99 };

// What follows an offer, in every machine here that relaxes: how much it saves, whether that is anything, whether anything
// improved this pass, and whether a road is left.
const taking = [
  relu('saved', 0, { old: 1, offer: -1 }),
  relu('excess', -1, { saved: 1 }),
  relu('improves', 0, { saved: 1, excess: -1 }),
  relu('any', 0, { changed: 1, improves: 1 }),
  relu('left', -1, { road: 1 }),
  relu('spare', -1, { left: 1 }),
  relu('more', 0, { left: 1, spare: -1 }),
];
/** The end of a pass over `count` roads: another pass when anything improved, and otherwise `done`. */
const again = (count, done) => ({
  inputs: { changed: 'changed' },
  gates: [relu('extra', -1, { changed: 1 }), relu('go', 0, { changed: 1, extra: -1 }), relu('all', count, {}), relu('none', 0, {})],
  next: { test: 'go', yes: 'relax', no: done },
  set: { road: 'all', changed: 'none' },
});

// One relaxation per tick, the same three gates as the single step, and a pass over every road until a pass improves nothing.
const roads = defineMachine({ road: roadIndex, changed: far }, {
  from: { ...stop, size: directed.length + 1 }, to: { ...stop, size: directed.length + 1 }, cost: { min: 0, max: 9, size: directed.length + 1 },
  distance: { ...far, size: stops.length }, parent: { ...stop, size: stops.length },
}, {
  relax: {
    inputs: { road: 'road', changed: 'changed' },
    reads: [
      { id: 'from', bank: 'from', address: 'road' }, { id: 'to', bank: 'to', address: 'road' }, { id: 'cost', bank: 'cost', address: 'road' },
      { id: 'soFar', bank: 'distance', address: 'from' }, { id: 'old', bank: 'distance', address: 'to' },
    ],
    gates: [relu('offer', 0, { soFar: 1, cost: 1 }), ...taking],
    next: { test: 'more', yes: 'relax', no: 'again' },
    set: { road: 'left', changed: 'any' },
    writes: [
      { bank: 'distance', address: 'to', value: 'offer', when: 'improves' },
      { bank: 'parent', address: 'to', value: 'from', when: 'improves' },
    ],
  },
  again: again(directed.length, null),
}, 'relax');

const column = at => [0, ...directed.map(lane => lane[at])];
const roadsInitial = {
  instruction: 'relax', registers: { road: directed.length, changed: 0 },
  ram: { from: column(0), to: column(1), cost: column(2), distance: stops.map((_, index) => (index ? UNKNOWN : 0)), parent: stops.map(() => 0) },
};

// The room of the film's first scene: seven squares by six, one crate two pushes south of its target.
// `distance` is the decoder's field: steps to the spot behind the crate, with the crates themselves out of reach.
export const room = { columns: 7, rows: 6, target: 10, blocked: 63 };
const squares = room.columns * room.rows;
const square = { min: 0, max: squares - 1 };
/** For each square of a room, the square beside it: north, east, south, west, the order the machine asks in. */
const neighbours = ({ columns, rows }) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => Array.from({ length: columns * rows }, (_, at) => {
  const [x, y] = [(at % columns) + dx, Math.floor(at / columns) + dy];
  // A square at the edge names itself, which is never closer.
  return x < 0 || x >= columns || y < 0 || y >= rows ? at : y * columns + x;
}));
const around = neighbours(room);
const ways = ['north', 'east', 'south', 'west'];
function field(spot, crates) {
  const distance = Array(squares).fill(room.blocked);
  distance[spot] = 0;
  for (const queue = [spot]; queue.length; ) {
    const at = queue.shift();
    for (const step of around) {
      const next = step[at];
      if (crates.includes(next) || distance[next] !== room.blocked) continue;
      distance[next] = distance[at] + 1;
      queue.push(next);
    }
  }
  return distance;
}

// Walking asks each neighbour "are you one closer?", north, east, south, west, and takes the first that says yes.
// When none does it has arrived, and the next instruction is push. `register` holds where the player stands.
const walking = (register, columns = room.columns) => ({
  inputs: { at: register },
  reads: [
    { id: 'here', bank: 'distance', address: 'at' },
    { id: 'n', bank: 'north', address: 'at' }, { id: 'atNorth', bank: 'distance', address: 'n' },
    { id: 'e', bank: 'east', address: 'at' }, { id: 'atEast', bank: 'distance', address: 'e' },
    { id: 's', bank: 'south', address: 'at' }, { id: 'atSouth', bank: 'distance', address: 's' },
    { id: 'w', bank: 'west', address: 'at' }, { id: 'atWest', bank: 'distance', address: 'w' },
  ],
  gates: [
    relu('north', 0, { here: 1, atNorth: -1 }),
    relu('east', 0, { here: 1, atEast: -1 }),
    relu('south', 0, { here: 1, atSouth: -1 }),
    relu('west', 0, { here: 1, atWest: -1 }),
    relu('goEast', 0, { east: 1, north: -1 }),
    relu('goSouth', 0, { south: 1, north: -1, east: -1 }),
    relu('goWest', 0, { west: 1, north: -1, east: -1, south: -1 }),
    relu('moved', 0, { north: 1, goEast: 1, goSouth: 1, goWest: 1 }),
    relu('next', 0, { at: 1, north: -columns, goEast: 1, goSouth: columns, goWest: -1 }),
  ],
  next: { test: 'moved', yes: 'walk', no: 'push' },
  set: { [register]: 'next' },
});

// A push north, as many times as `pushes` says and at least once: the crate and the player both go up a row.
const pushing = columns => ({
  inputs: { player: 'player', crate: 'crate', pushes: 'pushes' },
  gates: [
    relu('lift', -columns, { crate: 1 }),
    relu('follow', -columns, { player: 1 }),
    relu('left', -1, { pushes: 1 }),
    relu('spare', -1, { left: 1 }),
    relu('more', 0, { left: 1, spare: -1 }),
  ],
  next: { test: 'more', yes: 'push', no: null },
  set: { crate: 'lift', player: 'follow', pushes: 'left' },
});

// One crate, straight below its target: after each push the player already stands behind it, so one field is enough.
const crates = defineMachine({ player: square, crate: square, pushes: { min: 0, max: 5 } }, {
  distance: { min: 0, max: room.blocked, size: squares },
  north: { ...square, size: squares }, east: { ...square, size: squares }, south: { ...square, size: squares }, west: { ...square, size: squares },
}, {
  walk: walking('player'),
  push: pushing(room.columns),
}, 'walk');

const crateAt = 24;
const cratesInitial = {
  instruction: 'walk', registers: { player: 5, crate: crateAt, pushes: 2 },
  ram: { distance: field(crateAt + room.columns, [crateAt]), north: around[0], east: around[1], south: around[2], west: around[3] },
};

// A small room where no field is stored. The machine makes it, the way the road home found its distances: two squares side
// by side are a road of length 1, the crate is no square at all, and only the spot behind the crate starts known.
// The roads are read from the last square to the first, which is not the order the distances spread in, so it takes passes.
const nook = { columns: 3, rows: 3, target: 1, blocked: room.blocked };
const nookSquares = nook.columns * nook.rows;
const nookSquare = { min: 0, max: nookSquares - 1 };
const nookCrate = 4;
const nookAround = neighbours(nook);
const steps = Array.from({ length: nookSquares }, (_, at) => at)
  .filter(at => at !== nookCrate)
  .flatMap(at => nookAround.map(step => step[at]).filter(next => next !== at && next !== nookCrate).map(next => [at, next]));
const stepIndex = { min: 0, max: steps.length };

const fieldByGates = defineMachine({ road: stepIndex, changed: far, player: nookSquare, crate: nookSquare, pushes: { min: 0, max: 1 } }, {
  from: { ...nookSquare, size: steps.length + 1 }, to: { ...nookSquare, size: steps.length + 1 },
  distance: { min: 0, max: nook.blocked, size: nookSquares },
  north: { ...nookSquare, size: nookSquares }, east: { ...nookSquare, size: nookSquares }, south: { ...nookSquare, size: nookSquares }, west: { ...nookSquare, size: nookSquares },
}, {
  // The road home's relaxation, with every road 1 long. A crate has no parent to remember: the field is all the walk reads.
  relax: {
    inputs: { road: 'road', changed: 'changed' },
    reads: [
      { id: 'from', bank: 'from', address: 'road' }, { id: 'to', bank: 'to', address: 'road' },
      { id: 'soFar', bank: 'distance', address: 'from' }, { id: 'old', bank: 'distance', address: 'to' },
    ],
    gates: [relu('offer', 1, { soFar: 1 }), ...taking],
    next: { test: 'more', yes: 'relax', no: 'again' },
    set: { road: 'left', changed: 'any' },
    writes: [{ bank: 'distance', address: 'to', value: 'offer', when: 'improves' }],
  },
  again: again(steps.length, 'walk'),
  walk: walking('player', nook.columns),
  push: pushing(nook.columns),
}, 'relax');

const fieldInitial = {
  instruction: 'relax', registers: { road: steps.length, changed: 0, player: 2, crate: nookCrate, pushes: 1 },
  ram: {
    from: [0, ...steps.map(step => step[0])], to: [0, ...steps.map(step => step[1])],
    distance: Array.from({ length: nookSquares }, (_, at) => (at === nookCrate + nook.columns ? 0 : nook.blocked)),
    north: nookAround[0], east: nookAround[1], south: nookAround[2], west: nookAround[3],
  },
};

export const labs = {
  colors: {
    name: 'Three colors',
    description: 'A ball goes in as red, green and blue. Three gates each ask for one color and take the other two away.',
    machine: colors, initial: ball(220, 80, 60), limit: 1,
    // The balls of the color lab: its example, a mix, a tie and a silence.
    balls: [['the ball', ball(220, 80, 60)], ['a mix', ball(190, 200, 30)], ['yellow', ball(220, 220, 60)], ['gray', ball(150, 150, 150)]],
  },
  roads: {
    name: 'The road home',
    description: 'Six stops and nine roads. Each tick offers one stop a shorter way through a neighbour, until a whole pass improves nothing.',
    machine: roads, initial: roadsInitial, limit: 120, unknown: UNKNOWN,
  },
  crates: {
    name: 'Sokoban: one crate',
    description: 'Walk to 0, the spot behind the crate. Then push. Each square holds its distance to that spot.',
    machine: crates, initial: cratesInitial, limit: 24,
  },
};

// Sokoban, further: any crates, pushed any way. The plan is not found by gates. It is worked out here, before play, in
// ordinary code, and stored as boards: one per push, each with the field that leads to the spot behind that push.

/** The squares the player can walk to without moving a crate. */
function reach(from, boxes) {
  const within = new Set([from]);
  for (const queue = [from]; queue.length; ) {
    const at = queue.shift();
    for (const step of around) {
      const next = step[at];
      if (within.has(next) || boxes.includes(next)) continue;
      within.add(next);
      queue.push(next);
    }
  }
  return within;
}

/**
 * The fewest pushes that bring one crate to one target while the others stand still, and where the player ends.
 * Nothing when there is no way. Each push says which crate, which way, the spot behind it, and the room before it.
 */
function deliver(player, boxes, which, target) {
  const room = box => boxes.map((at, index) => (index === which ? box : at));
  const stateOf = (box, from) => `${box}|${Math.min(...reach(from, room(box)))}`;
  const seen = new Set([stateOf(boxes[which], player)]);
  /** @type {{ box: number, player: number, pushes: { which: number, way: number, spot: number, boxes: number[] }[] }[]} */
  const queue = [{ box: boxes[which], player, pushes: [] }];
  for (const state of queue) {
    if (state.box === target) return state;
    const now = room(state.box);
    const within = reach(state.player, now);
    around.forEach((step, way) => {
      const spot = around[(way + 2) % 4][state.box];
      const to = step[state.box];
      if (spot === state.box || to === state.box || !within.has(spot) || now.includes(to)) return;
      const next = stateOf(to, state.box);
      if (seen.has(next)) return;
      seen.add(next);
      queue.push({ box: to, player: state.box, pushes: [...state.pushes, { which, way, spot, boxes: now }] });
    });
  }
}

/**
 * A plan that finishes one crate's journey before it starts the next: for each crate in turn, its nearest free target first.
 * When that leaves a later crate with no way home, it goes back and tries another crate or another target, so a room where the
 * order matters is still planned. A crate that has reached the target it was sent to, or that starts on one, is never moved
 * again, so a room that needs that has no plan here.
 */
function plan({ player, crates: start, targets }) {
  const dead = new Set();
  const solve = (from, boxes) => {
    const waiting = boxes.flatMap((box, which) => (targets.includes(box) ? [] : [which]));
    if (!waiting.length) return [];
    const state = `${boxes.join(',')}|${Math.min(...reach(from, boxes))}`;
    if (dead.has(state)) return undefined;
    for (const which of waiting) {
      const ways = targets.flatMap(target => (boxes.includes(target) ? [] : [deliver(from, boxes, which, target)])).filter(way => way !== undefined);
      for (const way of ways.sort((a, b) => a.pushes.length - b.pushes.length)) {
        const rest = solve(way.player, boxes.map((at, index) => (index === which ? way.box : at)));
        if (rest) return [...way.pushes, ...rest];
      }
    }
    dead.add(state);
    return undefined;
  };
  const pushes = solve(player, start);
  if (!pushes) throw new Error('This room has no plan.');
  return pushes;
}

/**
 * A room and its stored plan as a machine. The player's register is an address: a square on one of the boards.
 * `miscount` is for a room built to go wrong: its push gates are wired for that many boards more than were stored.
 */
function stored({ player, crates: start, targets, miscount = 0, ...rest }) {
  const pushes = plan({ player, crates: start, targets });
  const count = pushes.length;
  const cells = count * squares;
  const address = { min: 0, max: cells - 1 };
  const bit = { min: 0, max: 1, size: count };
  const onBoards = table => pushes.flatMap((_, index) => table.map(next => index * squares + next));
  const machine = defineMachine({ at: address, board: { min: 0, max: count - 1 } }, {
    distance: { min: 0, max: room.blocked, size: cells },
    north: { ...address, size: cells }, east: { ...address, size: cells }, south: { ...address, size: cells }, west: { ...address, size: cells },
    which: { min: 0, max: start.length - 1, size: count },
    pushNorth: bit, pushEast: bit, pushSouth: bit, pushWest: bit,
    crates: { ...square, size: start.length },
  }, {
    walk: walking('at'),
    // A push reads its board for which crate and which way, moves the crate, and turns to the next board:
    // the player lands where the crate was, on the board after this one, while one is left.
    push: {
      inputs: { board: 'board' },
      reads: [
        { id: 'which', bank: 'which', address: 'board' }, { id: 'old', bank: 'crates', address: 'which' },
        { id: 'north', bank: 'pushNorth', address: 'board' }, { id: 'east', bank: 'pushEast', address: 'board' },
        { id: 'south', bank: 'pushSouth', address: 'board' }, { id: 'west', bank: 'pushWest', address: 'board' },
      ],
      gates: [
        relu('lift', 0, { old: 1, north: -room.columns, east: 1, south: room.columns, west: -1 }),
        relu('remain', count - 1 + miscount, { board: -1 }),
        relu('spare', -1, { remain: 1 }),
        relu('more', 0, { remain: 1, spare: -1 }),
        relu('turn', 0, { board: 1, more: 1 }),
        relu('follow', 0, { old: 1, board: squares, more: squares }),
      ],
      next: { test: 'more', yes: 'walk', no: null },
      set: { at: 'follow', board: 'turn' },
      writes: [{ bank: 'crates', address: 'which', value: 'lift' }],
    },
  }, 'walk');
  const initial = {
    instruction: 'walk', registers: { at: player, board: 0 },
    ram: {
      distance: pushes.flatMap(push => field(push.spot, push.boxes)),
      north: onBoards(around[0]), east: onBoards(around[1]), south: onBoards(around[2]), west: onBoards(around[3]),
      which: pushes.map(push => push.which),
      ...Object.fromEntries(ways.map((way, index) => [`push${way[0].toUpperCase()}${way.slice(1)}`, pushes.map(push => Number(push.way === index))])),
      crates: start,
    },
  };
  // `shortOfHome` is the room one push before the end.
  return { ...rest, machine, initial, targets, boards: count, shortOfHome: pushes[count - 1].boxes, limit: 14 * count + 12 };
}

/**
 * The rooms of the Sokoban notebook, in the order they are walked. They are planned when asked for, so a page that does not
 * show them does not pay for it. All but one play a stored plan; `field` stores nothing and makes its field by gates.
 */
export const further = () => ({
  turn: stored({ name: 'A turn', player: 5, crates: [24], targets: [8] }),
  pair: stored({ name: 'Two crates', player: 12, crates: [17, 25], targets: [3, 21] }),
  three: stored({ name: 'Three crates', player: 34, crates: [16, 18, 31], targets: [2, 28, 20] }),
  // Two crates on the wall, where a crate only slides along the wall. The upper one is a push from the near ring, and has to
  // pass it by: parked there, it would stand between the lower crate and the corner.
  order: stored({ name: 'Order matters', player: 17, crates: [14, 28], targets: [0, 7] }),
  field: { name: 'The field by gates', machine: fieldByGates, initial: fieldInitial, limit: 120, grid: nook, target: nook.target },
  // Eight, each one push from home; then eight strewn about, where most crates take several boards. With so many, the
  // room is best drawn as a funnel: only the squares closer than the player keep their number.
  eight: stored({ name: 'Eight crates', draw: 'funnel', player: 24, crates: [9, 11, 15, 19, 22, 26, 30, 32], targets: [2, 4, 14, 20, 21, 27, 37, 39] }),
  scatter: stored({ name: 'Eight, scattered', draw: 'funnel', player: 38, crates: [8, 10, 12, 16, 18, 22, 24, 26], targets: [0, 3, 6, 35, 41, 28, 34, 21] }),
  // The second room again, with its push gates wired for one board more than the plan has. Its last push asks for a
  // board that was never stored, and is thrown away.
  wrong: stored({ name: 'A fault', player: 12, crates: [17, 25], targets: [3, 21], miscount: 1 }),
});
