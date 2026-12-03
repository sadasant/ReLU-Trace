// The ReLU as a picture: the weighted sum along the bottom, what the gate lets through going up.
// Small beside a gate's equation, and large with a dot to drag for the place that is one gate alone.
import { el, svg } from './ink.mjs';
import { equationOf, signed } from './model.mjs';
import { glide } from './motion.mjs';

/** The sum behind a gate, one term per line, in the order of its equation. */
export function terms(gate) {
  const line = (amount, name, how) =>
    el('li', {}, el('b', { text: signed(amount) }), el('span', { text: name }), how && el('span', { class: 'by', text: how }));
  return el(
    'ul',
    { class: 'terms', 'aria-label': `What ${gate.id} adds up` },
    line(gate.bias, 'bias'),
    gate.terms.map(term => line(term.product, term.from, term.weight === 1 ? undefined : `${term.input} × ${term.weight < 0 ? '−' : ''}${Math.abs(term.weight)}`)),
  );
}

/** The small hinge: the bend at zero and a dot where this gate's sum landed. */
export function hinge(gate, held) {
  const x0 = 78;
  const y0 = 90;
  const unit = 64 / Math.max(1, Math.abs(gate.sum));
  const x = x0 + gate.sum * unit;
  const y = y0 - gate.activation * unit;
  const plot = svg(
    'svg',
    { viewBox: '0 0 200 116', class: 'ink hinge', role: 'img', 'aria-label': `ReLU of ${gate.sum} is ${gate.activation}${held ? ', held at 0' : ''}` },
    svg('path', { class: 'faint', d: `M6 ${y0} C60 ${y0 - 1} 130 ${y0 + 1} 194 ${y0} M${x0} 110 C${x0 + 1} 70 ${x0 - 1} 40 ${x0} 6` }),
    svg('path', { class: 'on', d: `M6 ${y0} C30 ${y0 + 0.8} 55 ${y0 - 0.8} ${x0} ${y0} L${x0 + 76} ${y0 - 76}` }),
    svg('text', { x: 194, y: y0 + 15, 'text-anchor': 'end', class: 'axis', text: 'sum' }),
    svg('text', { x: x0 + 7, y: 14, class: 'axis', text: 'output' }),
  );
  if (gate.activation > 0) {
    plot.append(
      svg('path', { class: 'guide', d: `M${x} ${y0}V${y}H${x0}` }),
      svg('text', { x: x0 - 7, y: y + 4, 'text-anchor': 'end', class: 'axis value', text: gate.activation }),
    );
  }
  plot.append(
    svg('text', {
      x: gate.sum === 0 ? x0 - 7 : x,
      y: y0 + 15,
      'text-anchor': gate.sum === 0 ? 'end' : 'middle',
      class: 'axis value',
      text: gate.sum,
    }),
  );
  if (held && gate.activation > 0) {
    // Held: the gate computed the hollow dot, and the machine was given the solid one on the floor.
    // `--fall` is how far the solid dot is from where it was a press ago, for the moment it is held or released.
    plot.append(
      svg('circle', { class: 'dot hollow', cx: x, cy: y, r: 4.5 }),
      svg('path', { class: 'on drop', pathLength: 1, d: `M${x} ${y + 7}V${y0 - 8}M${x - 4} ${y0 - 13}L${x} ${y0 - 7}L${x + 4} ${y0 - 13}` }),
      svg('circle', { class: 'dot given', cx: x, cy: y0, r: 4.5, style: `--fall:${(y - y0).toFixed(1)}px` }),
    );
  } else plot.append(svg('circle', { class: 'dot', cx: x, cy: y, r: 4.5, style: `--fall:${(y0 - y).toFixed(1)}px` }));
  return plot;
}

// The large hinge is drawn to a fixed scale, so the dot moves along it as x changes.
const X0 = 126;
const Y0 = 178;
const UNIT = 30;

function dial(place, view, ctx) {
  const gate = view.gate;
  const { min, max } = place.machine.registers.x;
  const input = view.selected.inputs[0].value;
  const offset = gate.sum - input;
  const at = sum => X0 + sum * UNIT;
  const x = at(gate.sum);
  const y = Y0 - gate.activation * UNIT;
  const able = ctx.can('dial');
  const plot = svg(
    'svg',
    { viewBox: '-16 0 316 232', class: `ink dial-figure${able ? ' able' : ''}`, 'data-min': min, 'data-max': max, 'data-offset': offset },
    svg('path', { class: 'faint', d: `M${at(min + offset) - 16} ${Y0} C100 ${Y0 - 1} 200 ${Y0 + 1} ${at(max + offset) + 16} ${Y0} M${X0} ${Y0 + 12} C${X0 + 1} 120 ${X0 - 1} 60 ${X0} 14` }),
    svg('path', { class: 'on', d: `M${at(min + offset) - 10} ${Y0} C60 ${Y0 + 0.8} 100 ${Y0 - 0.8} ${X0} ${Y0} L${at(max + offset) + 6} ${Y0 - (max + offset) * UNIT - 6}` }),
    svg('text', { x: -14, y: Y0 + 20, class: 'axis', text: 'sum' }),
    svg('text', { x: -14, y: Y0 + 40, class: 'axis', text: 'x' }),
    svg('text', { x: X0 + 8, y: 20, class: 'axis', text: 'output' }),
    svg('text', { x: X0 - 66, y: Y0 - 34, class: 'note', 'text-anchor': 'middle', text: 'stopped' }),
    svg('text', { x: X0 + 34, y: Y0 - 118, class: 'note', 'text-anchor': 'middle', text: 'let through' }),
  );
  // Two rows of numbers under the floor: the sum, and the x that gives it.
  for (let value = min; value <= max; value++) {
    const sum = value + offset;
    const now = value === input;
    plot.append(
      svg('path', { class: 'faint', d: `M${at(sum)} ${Y0 - 3}V${Y0 + 3}` }),
      svg('text', { x: at(sum), y: Y0 + 20, 'text-anchor': 'middle', class: `axis${now ? ' value' : ''}`, text: sum < 0 ? `−${-sum}` : sum }),
      svg('text', { x: at(sum), y: Y0 + 40, 'text-anchor': 'middle', class: `axis${now ? ' value' : ''}`, text: value }),
    );
  }
  if (gate.activation > 0) {
    plot.append(
      svg('path', { class: 'guide', d: `M${x} ${Y0}V${y}H${X0}` }),
      svg('text', { x: X0 - 8, y: y + 4, 'text-anchor': 'end', class: 'axis value', text: gate.activation }),
    );
  }
  const knob = svg(
    'g',
    {
      class: `knob${able ? ' press' : ''}`,
      transform: `translate(${x} ${y})`,
      'data-key': 'dial',
      role: 'slider',
      tabindex: able ? 0 : undefined,
      'aria-label': 'x',
      'aria-valuemin': min,
      'aria-valuemax': max,
      'aria-valuenow': input,
      'aria-valuetext': `x is ${input}, the output is ${gate.activation}`,
      'aria-disabled': able ? undefined : 'true',
    },
    svg('circle', { class: 'hit', r: 22 }),
    able && svg('circle', { class: `halo${ctx.asked('dial') ? ' asked' : ''}`, r: 13 }),
    svg('circle', { class: 'dot', r: 6.5 }),
  );
  if (able) {
    knob.onkeydown = event => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
      if (!by) return;
      event.preventDefault();
      ctx.setInput(Math.max(min, Math.min(max, input + by)));
    };
  }
  plot.append(knob);
  return el(
    'div',
    { class: 'circle dial' },
    plot,
    el('div', { class: 'under' }, el('p', { class: 'eq' }, el('span', { class: 'gate-name', text: gate.id }), ` ${equationOf(gate)}`), terms(gate)),
  );
}

/** The stage for the place that is one gate alone. Dragging anywhere on the plot moves the dot. */
export function mount(stage) {
  let last;
  let dragging = false;
  const move = event => {
    const figure = stage.querySelector('.dial-figure.able');
    if (!figure || !last) return;
    const box = figure.getBoundingClientRect();
    const sum = (((event.clientX - box.left) / box.width) * 316 - 16 - X0) / UNIT;
    const { min, max, offset } = figure.dataset;
    const input = Math.max(Number(min), Math.min(Number(max), Math.round(sum) - Number(offset)));
    if (input !== last[1].selected.inputs[0].value) last[2].setInput(input);
  };
  stage.addEventListener('pointerdown', event => {
    if (!event.target.closest?.('.dial-figure.able')) return;
    dragging = true;
    stage.setPointerCapture(event.pointerId);
    move(event);
  });
  stage.addEventListener('pointermove', event => dragging && move(event));
  for (const name of ['pointerup', 'pointercancel']) stage.addEventListener(name, () => (dragging = false));
  const spot = view => [X0 + view.gate.sum * UNIT, Y0 - view.gate.activation * UNIT];
  return {
    update(place, view, ctx) {
      // The dot slides along the bend from where it was, turning the corner at zero when it crosses it.
      const from = last && last[0] === place && !ctx.arriving ? last[1] : undefined;
      last = [place, view, ctx];
      stage.replaceChildren(dial(place, view, ctx));
      if (!from || from.gate.sum === view.gate.sum) return;
      const crosses = Math.min(from.gate.sum, view.gate.sum) < 0 && Math.max(from.gate.sum, view.gate.sum) > 0;
      const points = [spot(from), ...(crosses ? [[X0, Y0]] : []), spot(view)];
      // The knob is placed by its transform attribute, which a CSS transform replaces, so the dot inside it is what moves.
      glide(stage.querySelector('.knob .dot'), points, { duration: Math.min(360, 110 + 50 * Math.abs(view.gate.sum - from.gate.sum)) });
    },
  };
}
