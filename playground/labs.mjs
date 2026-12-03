// What sits in the middle of the circle for the three machines after Neurons by Hand:
// a ball and its three channels, a map of stops and roads, and a room with a crate in it.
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
    if (ctx.can(key) && index !== ctx.ball) pressable(mark, ctx, key, `Try ${name}: red ${r}, green ${g}, blue ${b}`, 14, () => ctx.setBall(index));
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
  if (offered) {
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

const SIDE = 20;
const CELLS = room.columns * room.rows;
const [X0, Y0] = [C - (room.columns * SIDE) / 2, C - (room.rows * SIDE) / 2 + 2];
const centre = at => [X0 + (at % room.columns) * SIDE + SIDE / 2, Y0 + Math.floor(at / room.columns) * SIDE + SIDE / 2];
const trail = (path, wobble) => path.map((at, index) => `${index ? 'L' : 'M'}${pt(centre(at)[0] + wobble(0.7), centre(at)[1] + wobble(0.7))}`).join(' ');

/**
 * A room: a square per cell, each holding its distance to 0, the spot behind the next push. Crates are crossed boxes, ticked
 * once they are home; targets are rings; the double ring is the player. `legs` are the walks so far, the last one in ink.
 */
function drawRoom(zone, ctx, wobble, local, { distance, player, crates, targets, legs, lost, reads, guesses = [], above, below }) {
  const [width, height] = [room.columns * SIDE, room.rows * SIDE];
  put(zone, stroke(box(X0, Y0, width, height, wobble, 0.8), 'band', 0));
  for (let column = 1; column < room.columns; column++) put(zone, stroke(line([X0 + column * SIDE, Y0 + 1], [X0 + column * SIDE, Y0 + height - 1], wobble, 0.5), 'faint', 0.5));
  for (let row = 1; row < room.rows; row++) put(zone, stroke(line([X0 + 1, Y0 + row * SIDE], [X0 + width - 1, Y0 + row * SIDE], wobble, 0.5), 'faint', 0.5));
  // A held run is drawn over the one it replaced: the squares the original walked are dashed.
  if (lost?.length > 1) put(zone, stroke(trail(lost, wobble), 'lost', 2));
  legs.forEach((leg, index) => {
    if (leg.length > 1) put(zone, stroke(trail(leg, wobble), index === legs.length - 1 ? 'hop' : 'plan', 3));
  });
  for (let at = 0; at < CELLS; at++) {
    const mark = seat(...centre(at), 'square', `cell-${at}`);
    if (reads.has(at)) put(mark, svg('circle', { class: 'read-ring', r: 8.5 }));
    if (crates.includes(at)) {
      put(mark, stroke(box(-6.5, -6.5, 13, 13, wobble, 0.5), 'on seen', 3), stroke(targets.includes(at) ? 'M-3.4 .4L-.8 3.4L4 -3.6' : cross(0, 0, 4), 'on', 3.5));
    } else if (targets.includes(at)) {
      put(mark, stroke(loop(0, 0, 6, wobble), 'on', 2), svg('circle', { class: 'pip', r: 1.4 }));
    } else if (distance[at] !== room.blocked || at === player) {
      put(mark, svg('text', { y: 3.6, 'text-anchor': 'middle', class: `numeral field${at === player ? ' now' : distance[at] === 0 ? ' goal' : ''}`, text: distance[at] === room.blocked ? '' : distance[at] }));
    }
    if (ctx.can('cell') && guesses.includes(at) && at !== player) pressable(mark, ctx, 'cell', `Square ${at}, ${distance[at]} from the spot`, 10, () => ctx.pressCell(at));
    put(zone, mark);
  }
  put(
    zone,
    stroke(loop(...centre(player), 9.5, wobble), `here machine${local.ticked ? ' fresh landing' : ''}`, 4),
    above && label(C, Y0 - 9, above, 'note small', 5),
    label(C, Y0 + height + 20, below, 'note small', 5),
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
const distanceReads = tick => new Set((tick?.reads ?? []).filter(entry => entry.bank === 'distance').map(entry => entry.address % CELLS));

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
    below: crate === room.target ? 'on target' : start.crate !== crate ? 'pushed' : distance[player] === 0 ? 'behind the crate' : `${distance[player]} to go`,
  });
}

/** Any crates, and a board per push: the room shows the board the machine is on, and which board that is. */
function boards(zone, place, view, ctx, wobble, local) {
  const { at, board } = view.snapshot.registers;
  const here = view.snapshot.ram.crates;
  // Each push ends one walk and starts the next, from the square the crate left.
  const legs = [[place.initial.registers.at % CELLS]];
  for (const tick of view.ticks.slice(0, view.tick)) {
    const moved = tick.outcome === 'committed' && tick.transition.changes.at;
    if (!moved) continue;
    legs.at(-1).push(moved.value % CELLS);
    if (tick.instruction === 'push') legs.push([moved.value % CELLS]);
  }
  const home = here.filter(crate => place.targets.includes(crate)).length;
  drawRoom(zone, ctx, wobble, local, {
    distance: view.snapshot.ram.distance.slice(board * CELLS, (board + 1) * CELLS),
    player: at % CELLS,
    crates: here,
    targets: place.targets,
    legs,
    reads: distanceReads(view.selected),
    above: `board ${board + 1} of ${place.boards}`,
    below: `${home} / ${here.length} on target`,
  });
}

export const inners = { colors, roads, crates, boards };
