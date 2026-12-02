// Pencil strokes and small DOM helpers shared by every drawing in the playground.
const NS = 'http://www.w3.org/2000/svg';
export const pt = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
export const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];

function fill(node, props, children) {
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false || value === null) continue;
    if (name === 'text') node.textContent = String(value);
    else if (name.startsWith('on')) node[name] = value;
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.flat(Infinity).filter(child => child !== undefined && child !== null && child !== false));
  return node;
}
export const el = (tag, props = {}, ...children) => fill(document.createElement(tag), props, children);
export const svg = (tag, props = {}, ...children) => fill(document.createElementNS(NS, tag), props, children);

/** A repeatable wobble, so a drawing looks the same every time it opens. */
export function wobbler(seed) {
  let state = seed >>> 0;
  return (amount = 1) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 2 ** 32 - 0.5) * 2 * amount;
  };
}

export const stroke = (d, css = '', order = 0) => svg('path', { d, class: `stroke ${css}`.trim(), pathLength: 1, style: `--order:${order}` });
export const label = (x, y, text, css = '', order = 0) => svg('text', { x, y, class: css, 'text-anchor': 'middle', style: `--order:${order}`, text });

/** A quick pencil loop: uneven, and it overshoots where it started. */
export function loop(x, y, radius, wobble) {
  const turns = [90, 90, 90, 90, 28];
  let angle = -100 + wobble(25);
  let r = radius + wobble(0.9);
  const tangent = deg => [-Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
  let d = `M${pt(...polar(x, y, r, angle))}`;
  for (const turn of turns) {
    const nextAngle = angle + turn;
    const nextR = radius + wobble(Math.min(0.9, radius / 40 + 0.5));
    const reach = (4 / 3) * Math.tan((turn * Math.PI) / 720) * radius;
    const [x1, y1] = polar(x, y, r, angle);
    const [x2, y2] = polar(x, y, nextR, nextAngle);
    const [t1x, t1y] = tangent(angle);
    const [t2x, t2y] = tangent(nextAngle);
    d += ` C${pt(x1 + t1x * reach, y1 + t1y * reach)} ${pt(x2 - t2x * reach, y2 - t2y * reach)} ${pt(x2, y2)}`;
    angle = nextAngle;
    r = nextR;
  }
  return d;
}

/** A curved arrow through a control point, with a two-stroke head. */
export function arrowVia([x1, y1], [cx, cy], [x2, y2], head = 8) {
  const heading = Math.atan2(y2 - cy, x2 - cx);
  const barb = turn => pt(x2 - head * Math.cos(heading + turn), y2 - head * Math.sin(heading + turn));
  return `M${pt(x1, y1)} Q${pt(cx, cy)} ${pt(x2, y2)} M${barb(-0.45)} L${pt(x2, y2)} L${barb(0.45)}`;
}

/** A ruler-less straight line: it bows a little. */
export function line([x1, y1], [x2, y2], wobble, bow = 1.5) {
  return `M${pt(x1, y1)} Q${pt((x1 + x2) / 2 + wobble(bow), (y1 + y2) / 2 + wobble(bow))} ${pt(x2, y2)}`;
}

/** A hand-drawn box, corners not quite closed. */
export function box(x, y, w, h, wobble, slack = 1) {
  const j = () => wobble(slack);
  return `M${pt(x + j(), y + j())} L${pt(x + w + j(), y + j())} L${pt(x + w + j(), y + h + j())} L${pt(x + j(), y + h + j())} L${pt(x + j(), y - 1 + j())}`;
}

/** Make an SVG group behave like a button. */
export function press(node, name, handler) {
  node.setAttribute('role', 'button');
  node.setAttribute('tabindex', '0');
  node.setAttribute('aria-label', name);
  node.classList.add('press');
  node.onclick = handler;
  node.onkeydown = event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    handler();
  };
  return node;
}
