// What sits in the middle of the circle for the machines after Neurons by Hand:
// a ball and its three channels, a map of stops and roads, and a room with crates in it.
import { readout, room, stops } from './examples/by-hand.mjs';
import { arrowVia, box, label, line, loop, press, pt, stroke, svg } from './ink.mjs';

const C = 180;
const seat = (x, y, css, key) => svg('g', { class: css, transform: `translate(${pt(x, y)})`, 'data-key': key });
const put = (node, ...marks) => node.append(...marks.filter(Boolean));
const cross = (x, y, size) => `M${pt(x - size, y - size)} L${pt(x + size, y + size)} M${pt(x + size, y - size)} L${pt(x - size, y + size)}`;
/** A mark that can be pressed: a wide target and the dotted halo every pressable mark wears. */
function pressable(mark, ctx, key, name, radius, handler) {
  mark.prepend(svg('circle', { class: 'hit', r: radius }), svg('circle', { class: `halo${ctx.asked(key) ? ' asked' : ''}`, r: Math.max(0, radius - 2) }));
  return press(mark, name, handler);
}

/** The ball, painted the color it is: the one thing on the page that is not ink. Around it, its three channels. */
function colors(zone, place, view, ctx, wobble, local) {
  const { red, green, blue } = view.snapshot.registers;
  const asked = Boolean(view.selected);
  const fresh = local.replay ? ' fresh' : '';
  put(zone, 
    svg('circle', { class: 'ball', cx: C, cy: C - 10, r: 27, style: `fill:rgb(${red} ${green} ${blue})` }),
    stroke(loop(C, C - 10, 28, wobble), 'on', 1),
  );
  // Each channel is written at the foot of a stroke that is as long as the channel is large.
  [['red', red, -52], ['green', green, 0], ['blue', blue, 52]].forEach(([name, value, dx], index) => {
    const top = C - 64;
    put(zone, 
      stroke(`M${pt(C + dx - 12, top + 13)} L${pt(C + dx - 12 + (24 * value) / 255, top + 13 + wobble(0.6))}`, 'hop', 2 + index),
      stroke(`M${pt(C + dx - 12, top + 13)} L${pt(C + dx + 12, top + 13)}`, 'plan', 2 + index),
      svg('text', { x: C + dx, y: top + 5, 'text-anchor': 'middle', class: 'holds now', text: value }),
      label(C + dx, top - 12, name, 'note small', 2 + index),
    );
  });
  const says = readout(view.snapshot.registers);
  put(zone, 
    label(C, C + 42, asked ? (says === 'silence' || says === 'a tie' ? says : `says ${says}`) : 'not asked yet', asked ? '' : 'note', 5),
    asked && says !== 'silence' && says !== 'a tie' && stroke(`M${pt(C - 28, C + 49)} Q${pt(C, C + 52 + wobble(1))} ${pt(C + 28, C + 48)}`, `hop${fresh} landing`, 6),
  );
  // The balls of the color lab, to try the same gates on.
  place.balls.forEach(([name, initial], index) => {
    const key = `ball-${index}`;
    const { red: r, green: g, blue: b } = initial.registers;
    const mark = seat(C - 51 + index * 34, C + 72, `ball-mark${index === ctx.ball ? ' current' : ''}`, key);
    put(mark, svg('circle', { class: 'ball', r: 7, style: `fill:rgb(${r} ${g} ${b})` }), index === ctx.ball && stroke(loop(0, 0, 11, wobble), 'here', 6));
    // The ball being looked at can be pressed too. It says that it is the one, and the keyboard keeps its place on it.
    if (ctx.can(key)) pressable(mark, ctx, key, `Try ${name}: red ${r}, green ${g}, blue ${b}`, 14, () => ctx.setBall(index)).setAttribute('aria-pressed', String(index === ctx.ball));
    put(zone, mark);
  });
}

// Where the six stops stand: Camp on the left, Home on the right.
const spots = [[-80, 0], [-30, -50], [-30, 50], [30, -50], [30, 50], [80, 0]];
const outward = [[-2, -24], [0, -22], [0, 31], [0, -22], [0, 31], [2, -24]];

/** The map: stops are loops, roads are lines with their cost, and beside each stop is the best distance known so far. */
function roads(zone, place, view, _ctx, wobble, local) {
  const at = index => [C + spots[index][0], C + spots[index][1]];
  const { from, to, cost, distance, parent } = view.snapshot.ram;
  const tick = view.selected;
  const read = id => tick?.reads.find(entry => entry.id === id)?.value;
  const offered = tick?.instruction === 'relax' ? [read('from'), read('to')] : undefined;
  const improved = tick?.outcome === 'committed' && tick.transition.writes.some(write => write.bank === 'distance');
  const drawn = new Set();
  for (let road = 1; road < from.length; road++) {
    const key = [from[road], to[road]].sort().join('-');
    if (drawn.has(key)) continue;
    drawn.add(key);
    const [a, b] = [at(from[road]), at(to[road])];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const ends = [[a[0] + ux * 15, a[1] + uy * 15], [b[0] - ux * 15, b[1] - uy * 15]];
    // A road that a stop was reached by is inked: together they are the way back to Camp.
    const used = [from[road], to[road]].some((stop, side) => distance[stop] < place.unknown && stop !== 0 && parent[stop] === [to[road], from[road]][side]);
    const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    put(zone, 
      stroke(line(...ends, wobble, 2), used ? 'hop' : 'plan', 2),
      svg('text', { x: mx - uy * 9, y: my + ux * 9 + 3.5, 'text-anchor': 'middle', class: 'holds', text: cost[road] }),
    );
  }
  // The road this tick offered, drawn as an arrow from the stop that offered to the stop that was asked.
  // A held run can read road 0, which goes from Camp to Camp: there is no arrow to draw.
  if (offered && offered[0] !== offered[1]) {
    const [a, b] = offered.map(at);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    put(zone, stroke(arrowVia([a[0] + ux * 17, a[1] + uy * 17], [(a[0] + b[0]) / 2 + uy * 6, (a[1] + b[1]) / 2 - ux * 6], [b[0] - ux * 19, b[1] - uy * 19], 7), `here${local.replay ? ' fresh landing' : ''}`, 6));
  }
  stops.forEach((name, index) => {
    const [x, y] = at(index);
    const known = distance[index] < place.unknown;
    const asked = offered?.[1] === index;
    put(zone, 
      stroke(loop(x, y, 13, wobble), known ? 'on seen' : 'on', index * 0.5),
      label(x, y + 6, name.length > 1 ? '' : name, known ? '' : 'off', index * 0.5),
      name.length > 1 && svg('g', { transform: `translate(${pt(x, y)})` }, stroke(name === 'Camp' ? 'M-6 5L0 -6L6 5L-6.4 5' : 'M-6 5.5V-1L0 -6.5L6 -1V5.5L-6.4 5.5', 'on', 1)),
      name.length > 1 && svg('text', { x: x + outward[index][0], y: y + 30, 'text-anchor': 'middle', class: 'note small', text: name }),
      svg('text', { x: x + outward[index][0], y: y + outward[index][1], 'text-anchor': 'middle', class: `holds${known ? ' now' : ''} far`, text: known ? distance[index] : '?' }),
      asked && improved && stroke(loop(x, y, 18, wobble), `here${local.replay ? ' fresh landing' : ''}`, 7),
    );
  });
}

/** Where a room's squares are drawn. The Sokoban rooms are seven squares by six; a small room is drawn larger. */
function gridOf({ columns, rows }) {
  const side = columns > 4 ? 20 : 34;
  const [x0, y0] = [C - (columns * side) / 2, C - (rows * side) / 2 + 2];
  const centre = at => [x0 + (at % columns) * side + side / 2, y0 + Math.floor(at / columns) * side + side / 2];
  return { columns, rows, side, x0, y0, centre, cells: columns * rows, scale: side / 20 };
}
const ROOM = gridOf(room);
const trail = (grid, path, wobble) => path.map((at, index) => `${index ? 'L' : 'M'}${pt(grid.centre(at)[0] + wobble(0.7), grid.centre(at)[1] + wobble(0.7))}`).join(' ');
/** Whether two squares are side by side. A square off the grid is beside nothing. */
const sideBySide = ({ columns, cells }, a, b) => b >= 0 && b < cells && Math.abs((a % columns) - (b % columns)) + Math.abs(Math.floor(a / columns) - Math.floor(b / columns)) === 1;
/** An arrow from one square towards the one beside it: it starts `lead` from the first centre and ends `stop` short of the second. */
function between(grid, from, to, head, [lead, stop]) {
  const [[x1, y1], [x2, y2]] = [grid.centre(from), grid.centre(to)];
  const [ux, uy] = [Math.sign(x2 - x1), Math.sign(y2 - y1)];
  const [start, end] = [[x1 + ux * lead, y1 + uy * lead], [x2 - ux * stop, y2 - uy * stop]];
  return arrowVia(start, [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2], end, head);
}

/**
 * A room: a square per cell, each holding its distance to 0, the spot behind the next push. Crates are crossed boxes, ticked
 * once they are home; targets are rings; the double ring is the player. `legs` are the walks so far, the last one in ink.
 *
 * A room with many crates is drawn `quiet`: only `job`, the crate this board pushes, is inked, with an arrow to `pushTo`.
 * The crates that wait are pencil boxes, the ones that are home are pencil ticks, the numbers go faint, and only the walk
 * of this push is kept. As a `funnel` it also keeps only the numbers closer than the player: all a walk can choose from.
 */
function drawRoom(zone, ctx, wobble, local, { grid = ROOM, distance, player, crates, targets, legs, lost, reads, guesses = [], above, below, quiet = false, funnel = false, job, pushTo, unknown = false, never, offer, taken }) {
  const { side, x0, y0, centre, scale } = grid;
  const [width, height] = [grid.columns * side, grid.rows * side];
  const roomy = scale > 1 ? ' roomy' : '';
  put(zone, stroke(box(x0, y0, width, height, wobble, 0.8), 'band', 0));
  for (let column = 1; column < grid.columns; column++) put(zone, stroke(line([x0 + column * side, y0 + 1], [x0 + column * side, y0 + height - 1], wobble, 0.5), 'faint', 0.5));
  for (let row = 1; row < grid.rows; row++) put(zone, stroke(line([x0 + 1, y0 + row * side], [x0 + width - 1, y0 + row * side], wobble, 0.5), 'faint', 0.5));
  // A held run is drawn over the one it replaced: the squares the original walked are dashed.
  if (lost?.length > 1) put(zone, stroke(trail(grid, lost, wobble), 'lost', 2));
  legs.forEach((leg, index) => {
    const last = index === legs.length - 1;
    if (leg.length > 1 && (last || !quiet)) put(zone, stroke(trail(grid, leg, wobble), last ? 'hop' : 'plan', 3));
  });
  for (let at = 0; at < grid.cells; at++) {
    const mark = seat(...centre(at), 'square', `cell-${at}`);
    const far = distance[at] === room.blocked;
    if (reads.has(at)) put(mark, svg('circle', { class: 'read-ring', r: 8.5 * scale }));
    if (crates.includes(at) && quiet && at !== job) {
      put(mark, stroke(targets.includes(at) ? 'M-3.4 .4L-.8 3.4L4 -3.6' : box(-5.5, -5.5, 11, 11, wobble, 0.5), 'plan', 3));
    } else if (crates.includes(at)) {
      const home = targets.includes(at);
      put(mark, stroke(box(-6.5 * scale, -6.5 * scale, 13 * scale, 13 * scale, wobble, 0.5), 'on seen', 3), stroke(home ? `M${pt(-3.4 * scale, 0.4 * scale)}L${pt(-0.8 * scale, 3.4 * scale)}L${pt(4 * scale, -3.6 * scale)}` : cross(0, 0, 4 * scale), 'on', 3.5));
    } else if (targets.includes(at)) {
      put(mark, stroke(loop(0, 0, (quiet ? 5 : 6) * scale, wobble), quiet ? 'plan' : 'on', 2), svg('circle', { class: 'pip', r: (quiet ? 1.1 : 1.4) * scale }));
    } else if (far ? unknown || at === player : !funnel || at === player || distance[at] < distance[player]) {
      const text = far ? (unknown && at !== never ? '?' : '') : distance[at];
      put(mark, svg('text', { y: 3.6 * scale, 'text-anchor': 'middle', class: `numeral field${roomy}${at === player ? ' now' : distance[at] === 0 ? ' goal' : quiet || far ? ' quiet' : ''}`, text }));
    }
    if (ctx.can('cell') && guesses.includes(at) && at !== player) pressable(mark, ctx, 'cell', `Square ${at}, ${distance[at]} from the spot`, 10, () => ctx.pressCell(at));
    put(zone, mark);
  }
  // The push this board is for.
  if (job !== undefined && pushTo !== undefined) put(zone, stroke(between(grid, job, pushTo, 5, [8, -3]), 'hop', 4));
  // One square offers the square beside it a way to the spot. An offer that is taken is underlined where it lands.
  if (offer) {
    put(zone, stroke(between(grid, ...offer, 6, [9, 10]), `here${local.replay ? ' fresh landing' : ''}`, 6));
    const [x, y] = centre(offer[1]);
    if (taken) put(zone, stroke(`M${pt(x - 8, y + 12)} Q${pt(x, y + 14 + wobble(1))} ${pt(x + 8, y + 11)}`, `hop${local.replay ? ' fresh landing' : ''}`, 7));
  }
  put(
    zone,
    stroke(loop(...centre(player), 9.5 * scale, wobble), `here machine${local.ticked ? ' fresh landing' : ''}`, 4),
    above && label(C, y0 - 9, above, 'note small', 5),
    label(C, y0 + height + 16, below, 'note small', 5),
  );
}

/** The squares a run's player stood on, in order, as far as a tick. */
function walked(ticks, start, until = ticks.length) {
  const path = [start];
  for (const tick of ticks.slice(0, until)) {
    const moved = tick.outcome === 'committed' && tick.transition.changes.player;
    if (moved) path.push(moved.value);
  }
  return path;
}
const distanceReads = (tick, cells = ROOM.cells) => new Set((tick?.reads ?? []).filter(entry => entry.bank === 'distance').map(entry => entry.address % cells));
const afterPush = (crate, target, started, distance, player) =>
  crate === target ? 'on target' : started !== crate ? 'pushed' : distance[player] === 0 ? 'behind the crate' : distance[player] === room.blocked ? 'no way known' : `${distance[player]} to go`;

/** One crate, one field: the room of the playground's introduction to Sokoban. */
function crates(zone, place, view, ctx, wobble, local) {
  const { player, crate } = view.snapshot.registers;
  const { distance } = view.snapshot.ram;
  const start = place.initial.registers;
  drawRoom(zone, ctx, wobble, local, {
    distance,
    player,
    crates: [crate],
    targets: [room.target],
    legs: [walked(view.ticks, start.player, view.tick)],
    lost: view.original && walked(view.original.ticks, start.player),
    reads: distanceReads(view.selected),
    guesses: ['north', 'east', 'south', 'west'].map(bank => view.snapshot.ram[bank][player]),
    below: afterPush(crate, room.target, start.crate, distance, player),
  });
}

/** Any crates, and a board per push: the room shows the board the machine is on, and which board that is. */
function boards(zone, place, view, ctx, wobble, local) {
  const { at, board } = view.snapshot.registers;
  const { crates: here, which, pushNorth, pushEast, pushSouth, pushWest } = view.snapshot.ram;
  const cells = ROOM.cells;
  // Each push ends one walk and starts the next, from the square the crate left.
  const legs = [[place.initial.registers.at % cells]];
  for (const tick of view.ticks.slice(0, view.tick)) {
    const moved = tick.outcome === 'committed' && tick.transition.changes.at;
    if (!moved) continue;
    legs.at(-1).push(moved.value % cells);
    if (tick.instruction === 'push') legs.push([moved.value % cells]);
  }
  const home = here.filter(crate => place.targets.includes(crate)).length;
  // Which crate this board pushes and where to, read from the board as push reads it. A run that has ended has no push left.
  const over = view.tick === view.ticks.length && view.status === 'halt';
  const job = over ? undefined : here[which[board]];
  const to = over ? undefined : job - room.columns * pushNorth[board] + pushEast[board] + room.columns * pushSouth[board] - pushWest[board];
  // In a held run a crate can stand where its board did not expect it, and its push would leave the room: then no arrow is drawn.
  const pushTo = to !== undefined && sideBySide(ROOM, job, to) ? to : undefined;
  drawRoom(zone, ctx, wobble, local, {
    quiet: true,
    funnel: place.draw === 'funnel',
    job,
    pushTo,
    distance: view.snapshot.ram.distance.slice(board * cells, (board + 1) * cells),
    player: at % cells,
    crates: here,
    targets: place.targets,
    legs,
    reads: distanceReads(view.selected),
    above: `board ${board + 1} of ${place.boards}`,
    below: `${home} / ${here.length} on target`,
  });
}

/** A small room whose field is made by gates: squares that say ? are not reached yet, and each tick one square makes its neighbour an offer. */
function field(zone, place, view, ctx, wobble, local) {
  const grid = gridOf(place.grid);
  const { player, crate } = view.snapshot.registers;
  const { distance } = view.snapshot.ram;
  const start = place.initial.registers;
  const tick = view.selected;
  const relaxing = !tick || tick.instruction === 'relax' || tick.instruction === 'again';
  const read = id => tick?.reads.find(entry => entry.id === id)?.value;
  const pass = 1 + view.ticks.slice(0, view.tick).filter(entry => entry.instruction === 'again').length - (tick?.instruction === 'again' ? 1 : 0);
  const unreached = distance.filter((value, at) => value === room.blocked && at !== crate).length;
  drawRoom(zone, ctx, wobble, local, {
    grid,
    unknown: true,
    // The square the crate started on was never part of the field. Once the crate has left it, it says nothing.
    never: start.crate,
    distance,
    player,
    crates: [crate],
    targets: [place.target],
    legs: [walked(view.ticks, start.player, view.tick)],
    lost: view.original && walked(view.original.ticks, start.player),
    reads: distanceReads(tick, grid.cells),
    offer: tick?.instruction === 'relax' ? [read('from'), read('to')] : undefined,
    taken: tick?.outcome === 'committed' && tick.transition.writes.some(write => write.bank === 'distance'),
    above: relaxing ? `pass ${pass}` : undefined,
    below: relaxing ? (unreached ? `${unreached} still ?` : 'every square reached') : afterPush(crate, place.target, start.crate, distance, player),
  });
}

export const inners = { colors, roads, crates, boards, field };
