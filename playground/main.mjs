import { parseMachine } from 'relu-trace';
import { mountInspector } from './examples/inspector-panel.mjs';
import { examples } from './examples/machines.mjs';

const get = id => document.getElementById(id);
const buttons = new Map();
let unmount;
let lastExampleKey = 'chase';

function serializeExample(key) {
  const { machine, initial, limit } = examples[key];
  return JSON.stringify({ machine, initial, limit }, null, 2);
}

function setPressed(activeKey) {
  for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === activeKey));
}

function showCustomError(message) {
  const node = get('custom-error');
  node.textContent = message;
  node.hidden = !message;
}

// Pencil drawings of an example's starting memory. Each stroke carries its order, so the page draws it in sequence.
const SVG = 'http://www.w3.org/2000/svg';
const point = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;

function svgNode(tag, attrs, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A repeatable wobble, so a drawing looks the same every time it opens. */
function wobbler(seed) {
  let state = seed;
  return (amount = 1) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 2 ** 32 - 0.5) * 2 * amount;
  };
}

function stroke(d, css, order) {
  return svgNode('path', { d, class: css, pathLength: 1, style: `--order:${order}` });
}

function label(x, y, text, css, order) {
  return svgNode('text', { x, y, class: css, style: `--order:${order}` }, text);
}

/** A quick pencil loop: uneven, and it overshoots where it started. */
function loop(x, y, radius, wobble) {
  const turns = [0, 90, 90, 90, 90, 28];
  let angle = -100 + wobble(25);
  let r = radius + wobble(0.9);
  const at = (deg, size) => [x + Math.cos((deg * Math.PI) / 180) * size, y + Math.sin((deg * Math.PI) / 180) * size];
  const tangent = deg => [-Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
  let d = `M${point(...at(angle, r))}`;
  for (const turn of turns.slice(1)) {
    const nextAngle = angle + turn;
    const nextR = radius + wobble(0.9);
    const reach = (4 / 3) * Math.tan((turn * Math.PI) / 720) * radius;
    const [x1, y1] = at(angle, r);
    const [x2, y2] = at(nextAngle, nextR);
    const [t1x, t1y] = tangent(angle);
    const [t2x, t2y] = tangent(nextAngle);
    d += ` C${point(x1 + t1x * reach, y1 + t1y * reach)} ${point(x2 - t2x * reach, y2 - t2y * reach)} ${point(x2, y2)}`;
    angle = nextAngle;
    r = nextR;
  }
  return d;
}

/** A curved arrow. `rise` is how far the curve bows; negative bows upward. */
function arrow([x1, y1], [x2, y2], rise, wobble) {
  const cx = (x1 + x2) / 2 + wobble(3);
  const cy = (y1 + y2) / 2 + rise * 2 + wobble(2);
  const heading = Math.atan2(y2 - cy, x2 - cx);
  const barb = turn => point(x2 - 8 * Math.cos(heading + turn), y2 - 8 * Math.sin(heading + turn));
  return `M${point(x1, y1)} Q${point(cx, cy)} ${point(x2, y2)} M${barb(-0.45)} L${point(x2, y2)} L${barb(0.45)}`;
}

/** The pointer bank as a row of cells, with the hops the machine will take from its starting position. */
function pointerSketch({ registers, ram }) {
  const cells = ram.pointers;
  const start = registers.position;
  const wobble = wobbler(cells.reduce((sum, value, index) => sum * 7 + value + index, start + 3));
  const gap = 54;
  const radius = 16;
  const y = 88;
  const offBank = start >= cells.length;
  const x = index => 72 + Math.min(index, cells.length) * gap + (index >= cells.length ? 6 : 0);
  const width = x(cells.length - 1) + 30 + (offBank ? gap + 16 : 0);

  const hops = [];
  const visited = new Set(offBank ? [] : [start]);
  for (let at = start; at < cells.length && at !== 0; ) {
    const next = cells[at];
    if (next >= cells.length) break;
    hops.push([at, next]);
    if (visited.has(next)) break;
    visited.add(next);
    at = next;
  }

  const svg = svgNode('svg', { viewBox: `0 0 ${width} 150`, width, height: 150 });
  let order = 0;
  cells.forEach((_, index) => {
    const on = visited.has(index);
    svg.append(stroke(loop(x(index), y, radius, wobble), on ? 'on' : 'faint', order), label(x(index), y + 7, index, on ? '' : 'off', order));
    order += 0.5;
  });
  svg.append(label(26, y + 6, 'stop', 'note', order), stroke(arrow([44, y + 1], [x(0) - radius - 4, y], 0, wobble), '', order));
  order += 1;
  if (offBank) {
    svg.append(svgNode('circle', { cx: x(start), cy: y, r: radius, class: 'ghost', 'stroke-dasharray': '3 4', style: `--order:${order}` }), label(x(start), y + 7, start, 'off', order));
    svg.append(label(x(start) - 12, y + radius + 30, `no cell ${start}`, 'note', order + 1));
  }
  svg.append(label(x(start) - 30, 22, 'start', 'note', order), stroke(arrow([x(start) - 24, 30], [x(start) - 7, y - radius - 5], 0, wobble), '', order));
  order += 1.5;
  for (const [from, to] of hops) {
    // Forward hops bow over the row and backward hops under it, so a loop reads as a loop.
    const side = to > from ? -1 : 1;
    const edge = y + side * (radius + 3);
    const lean = to > from ? 6 : -6;
    svg.append(stroke(arrow([x(from) + lean, edge], [x(to) - lean, edge], side * (8 + 8 * Math.abs(to - from)), wobble), 'hop', order));
    order += 3.5;
  }
  return svg;
}

/** One relaxation: the candidate distance arriving from the source, next to the distance already stored. */
function relaxSketch({ registers, ram }) {
  const { node, candidate, source } = registers;
  const wobble = wobbler(node * 31 + candidate * 7 + source);
  const svg = svgNode('svg', { viewBox: '0 0 318 150', width: 318, height: 150 });
  const y = 70;
  svg.append(stroke(loop(66, y, 18, wobble), 'on', 0), label(66, y + 7, source, '', 0), label(66, y + 46, 'source', 'note', 0.5));
  svg.append(stroke(loop(246, y, 18, wobble), 'on', 1), label(246, y + 7, node, '', 1));
  svg.append(stroke(arrow([90, y - 2], [220, y + 1], -4, wobble), 'hop', 3), label(154, y - 22, `candidate ${candidate}`, 'note', 5));
  svg.append(label(232, y + 48, ram.distance[node], 'off', 7), stroke(`M${point(217, y + 44 + wobble(1))} L${point(248, y + 39 + wobble(1))}`, '', 9));
  svg.append(label(272, y + 48, candidate, '', 10), label(246, y + 72, 'distance', 'note', 7));
  return svg;
}

const sketches = { chase: pointerSketch, cycle: pointerSketch, invalid: pointerSketch, relax: relaxSketch };

function open(key) {
  const example = examples[key];
  lastExampleKey = key;
  unmount?.();
  setPressed(key);
  get('sketch').replaceChildren(sketches[key]?.(example.initial) ?? '');
  get('custom-panel').hidden = true;
  showCustomError('');
  get('tag').textContent = example.tag;
  get('machine').textContent = example.name;
  get('description').textContent = example.description;
  get('hint').textContent = example.hint;
  unmount = mountInspector(get('debugger'), example);
}

function loadCustom() {
  let payload;
  try {
    payload = JSON.parse(get('custom-json').value);
  } catch (error) {
    showCustomError(`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    showCustomError('Expected a JSON object with { machine, initial, limit }.');
    return;
  }
  try {
    const machine = parseMachine(payload.machine);
    const limit = payload.limit ?? 64;
    const container = get('debugger');
    const previousUnmount = unmount;
    const nextUnmount = mountInspector(container, { machine, initial: payload.initial, limit });
    previousUnmount?.();
    unmount = nextUnmount;
    showCustomError('');
  } catch (error) {
    showCustomError(error instanceof Error ? error.message : String(error));
  }
}

function openCustom() {
  setPressed('custom');
  get('sketch').replaceChildren();
  get('custom-panel').hidden = false;
  get('tag').textContent = 'CUSTOM / JSON';
  get('machine').textContent = 'Custom machine';
  get('description').textContent = 'Paste or edit a portable v1 machine, starting snapshot, and tick limit to debug it locally.';
  get('hint').textContent = 'Validation errors report the exact field path before the inspector mounts.';
  if (!get('custom-json').value.trim()) {
    get('custom-json').value = serializeExample(lastExampleKey);
  }
  showCustomError('');
}

for (const [key, example] of Object.entries(examples)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = example.name;
  button.onclick = () => open(key);
  buttons.set(key, button);
  get('examples').append(button);
}

const customButton = document.createElement('button');
customButton.type = 'button';
customButton.textContent = 'Custom JSON';
customButton.onclick = openCustom;
buttons.set('custom', customButton);
get('examples').append(customButton);

get('custom-seed').onclick = () => {
  get('custom-json').value = serializeExample(lastExampleKey);
  showCustomError('');
};
get('custom-load').onclick = loadCustom;

open('chase');
