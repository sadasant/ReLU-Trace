// The playground as a map: six places on one trail, each named for what it teaches.
// Walking takes a moment, and the ring that means "here" walks it.
import { label, line, loop, press, pt, stroke, svg, wobbler } from './ink.mjs';
import { order, places } from './model.mjs';

// One line of places either way. On a phone the names take two lines so that six fit across.
const layouts = {
  wide: { box: [700, 92], gap: 124, left: 40, rise: [22, 30], lines: 1 },
  narrow: { box: [340, 100], gap: 56, left: 30, rise: [22, 28], lines: 2 },
};
const glyphs = {
  one: 'M0 -7.4L7.4 0L0 7.4L-7.4 0L.3 -7.7',
  chase: 'M-7 .5C-3 -.3 2 .6 6.5 0M2.5 -4L7 0L2.8 4.2',
  relax: 'M-7 3.6a1.6 1.6 0 1 0 .1 0M5 -5a1.6 1.6 0 1 0 .1 0M-4.4 2.2L3.6 -2.6',
  cycle: 'M5.6 -3.2A6.4 6.4 0 1 0 6.4 1.6M2.2 -4.4L5.9 -2.7L6.8 -6.8',
  invalid: 'M-5 -5L5 5M5 -5L-5 5',
  custom: 'M-3 -7C-6 -7 -4 -1 -7 0C-4 1 -6 7 -3 7M3 -7C6 -7 4 -1 7 0C4 1 6 7 3 7',
};
const narrow = matchMedia('(max-width: 600px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function mountMap(holder, { onTravel }) {
  let current = order[0];
  const done = new Set();
  let marker;
  let trails = {};

  function draw() {
    const focused = holder.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    const layout = layouts[narrow.matches ? 'narrow' : 'wide'];
    const [width, height] = layout.box;
    const at = Object.fromEntries(order.map((key, index) => [key, [layout.left + index * layout.gap, layout.rise[index % 2]]]));
    const wobble = wobbler(41);
    const figure = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'ink map-figure', role: 'group', 'aria-label': 'Map of the playground' });
    trails = {};
    order.slice(1).forEach((key, index) => {
      const trail = svg('path', { class: 'trail', d: line(at[order[index]], at[key], wobble, 5) });
      trails[`${order[index]}>${key}`] = trail;
      figure.append(trail);
    });
    for (const key of order) {
      const here = key === current;
      const place = places[key];
      // On a phone a name breaks at its last space, unless that would leave an "a" on a line of its own.
      const cut = place.lesson.lastIndexOf(' ');
      const names = layout.lines === 2 && cut > 0 ? [place.lesson.slice(0, cut), place.lesson.slice(cut + 1)] : [place.lesson];
      const mark = svg(
        'g',
        { class: `place${here ? ' current' : ''}${done.has(key) ? ' done' : ''}`, transform: `translate(${at[key].join(' ')})`, 'data-key': `place-${key}` },
        svg('circle', { class: 'pad', r: 14.5 }),
        svg('circle', { class: 'hit', r: 24 }),
        !here && svg('circle', { class: 'halo', r: 19 }),
        stroke(loop(0, 0, 14, wobble), done.has(key) || here ? 'on seen' : 'on'),
        svg('path', { class: 'glyph', d: glyphs[key] }),
        names.map((text, index) => label(0, 34 + index * 15, text, here ? '' : 'off')),
        // A finished place keeps a pencil tick.
        done.has(key) && svg('path', { class: 'tick', d: 'M9 -15.5L12.6 -11L19.5 -21' }),
      );
      const title = `${place.name}: ${place.lesson}${done.has(key) ? ', finished' : ''}`;
      press(mark, here ? `${title}. You are here.` : `Walk to ${title}`, () => onTravel(key));
      if (here) mark.setAttribute('aria-current', 'location');
      figure.append(mark);
    }
    const [x, y] = at[current];
    marker = svg('g', { class: 'marker', transform: `translate(${x} ${y})` }, stroke(loop(0, 0, 19, wobble), 'here'));
    const below = 34 + layout.lines * 15;
    figure.append(marker, svg('g', { class: 'you', transform: `translate(${x} ${y})` }, label(0, below, 'you are here', 'note')));
    holder.replaceChildren(figure);
    if (focused) holder.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  }

  /** Move the ring along the trail, one leg at a time. Resolves on arrival. */
  function walk(from, to) {
    const a = order.indexOf(from);
    const b = order.indexOf(to);
    const forward = b > a;
    const legs = [];
    for (let index = a; index !== b; index += forward ? 1 : -1) {
      legs.push(trails[forward ? `${order[index]}>${order[index + 1]}` : `${order[index - 1]}>${order[index]}`]);
    }
    holder.classList.add('walking');
    if (calm.matches || !legs.length) return Promise.resolve();
    const duration = Math.min(1400, 480 + 260 * legs.length);
    return new Promise(resolve => {
      const start = performance.now();
      const frame = now => {
        const t = Math.min(1, (now - start) / duration);
        const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const along = eased * legs.length;
        const leg = Math.min(legs.length - 1, Math.floor(along));
        const part = along - leg;
        const length = legs[leg].getTotalLength();
        const point = legs[leg].getPointAtLength(length * (forward ? part : 1 - part));
        marker.setAttribute('transform', `translate(${pt(point.x, point.y)})`);
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }

  function arrive(key) {
    current = key;
    holder.classList.remove('walking');
    draw();
  }

  /** Mark a place as finished. */
  function finish(key) {
    if (done.has(key)) return;
    done.add(key);
    draw();
  }

  narrow.addEventListener('change', draw);
  draw();
  return { walk, arrive, finish };
}
