// The circle: time on the outer band, the tick's gates on the ring inside it, the machine's memory in the middle.
// Each of the three has its own shape: ticks are numerals in a window, gates are diamonds, cells are loops.
// Beside it, the words and numbers of the moment: the picked gate, the two runs, and the memory.
import { hinge, terms } from './hinge.mjs';
import { arrowVia, box, el, label, loop, polar, press, pt, stroke, svg, wobbler } from './ink.mjs';
import { inners } from './labs.mjs';
import { changesOf, endings, equationOf, instructionName } from './model.mjs';
import { beatsOf, curve, glide, spin, sweep } from './motion.mjs';

const C = 180;
const BAND = 160;
const RING = 121;
const CELLS = 64;

const hopOf = tick => {
  const read = tick.reads.find(entry => entry.bank === 'pointers');
  return read && tick.outcome === 'committed' ? [read.address, read.value] : undefined;
};
const hopKey = ([from, to]) => `${from}>${to}`;
const isHeld = (view, id) => view.clamp?.tick === view.tick && view.clamp.instruction === view.selected.instruction && view.clamp.signal === id;
const seat = (x, y, css, key) => svg('g', { class: css, transform: `translate(${pt(x, y)})`, 'data-key': key });
const arc = (radius, from, to, sweep = 1) =>
  `M${pt(...polar(C, C, radius, from))} A${radius} ${radius} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${sweep} ${pt(...polar(C, C, radius, to))}`;
const cross = (x, y, size) => `M${pt(x - size, y - size)} L${pt(x + size, y + size)} M${pt(x + size, y - size)} L${pt(x - size, y + size)}`;

/** A hand-drawn diamond: the shape of a gate. */
function diamond(radius, wobble) {
  const corner = (dx, dy) => pt(dx * radius + wobble(0.8), dy * radius + wobble(0.8));
  return `M${corner(0, -1)} L${corner(1, 0)} L${corner(0, 1)} L${corner(-1, 0)} L${corner(0.04, -1.04)}`;
}

/** What makes a drawn mark pressable: a wide invisible target and a dotted halo, which pulses when the tutorial asks for it. */
function pressable(mark, ctx, key, name, radius, handler) {
  mark.prepend(svg('circle', { class: 'hit', r: radius }), svg('circle', { class: `halo${ctx.asked(key) ? ' asked' : ''}`, r: Math.max(0, radius - 2) }));
  return press(mark, name, handler);
}

/** The outer band is time: one numeral per tick, a window on the tick being looked at, and how the run ends. */
function band(zone, view, ctx, wobble, local, place) {
  const total = view.ticks.length;
  // A run of more than about sixty ticks keeps 13° between its last tick and tick 0, which is what the mark of how it ends needs.
  const stepOf = count => Math.min(45, 360 / (count + 2.4), 347 / count);
  const step = stepOf(total);
  // Where the last drawing stood: its tick, when the band is spaced as it was, and how many ticks its run had.
  const from = local.from;
  const before = from?.ticks.length;
  const was = from && stepOf(before) === step ? from.tick : undefined;
  const every = step >= 14 ? 1 : Math.ceil(14 / step);
  // Leave space between hit areas, even when adjacent marks are only a few degrees apart.
  const radius = Math.min(16, 0.95 * BAND * Math.sin((step * Math.PI) / 360));
  const angle = index => -90 + index * step;
  // Ink along the edge for the ticks already run. It is drawn as far as it ever reached, and its dash offset shows the part that counts now.
  const reach = Math.max(view.tick, was ?? 0);
  if (reach > 0) {
    const hidden = tick => (tick ? 1 - tick / reach : 1.01);
    const elapsed = svg('path', { class: 'elapsed', pathLength: 1, d: arc(171, angle(0), angle(reach)), style: `stroke-dasharray:1 2;stroke-dashoffset:${hidden(view.tick)}` });
    zone.append(elapsed);
    if (was !== undefined) local.later.push(() => sweep(elapsed, hidden(was), hidden(view.tick)));
  }
  // A hold that shortens the run sheds the ticks it lost: they are drawn once more where they stood, and fall off the band.
  if (local.heldNow && before > total && before - total <= 12) {
    for (let index = total + 1; index <= before; index++) {
      const turn = -90 + index * stepOf(before);
      const [dx, dy] = polar(0, 0, 15, turn);
      const ghost = seat(...polar(C, C, BAND, turn), 'ghost-tick');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.append(svg('text', { y: 5, 'text-anchor': 'middle', class: 'numeral', style: `--dx:${dx.toFixed(1)}px;--dy:${dy.toFixed(1)}px;--order:${index - total - 1}`, text: index }));
      zone.append(ghost);
    }
  }
  for (let index = 0; index <= total; index++) {
    const now = index === view.tick;
    const key = `tick-${index}`;
    // Released, the ticks the hold had cost come back one after another.
    const back = local.released && index > before;
    const mark = seat(...polar(C, C, BAND, angle(index)), `tick-mark${now ? ' now' : index < view.tick ? ' past' : ''}${back ? ' returned' : ''}`, key);
    if (back) mark.style.setProperty('--order', Math.min(index - before - 1, 12));
    // A tick the tutorial asks for is written out and given room to be pressed, however close together the ticks are.
    const asked = ctx.asked(key);
    // A numbered tick that would be written over the tick being looked at gives up its numeral: a digit is 7.2 wide, a degree 2.8.
    const clear = Math.abs(index - view.tick) * step * 2.8 >= 7.2 * String(Math.max(index, view.tick)).length + 2;
    mark.append(
      now || asked || (index % every === 0 && clear)
        ? svg('text', { y: 5, 'text-anchor': 'middle', class: 'numeral', text: index })
        : svg('circle', { class: 'pip', r: 1.2 }),
    );
    if (ctx.can(key)) pressable(mark, ctx, key, `Tick ${index}`, asked ? Math.max(radius, 12) : radius, () => ctx.setTick(index));
    zone.append(mark);
  }
  // A run in parts, such as a board per push, has its band cut between the parts, and the part being played is inked
  // along the band's inner edge. A tick shows the state after it. So a tick that `opens` a part, as a push shows the board
  // it turned to, has the cut before it; a tick that closes one, as the end of a pass, has the cut after it.
  if (place.parts) {
    const { by, opens } = place.parts;
    const turns = view.ticks.filter(tick => tick.instruction === by && tick.tick < total).map(tick => tick.tick);
    const edge = tick => (tick === 0 ? angle(0) : tick === total ? angle(total) : angle(tick) + (opens ? -step / 2 : step / 2));
    for (const turn of turns) {
      zone.append(svg('path', { class: 'part-cut', d: `M${pt(...polar(C, C, 150.5, edge(turn)))} L${pt(...polar(C, C, 169.5, edge(turn)))}` }));
    }
    const from = turns.findLast(turn => (opens ? turn <= view.tick : turn < view.tick)) ?? 0;
    const to = turns.find(turn => (opens ? turn > view.tick : turn >= view.tick)) ?? total;
    if (view.tick < total) zone.append(svg('path', { class: 'part-now', d: arc(149, edge(from), edge(to)) }));
  }
  // The window: two short strokes across the band, either side of the tick being looked at.
  // It slides round the band from the tick it was on. On a first drawing it has nowhere to slide from, so it is drawn in.
  const slides = was !== undefined && was !== view.tick;
  const halfWindow = Math.min(4.4, step / 2);
  const frame = svg('g', { class: 'window' });
  for (const side of [-1, 1]) {
    const at = angle(view.tick) + side * halfWindow;
    frame.append(stroke(`M${pt(...polar(C, C, 151, at))} L${pt(...polar(C, C, 169, at + wobble(0.5)))}`, from ? 'on' : 'on fresh'));
  }
  zone.append(frame);
  if (slides) local.later.push(() => spin(frame, (was - view.tick) * step));
  // How the run ends, just past its last tick: a square for a halt, a wall for the budget, a cross for a failed tick.
  // It never goes past the middle of what is left of the band before tick 0 comes round again.
  const end = angle(total) + Math.min(Math.max(10, Math.min(step * 0.55, 15)), (360 - total * step) / 2);
  const [x, y] = polar(C, C, BAND, end);
  const reached = view.tick === total ? ' reached' : '';
  if (view.status === 'halt') zone.append(stroke(box(x - 4.5, y - 4.5, 9, 9, wobble, 0.5), `end halt${reached}`));
  else if (view.status === 'budget') {
    for (const shift of [0, 2.2]) {
      zone.append(stroke(`M${pt(...polar(C, C, 149, end + shift))} L${pt(...polar(C, C, 171, end + shift))}`, `end wall${reached}`));
    }
  } else zone.append(stroke(cross(x, y, 4.5), `end${reached}`));
  zone.append(label(27, 23, 'ticks', 'note'), svg('path', { class: 'faint-ink', d: arrowVia([36, 31], [47, 39], [56, 55], 6) }));
}

/** Two arrows in the bottom corners walk the ticks. Step is the main action, so it is the larger. */
function steppers(figure, view, ctx) {
  const total = view.ticks.length;
  const make = (key, x, by, name, word, d, size) => {
    if (!ctx.can(key)) return;
    const able = view.tick + by >= 0 && view.tick + by <= total;
    const arrow = seat(x, 322, `stepper ${key}${able ? '' : ' spent'}`, name);
    arrow.append(svg('path', { d, transform: `scale(${size})` }), svg('text', { y: 14 + 13 * size, 'text-anchor': 'middle', class: 'note', text: word }));
    if (able) pressable(arrow, ctx, key, name, 12 + 9 * size, () => ctx.setTick(view.tick + by));
    else arrow.setAttribute('aria-hidden', 'true');
    figure.append(arrow);
  };
  make('back', 31, -1, 'Back one tick', 'back', 'M12 .6C5 .1 -3 .5 -10 .1M-4 -5.4L-10.4 .1L-3.8 5.6', 1);
  make('step', 325, 1, 'Forward one tick', 'step', 'M-12 0C-5 .5 3 -.2 10 .3M4 -5.4L10.5 .3L4.2 5.6', 1.45);
}

/** The ring holds the gates that ran on this tick, in order, each a diamond showing its output, with its name written along the ring. */
function ring(zone, view, ctx, wobble, local) {
  const gates = view.selected?.gates ?? [];
  if (!gates.length) {
    zone.append(label(C, C - RING + 6, view.selected ? 'no gate ran' : 'gates appear here', 'note'));
    return;
  }
  const span = 360 / gates.length;
  const angle = index => -90 + span / 2 + index * span;
  // In the tutorial a gate is only marked as picked once the reader, or the sentence, has picked it.
  const picked = ctx.tutorial && !ctx.picked ? -1 : gates.findIndex(gate => gate.id === view.gate?.id);
  // What feeds the picked gate arrives along the ring, in the order the gates ran.
  for (const term of picked < 0 ? [] : view.gate.terms) {
    const from = gates.findIndex(gate => gate.id === term.from);
    if (from < 0 || from >= picked) continue;
    const to = angle(picked) - 11;
    const [x2, y2] = polar(C, C, 143, to);
    const head = turn => pt(...polar(x2, y2, 6, to - 90 + turn));
    zone.append(svg('path', { class: 'wire', d: `${arc(143, angle(from) + 9, to)} M${head(-28)} L${pt(x2, y2)} L${head(28)}` }));
  }
  // A tick with many gates draws them smaller, so that each still has room for its name.
  const size = gates.length <= 7 ? 17 : gates.length === 8 ? 15 : 13.5;
  const foot = (26 * size) / 17;
  const room = Math.floor((((span - foot) * Math.PI) / 180) * RING / 5.5);
  gates.forEach((gate, index) => {
    const held = isHeld(view, gate.id);
    const on = gate.output > 0;
    const key = `gate-${gate.id}`;
    const mark = seat(...polar(C, C, RING, angle(index)), `gate-mark${index === picked ? ' picked' : ''}${size < 17 ? ' small' : ''}${String(gate.output).length > 2 ? ' wide' : ''}`, key);
    mark.style.setProperty('--order', index);
    // Held just now: what the gate computed spills out of the diamond before the 0 it was given is written in.
    const spills = held && local.heldNow && gate.activation !== gate.output;
    mark.append(stroke(diamond(size, wobble), on ? 'on seen' : 'plan', index), label(0, size < 17 ? 4.5 : 5.5, gate.output, `${on ? '' : 'off'}${spills ? ' given' : ''}`.trim(), index));
    if (spills) mark.append(svg('text', { x: 0, y: 5.5, 'text-anchor': 'middle', class: 'spilled', 'aria-hidden': 'true', text: gate.activation }));
    if (index === picked) mark.append(stroke(diamond(size + 5.5, wobble), 'here', index));
    // A held gate is boxed in: the square is the seal.
    if (held) mark.append(stroke(box(-size - 6, -size - 6, 2 * size + 12, 2 * size + 12, wobble), local.heldNow || !local.from ? 'on fresh' : 'on'));
    const name = `${gate.id}, output ${gate.output}${held ? ', held at 0' : ''}`;
    // Pressing a gate picks it. Pressing the picked gate holds it at zero, and pressing it again releases it.
    const again = ctx.tutorial ? ctx.picked === gate.id : index === picked;
    if (again && ctx.can('hold')) {
      pressable(mark, ctx, 'hold', name, size + 7, () => ctx.setClamp(held ? undefined : { tick: view.tick, instruction: view.selected.instruction, signal: gate.id }));
      mark.setAttribute('aria-pressed', String(held));
    } else if (!again && ctx.can(key)) pressable(mark, ctx, key, name, size + 7, () => ctx.setGate(gate.id));
    else mark.setAttribute('aria-label', name);
    zone.append(mark);
    if (room < 4) return;
    // The name runs along the ring after its diamond. Under the circle it is written the other way, so it never reads upside down.
    const text = gate.id.length > room ? `${gate.id.slice(0, room - 1)}…` : gate.id;
    const [from, to] = [angle(index) + foot / 2, angle(index) + span - foot / 2];
    const under = Math.sin((((from + to) / 2) * Math.PI) / 180) > 0.15;
    const id = `gate-name-${index}`;
    zone.append(
      svg('path', { id, class: 'name-path', d: under ? arc(RING + 3.5, to, from, 0) : arc(RING - 3.5, from, to) }),
      svg(
        'text',
        { class: `gate-label${index === picked ? ' picked' : ''}`, 'aria-hidden': 'true', style: `--order:${index}` },
        svg('textPath', { href: `#${id}`, startOffset: under ? '100%' : '0%', 'text-anchor': under ? 'end' : 'start', text }),
      ),
    );
  });
}

/** What the run has done to the pointer bank by the tick being shown. */
function pointerProgress(place, view, replay) {
  const cells = place.initial.ram.pointers;
  const start = place.initial.registers.position;
  const route = [];
  const onRoute = new Set(start < cells.length ? [start] : []);
  for (let at = start; at < cells.length && at !== 0; ) {
    const next = cells[at];
    if (next >= cells.length) break;
    route.push([at, next]);
    if (onRoute.has(next)) break;
    onRoute.add(next);
    at = next;
  }
  const taken = new Map();
  const visited = new Set();
  for (const tick of view.ticks.slice(0, view.tick)) {
    const hop = hopOf(tick);
    if (!hop) continue;
    taken.set(hopKey(hop), tick.tick);
    visited.add(hop[0]);
  }
  const replayed = new Set(view.ticks.map(hopOf).filter(Boolean).map(hopKey));
  const lost = new Set((view.original?.ticks ?? []).map(hopOf).filter(Boolean).map(hopKey).filter(key => !replayed.has(key)));
  const hopClass = hop => {
    const tick = taken.get(hopKey(hop));
    return tick ? (tick === view.tick && replay ? 'hop fresh landing' : 'hop') : lost.has(hopKey(hop)) ? 'lost' : 'plan';
  };
  return { cells, start, route, onRoute, visited, hopClass, here: view.snapshot.registers.position, failed: view.selected?.outcome === 'invalid' };
}

/** A curved arrow between two cells of the bank, stopping short of both. */
function chord([x1, y1], [x2, y2], wobble) {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const bend = [(x1 + x2) / 2 - uy * 5 + wobble(2), (y1 + y2) / 2 + ux * 5 + wobble(2)];
  return { d: arrowVia([x1 + ux * 18, y1 + uy * 18], bend, [x2 - ux * 20, y2 - uy * 20], 7), bend };
}

/** The pointer bank as a ring of cells. Hops are chords, so a chase draws a star. Cell 0, the stop, is a square. */
function pointerInner(zone, place, view, ctx, wobble, local) {
  const { cells, start, route, onRoute, visited, hopClass, here, failed } = pointerProgress(place, view, local.replay);
  const turn = index => -90 + (index * 360) / cells.length;
  const at = index => polar(C, C, CELLS, turn(index));
  // A pointer that was different in the machine this one was made from: the old arrow, crossed out.
  for (const [cell, old] of Object.entries(place.was ?? {})) {
    const { d, bend } = chord(at(Number(cell)), at(old), wobble);
    zone.append(stroke(d, 'plan', 1), stroke(cross(bend[0], bend[1], 5), 'on', 1.5));
  }
  let order = 2;
  for (const hop of route) {
    zone.append(stroke(chord(at(hop[0]), at(hop[1]), wobble).d, hopClass(hop), order));
    order += 2;
  }
  const read = view.selected?.reads.find(entry => entry.bank === 'pointers');
  cells.forEach((value, index) => {
    const key = `cell-${index}`;
    const mark = seat(...at(index), 'cell-mark', key);
    const css = visited.has(index) ? 'on seen' : onRoute.has(index) ? 'on' : 'faint';
    mark.append(
      stroke(index === 0 ? box(-13, -13, 26, 26, wobble) : loop(0, 0, 14, wobble), css, index * 0.4),
      label(0, 6, index, onRoute.has(index) ? '' : 'off', index * 0.4),
    );
    // The cell that this tick read flashes a dashed ring before the hop lands.
    if (read?.address === index) mark.append(svg('circle', { class: 'read-ring', r: 18 }));
    if (ctx.can('cell')) pressable(mark, ctx, 'cell', `Cell ${index}`, 20, () => ctx.pressCell(index));
    zone.append(mark);
    // Beside each cell, what it holds: the cell it points to. Cell 0 holds nothing to follow.
    const [x, y] = polar(C, C, CELLS + 29, turn(index));
    zone.append(
      index === 0
        ? svg('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'note small', text: 'stop' })
        : svg('text', { x, y: y + 3.5, 'text-anchor': 'middle', class: `holds${index === here ? ' now' : ''}`, text: `→${value}` }),
    );
  });
  if (start >= cells.length) {
    zone.append(svg('circle', { cx: C, cy: C, r: 15, class: 'ghost' }), label(C, C + 6, start, 'off', 1), label(C, C - 24, `no cell ${start}`, 'note', 2));
    if (failed) zone.append(stroke(cross(C, C, 11.5), local.replay ? 'hop fresh' : 'hop', 3));
  } else if (!failed) {
    // The machine's ring travels from the cell it stood on. One tick forward, it follows the hop as the hop is drawn.
    const was = local.from?.snapshot.registers.position;
    const travels = was !== undefined && was !== here && was < cells.length;
    const machine = stroke(loop(...at(here), 19, wobble), local.from ? 'here machine' : 'here machine fresh landing', order);
    zone.append(machine);
    if (travels && local.ticked) {
      const [[x1, y1], [x2, y2]] = [at(was), at(here)];
      const length = Math.hypot(x2 - x1, y2 - y1) || 1;
      const bend = [(x1 + x2) / 2 - ((y2 - y1) / length) * 5, (y1 + y2) / 2 + ((x2 - x1) / length) * 5];
      local.later.push(() => glide(machine, curve([x1, y1], bend, [x2, y2]), { delay: local.beats.land, duration: 460 }));
    } else if (travels) local.later.push(() => glide(machine, [at(was), at(here)], { duration: 320 }));
  }
}

function relaxInner(zone, place, view, wobble, local) {
  // What the tick drew is drawn in when the tick is played, not each time the page is redrawn around it.
  const fresh = local.replay ? ' fresh' : '';
  const { node, candidate, source } = place.initial.registers;
  const done = view.selected?.outcome === 'committed';
  const wrote = done && view.selected.transition.writes.some(write => write.bank === 'distance');
  const cameFrom = view.snapshot.ram.predecessor[node];
  // Once the reference is brought in, what it expected is pencilled beside what the machine wrote.
  const should = view.expected?.writes.find(write => write.bank === 'predecessor' && write.address === node);
  const y = C - 14;
  zone.append(
    stroke(loop(C - 50, y, 15, wobble), done ? 'on seen' : 'on', 2),
    label(C - 50, y + 6, source, '', 2),
    stroke(loop(C + 50, y, 15, wobble), 'on', 2.5),
    label(C + 50, y + 6, node, '', 2.5),
    stroke(arrowVia([C - 31, y - 1], [C, y - 7], [C + 29, y], 7), done ? `hop${fresh} landing` : 'plan', 4),
    label(C, y - 26, `candidate ${candidate}`, 'note', 4),
    label(C - 34, C + 34, 'distance', 'note', 5),
    label(C + 16, C + 34, place.initial.ram.distance[node], wrote ? 'off' : '', 5),
    label(C - 46, C + 62, 'came from', 'note', 5),
    label(C + 14, C + 62, cameFrom, '', 5),
  );
  if (wrote) zone.append(stroke(`M${pt(C + 4, C + 31)} L${pt(C + 29, C + 26)}`, `hop${fresh}`, 6), label(C + 44, C + 34, view.snapshot.ram.distance[node], '', 6));
  if (should && should.value !== cameFrom) {
    // The reference's ring is drawn in when the reference is brought in.
    zone.append(stroke(loop(C + 14, C + 56, 11, wobble), local.replay || !local.from.expected ? 'hop fresh' : 'hop', 7), label(C + 58, C + 62, `not ${should.value}`, 'note', 8));
  }
  if (done) zone.append(stroke(loop(C + 50, y, 20, wobble), `here${fresh} landing`, 7));
}

/** Any machine gets a picture: its first small bank as a ring of cells, each showing what it holds. */
function bankInner(zone, view, wobble) {
  const tick = view.selected;
  const [bank, values] = Object.entries(view.snapshot.ram).find(([, cells]) => cells.length > 1 && cells.length <= 12) ?? [];
  const instruction = tick ? tick.instruction : instructionName(view.snapshot.instruction);
  const then = tick ? `then ${tick.outcome === 'committed' ? instructionName(tick.transition.next) : 'nothing'}` : 'not started';
  if (!bank) {
    zone.append(label(C, C - 2, instruction, '', 1), label(C, C + 24, then, 'note', 2));
    return;
  }
  const writes = tick?.outcome === 'committed' ? tick.transition.writes : [];
  values.forEach((value, index) => {
    const turn = -90 + (index * 360) / values.length;
    const [x, y] = polar(C, C, CELLS + 4, turn);
    const written = writes.some(write => write.bank === bank && write.address === index);
    const read = tick?.reads.some(entry => entry.bank === bank && entry.address === index);
    zone.append(stroke(loop(x, y, 13, wobble), written ? 'on seen' : read ? 'on' : 'faint', index * 0.4), label(x, y + 5.5, value, written || read ? '' : 'off', index * 0.4));
    const [ax, ay] = polar(C, C, CELLS + 26, turn);
    zone.append(svg('text', { x: ax, y: ay + 3.5, 'text-anchor': 'middle', class: 'holds', text: index }));
  });
  zone.append(label(C, C - 4, bank, 'note', 1), label(C, C + 16, instruction, '', 1), label(C, C + 34, then, 'note small', 2));
}

/** The original run above the held one: a mark per tick, and how each ends. */
function runs(view) {
  const most = Math.max(view.original.ticks.length, view.ticks.length);
  // A long run is drawn as pips close together, so that two runs of fifty ticks still fit one line.
  const gap = Math.min(26, 208 / most);
  const row = (name, ticks, status, y, css) => {
    const parts = [svg('text', { x: 0, y: y + 5, class: 'note', text: name })];
    ticks.forEach((tick, index) => {
      const x = 78 + index * gap;
      if (gap < 20) {
        parts.push(svg('circle', { class: `${css} pip-run`, cx: x, cy: y, r: Math.min(2.2, gap * 0.32) }));
        return;
      }
      if (index) parts.push(svg('path', { class: css, d: `M${x - 18} ${y} L${x - 8} ${y}` }));
      parts.push(svg('circle', { class: css, cx: x, cy: y, r: 7 }), svg('text', { x, y: y + 3.5, 'text-anchor': 'middle', class: 'numeral', text: tick.tick }));
    });
    const x = 78 + ticks.length * gap + (gap < 20 ? 14 : 0);
    parts.push(
      svg('path', { class: css, d: `M${x - 18} ${y} L${x - 8} ${y}` }),
      status === 'halt'
        ? svg('rect', { class: `${css} filled`, x: x - 5, y: y - 5, width: 10, height: 10 })
        : status === 'budget'
          ? svg('path', { class: `${css} wall`, d: `M${x - 3} ${y - 8}V${y + 8}M${x} ${y - 8}V${y + 8}` })
          : svg('path', { class: css, d: cross(x, y, 4.5) }),
      svg('text', { x: x + 12, y: y + 4, class: 'axis', text: endings[status] }),
    );
    return parts;
  };
  const summary = `The original run has ${view.original.ticks.length} ticks and ${endings[view.original.status]}. The held run has ${view.ticks.length} and ${endings[view.status]}.`;
  return svg(
    'svg',
    { viewBox: `0 0 ${Math.max(250, 170 + (gap < 20 ? 14 : 0) + most * gap)} 52`, class: 'ink runs', role: 'img', 'aria-label': summary },
    row('original', view.original.ticks, view.original.status, 12, 'plan'),
    row('held', view.ticks, view.status, 40, 'on'),
  );
}

function readingOf(gate, held) {
  return held
    ? `Held: the gate computed ${gate.activation}, the machine was given 0.`
    : gate.sum > 0
      ? `${gate.sum} is above zero, so it passes through.`
      : `${gate.sum} is not above zero, so the output is 0.`;
}

function endNote(view) {
  if (!view.ended || !view.tick) return '';
  if (view.ended === 'halt' && view.original && (view.original.status !== 'halt' || view.tick < view.original.ticks.length)) return 'halted by the hold';
  return { halt: 'halted', budget: 'out of ticks', invalid: 'the read failed' }[view.ended];
}

/** The line under a drawing: which instruction ran, where it went, and what it wrote. */
function did(view) {
  const tick = view.selected;
  if (!tick) return el('p', { class: 'did' }, el('span', { class: 'quiet', text: `before the first tick · next: ${instructionName(view.snapshot.instruction)}` }));
  if (tick.outcome === 'invalid') return el('p', { class: 'did' }, el('b', { text: `${tick.instruction} failed` }), el('span', { class: 'quiet', text: 'nothing written' }));
  const changes = changesOf(tick);
  return el(
    'p',
    { class: 'did' },
    el('b', { text: `${tick.instruction} → ${instructionName(tick.transition.next)}` }),
    changes.map(text => el('span', { class: 'change', text })),
    !changes.length && el('span', { class: 'quiet', text: 'nothing changed' }),
    view.ended && el('span', { class: 'ended', text: endNote(view) }),
  );
}

/** One row of a RAM bank. A long bank shows its first 16 cells and a way to see the rest. */
function cells(name, bank, values, tick, expected, more) {
  const writes = tick?.outcome === 'committed' ? tick.transition.writes : [];
  const open = more?.expanded.has(bank);
  const shown = open || !more ? values : values.slice(0, 16);
  return el(
    'ol',
    { class: 'cells', 'aria-label': name },
    shown.map((value, address) => {
      // What the cell held before the tick wrote to it, so the write can be seen to replace it.
      const written = writes.findLast(write => write.bank === bank && write.address === address);
      const read = tick?.reads.some(entry => entry.bank === bank && entry.address === address);
      // Where the reference expected another value, that value is pencilled above the cell.
      const should = expected?.writes.find(write => write.bank === bank && write.address === address && write.value !== value);
      return el(
        'li',
        { 'data-address': address, 'data-expected': should?.value, title: should && `The reference expected ${should.value}` },
        el('span', { class: `cell${written ? ' written' : read ? ' read' : ''}`, 'data-before': written?.before, text: value }),
      );
    }),
    more &&
      values.length > 16 &&
      el(
        'li',
        {},
        el('button', { class: 'more', type: 'button', 'data-key': `more-${bank}`, 'aria-expanded': String(open), onclick: () => more.toggle(bank) }, open ? 'first 16' : `all ${values.length} cells`),
      ),
  );
}

/**
 * Registers and RAM after the tick. A tutorial sentence narrows them to the ones it is about,
 * and can set the original run above the held one.
 */
function memory(view, { banks, registers, both }, more) {
  const changed = view.selected?.outcome === 'committed' ? view.selected.transition.changes : {};
  const named = [['next', instructionName(view.snapshot.instruction)], ...Object.entries(view.snapshot.registers).map(([name, value]) => [name, value, changed[name]])];
  const shown = named.filter(([name]) => !registers || registers.includes(name));
  const twice = both && view.originalSnapshot;
  const wrong = view.expected && Object.entries(view.snapshot.ram).some(([bank, values]) => view.expected.writes.some(write => write.bank === bank && values[write.address] !== write.value));
  return el(
    'div',
    { class: 'memory' },
    shown.length > 0 &&
      el(
        'dl',
        { class: 'registers' },
        shown.map(([name, value, written]) =>
          el('div', {}, el('dt', { text: name }), el('dd', {}, el('span', { class: `cell${written ? ' written' : ''}${name === 'next' ? ' wide' : ''}`, 'data-before': written?.before, text: value }))),
        ),
      ),
    Object.entries(view.snapshot.ram)
      .filter(([bank]) => !banks || banks.includes(bank))
      .map(([bank, values]) =>
        twice
          ? el(
              'div',
              { class: 'bank twice' },
              el('span', { class: 'bank-name', text: bank }),
              el('span', { class: 'row-name', text: 'original' }),
              cells(`${bank}, original run`, bank, view.originalSnapshot.ram[bank], view.original.ticks[view.tick - 1]),
              el('span', { class: 'row-name', text: 'held' }),
              cells(`${bank}, held run`, bank, values, view.selected),
            )
          : el('div', { class: 'bank' }, el('span', { class: 'bank-name', text: bank }), cells(bank, bank, values, view.selected, view.expected, more)),
      ),
    el(
      'p',
      { class: 'legend quiet' },
      el('span', {}, el('span', { class: 'cell written' }), 'written this tick'),
      el('span', {}, el('span', { class: 'cell read' }), 'read this tick'),
      wrong && el('span', {}, el('span', { class: 'pencilled', text: '2' }), 'what the reference expected'),
    ),
  );
}

/** The picked gate: its equation, what it adds up, the bend it sits on, and, when it is held, the two runs. */
function gatePage(view, ctx, free) {
  const gate = view.gate;
  if (!gate) return [el('p', { class: 'quiet', text: view.selected ? 'No gate ran on this tick.' : 'Step once: the gates of that tick land on the ring.' })];
  const held = isHeld(view, gate.id);
  const decides = view.selected.branch?.signal === gate.id ? ' It picks the branch.' : '';
  return [
    el('p', { class: 'eq' }, el('span', { class: 'gate-name', text: gate.id }), ` ${equationOf(gate)}`),
    el('p', { class: 'quiet verdict', text: readingOf(gate, held) + decides }),
    el('div', { class: 'gate-detail' }, terms(gate), hinge(gate, held)),
    free &&
      el(
        'button',
        {
          class: 'hold',
          type: 'button',
          'data-key': 'hold-button',
          'aria-pressed': String(held),
          onclick: () => ctx.setClamp(held ? undefined : { tick: view.tick, instruction: view.selected.instruction, signal: gate.id }),
        },
        el('span', { class: 'tickbox', 'aria-hidden': 'true', text: held ? '×' : '' }),
        el('span', { text: held ? `${gate.id} is held at 0 · release` : `hold ${gate.id} at 0 and replay` }),
      ),
    free && view.original && runs(view),
  ];
}

function render(place, view, ctx, local) {
  const free = !ctx.tutorial;
  const wobble = wobbler(place.name.length * 97 + 11);
  const zone = name => svg('g', { class: `zone ${name}` });
  const [outer, between, middle] = [zone('band'), zone('ring'), zone('middle')];
  outer.append(stroke(loop(C, C, 171, wobble), 'band', 0), stroke(loop(C, C, 149, wobble), 'band', 0.5));
  middle.append(stroke(loop(C, C, 97, wobble), 'faint', 1));
  if (place.kind === 'pointer') pointerInner(middle, place, view, ctx, wobble, local);
  else if (place.kind === 'relax') relaxInner(middle, place, view, wobble, local);
  else if (inners[place.kind]) inners[place.kind](middle, place, view, ctx, wobble, local);
  else bankInner(middle, view, wobble);
  ring(between, view, ctx, wobble, local);
  band(outer, view, ctx, wobble, local, place);
  const figure = svg(
    'svg',
    {
      viewBox: '0 0 360 360',
      class: 'ink circle-figure',
      role: 'group',
      'aria-label': `${place.name}: time on the outer band, gates on the ring, memory in the middle.`,
      'data-focus': ctx.focus?.join(' '),
    },
    middle,
    between,
    outer,
  );
  steppers(figure, view, ctx);

  const under = el('div', { class: 'under', 'data-page': local.page });
  if (free) {
    const tab = (page, text) =>
      el('button', { class: 'tab', type: 'button', 'data-key': `page-${page}`, 'aria-pressed': String(local.page === page), onclick: () => local.turn(page) }, el('span', { class: 'long', text: 'the ' }), text);
    under.append(
      el(
        'div',
        { class: 'pager', role: 'group', 'aria-label': 'What to show under the drawing' },
        tab('gate', 'gate'),
        tab('memory', 'memory'),
        // On a narrow screen the way onward shares this row, to leave the page one line shorter.
        ctx.walk &&
          el(
            'button',
            { class: 'nav-link forward walk', type: 'button', 'data-key': 'walk-on', onclick: ctx.walk },
            'walk on',
            svg('svg', { class: 'pencil', viewBox: '0 0 28 16', 'aria-hidden': 'true' }, svg('path', { d: 'M2 8 C10 8.5 18 7.8 25 8.3 M19 2.6 L25.5 8.3 L19.2 13.6' })),
          ),
      ),
      el('div', { class: 'page page-gate' }, gatePage(view, ctx, true)),
      did(view),
      el('div', { class: 'page page-memory' }, memory(view, { banks: place.banks, registers: place.registers }, local.more)),
    );
  } else if (ctx.show === 'gate') under.append(...gatePage(view, ctx, false).filter(Boolean));
  else if (ctx.show === 'runs' && view.original) under.append(runs(view));
  else if (ctx.show === 'memory') under.append(memory(view, ctx, local.more));
  // What just happened is a class on the whole drawing, and the beats of the tick are its timings, so the circle and the page beside it move together.
  const happened = ['ticked', 'heldNow', 'released'].filter(name => local[name]).map(name => ({ heldNow: 'held-now' })[name] ?? name);
  const { lead, beat, land, ink } = local.beats;
  return el('div', { class: ['circle', ...happened].join(' '), style: `--lead:${lead}ms;--beat:${beat}ms;--land:${land}ms;--ink-at:${ink}ms` }, figure, under);
}

export function mount(stage) {
  const expanded = new Set();
  let last;
  let page = 'memory';
  let seen = {};
  // A redraw that follows a press says what happened, and what the drawing was before. Motion starts once the new drawing is on the page.
  // A tick is replayed when it has just run, and on a first drawing; other redraws leave what it drew as it is.
  const draw = (local = { from: seen.view }) => {
    const later = [];
    const beats = beatsOf(last[1].selected?.gates.length ?? 0, last[2].quick);
    const replay = Boolean(local.ticked) || !local.from;
    stage.replaceChildren(render(...last, { more: { expanded, toggle }, page, turn, later, beats, replay, ...local }));
    for (const move of later) move();
  };
  function toggle(bank) {
    if (!expanded.delete(bank)) expanded.add(bank);
    draw();
    stage.querySelector(`[data-key="${CSS.escape(`more-${bank}`)}"]`)?.focus({ preventScroll: true });
  }
  function turn(to) {
    page = to;
    draw();
    stage.querySelector(`[data-key="page-${to}"]`)?.focus({ preventScroll: true });
  }
  return {
    update(place, view, ctx) {
      const clampKey = view.clamp ? `${view.clamp.tick}:${view.clamp.signal}` : '';
      const same = seen.place === place;
      // On a phone the gate and the memory share one place: picking or holding a gate turns to it, stepping turns back.
      if (same && (seen.picked !== ctx.picked || seen.clampKey !== clampKey) && ctx.picked) page = 'gate';
      else if (!same || seen.tick !== view.tick) page = 'memory';
      const from = same && !ctx.arriving ? seen.view : undefined;
      const local = {
        from,
        ticked: Boolean(from) && view.tick === seen.tick + 1,
        heldNow: same && Boolean(clampKey) && seen.clampKey !== clampKey,
        released: Boolean(from) && !clampKey && Boolean(seen.clampKey),
      };
      seen = { place, view, tick: view.tick, picked: ctx.picked, clampKey };
      last = [place, view, ctx];
      draw(local);
    },
  };
}
