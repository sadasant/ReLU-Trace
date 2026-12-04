// A page's map: its places on one trail, each named for what it teaches.
// Walking takes a moment, and the ring that means "here" walks it.
// The playground's map has a second group set apart from the trail: networks from Neurons by Hand, drawn as pages, not loops.
import { arrowVia, box, label, line, loop, press, pt, stroke, svg, wobbler } from './ink.mjs';
import { order, places } from './model.mjs';

const trail = order.filter(key => !places[key].from);
const apart = order.filter(key => places[key].from);
// One line of places either way. On a phone the names take two lines so that six fit across.
// The group set apart has a row of its own under the trail. On a screen wide enough for the whole page the map takes the
// page's width: the group then stands beside the trail, under its name, and the trail stops short of it. A second row
// would make the map too tall to stay above the page on a laptop.
const layouts = {
  wide: { width: 700, gap: 124, left: 40, rise: [22, 30], lines: 1, apart: { left: 288, gap: 124, rise: [132, 140], title: [118, 132] } },
  narrow: { width: 340, gap: 56, left: 30, rise: [22, 28], lines: 2, apart: { left: 74, gap: 96, rise: [152, 158], title: [170, 114] } },
  broad: apart.length
    ? { width: 1000, gap: 110, left: 42, reach: 592, rise: [46, 54], lines: 1, apart: { left: 670, gap: 74, rise: [48, 54], title: [744, 16], beside: true } }
    : { width: 1000, gap: 124, left: 42, rise: [22, 30], lines: 1 },
};
const glyphs = {
  one: 'M0 -7.4L7.4 0L0 7.4L-7.4 0L.3 -7.7',
  chase: 'M-7 .5C-3 -.3 2 .6 6.5 0M2.5 -4L7 0L2.8 4.2',
  relax: 'M-7 3.6a1.6 1.6 0 1 0 .1 0M5 -5a1.6 1.6 0 1 0 .1 0M-4.4 2.2L3.6 -2.6',
  cycle: 'M5.6 -3.2A6.4 6.4 0 1 0 6.4 1.6M2.2 -4.4L5.9 -2.7L6.8 -6.8',
  invalid: 'M-5 -5L5 5M5 -5L-5 5',
  custom: 'M-3 -7C-6 -7 -4 -1 -7 0C-4 1 -6 7 -3 7M3 -7C6 -7 4 -1 7 0C4 1 6 7 3 7',
  colors: 'M-4 -6a2.7 2.7 0 1 0 .1 0M4 -6a2.7 2.7 0 1 0 .1 0M0 1a2.7 2.7 0 1 0 .1 0',
  roads: 'M-7 4.5L-2.5 -4L2.5 3.5L7 -4.5',
  crates: 'M-5 -5L5 -4.8L4.8 5L-5 4.8L-4.9 -5.3M-2.6 -2.6L2.6 2.6M2.6 -2.6L-2.6 2.6',
  // The rooms of the Sokoban notebook: a crate that turns, then one small box per crate.
  turn: 'M5.5 6.5V-1.5C5.5 -4 4 -5 1.5 -5H-6M-2.5 -8.2L-6.2 -5L-2.5 -1.8',
  pair: 'M-7.5 -3.5H-.5V3.5H-7.5ZM1.5 -3.5H8.5V3.5H1.5Z',
  three: 'M-3.3 -8H3.3V-1.4H-3.3ZM-7.6 1H-1V7.6H-7.6ZM1 1H7.6V7.6H1Z',
  // Two boxes on a wall with an arrow past the first ring; a little field of dots that grows from one corner;
  // eight small boxes in a ring, and eight strewn about.
  order: 'M-8 -9V9M-5.5 -1H.5V5H-5.5ZM-2.5 -3.5V-8.5M-4.8 -6.2L-2.5 -8.7L-.2 -6.2M4 -9a1.8 1.8 0 1 0 .1 0',
  field: 'M-7 7a1.3 1.3 0 1 0 .1 0M0 7a1.3 1.3 0 1 0 .1 0M-7 0a1.3 1.3 0 1 0 .1 0M-1.5 -1.5H1.5V1.5H-1.5ZM6 6.2L8 8.2M8 6.2L6 8.2M6 -.8L8 1.2M8 -.8L6 1.2M-8 -7.8L-6 -5.8M-6 -7.8L-8 -5.8M-1 -7.8L1 -5.8M1 -7.8L-1 -5.8M6 -7.8L8 -5.8M8 -7.8L6 -5.8',
  eight: 'M-2 -9H2V-5H-2ZM4.5 -6.5H8.5V-2.5H4.5ZM5 2.5H9V6.5H5ZM-2 5H2V9H-2ZM-9 2.5H-5V6.5H-9ZM-8.5 -6.5H-4.5V-2.5H-8.5Z',
  scatter: 'M-8 -8H-4V-4H-8ZM1 -9H5V-5H1ZM5 -2H9V2H5ZM-3 -2H1V2H-3ZM-9 3H-5V7H-9ZM2 5H6V9H2Z',
  // A crate one square short of its ring, and the push that did not happen.
  wrong: 'M1 -3.5H8V3.5H1ZM-6 -3a3 3 0 1 0 .1 0M-2.5 -8.5L2.5 -5.5M2.5 -8.5L-2.5 -5.5',
};
const narrow = matchMedia('(max-width: 600px)');
// The page is 960px wide from here on: see .shell in style.css.
const broad = matchMedia('(min-width: 1072px)');

export function mountMap(holder, { onTravel }) {
  let current = order[0];
  const done = new Set();
  let marker;
  let trails = {};

  function draw() {
    const focused = holder.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
    const layout = layouts[narrow.matches ? 'narrow' : broad.matches ? 'broad' : 'wide'];
    // A long trail draws its places closer together, so that all of them fit across. Their names would then run into
    // each other, so every other place is named above its mark, and the trail sits lower to leave room for that.
    const gap = Math.min(layout.gap, ((layout.reach ?? layout.width - layout.left) - layout.left) / Math.max(1, trail.length - 1));
    const crowded = gap < layout.gap;
    const above = key => crowded && trail.indexOf(key) % 2 === 1;
    const lower = crowded ? 10 + layout.lines * 15 : 0;
    const at = Object.fromEntries([
      ...trail.map((key, index) => [key, [layout.left + index * gap, lower + layout.rise[index % 2]]]),
      ...apart.map((key, index) => [key, [layout.apart.left + index * layout.apart.gap, layout.apart.rise[index % 2]]]),
    ]);
    // "You are here" is written under the name, or straight under the mark when the name is above it and its neighbours' names leave room.
    const below = key => (above(key) && layout.lines === 1 ? 36 : 34 + layout.lines * 15);
    const height = Math.max(...Object.values(at).map(([, y]) => y)) + below() + 8;
    const wobble = wobbler(41);
    const figure = svg('svg', { viewBox: `0 0 ${layout.width} ${height}`, class: `ink map-figure${layout === layouts.broad ? ' broad' : ''}`, role: 'group', 'aria-label': 'Map of this notebook' });
    trails = {};
    order.slice(1).forEach((key, index) => {
      // The ring crosses from the trail to the group set apart, but no trail is drawn between them: they are not one walk.
      const crossing = Boolean(places[key].from) !== Boolean(places[order[index]].from);
      const leg = svg('path', { class: `trail${crossing ? ' crossing' : ''}`, d: line(at[order[index]], at[key], wobble, 5) });
      trails[`${order[index]}>${key}`] = leg;
      figure.append(leg);
    });
    if (apart.length) {
      // What the group set apart is, and where it comes from.
      const [x, y] = layout.apart.title;
      const from = places[apart[0]].from;
      if (layout.apart.beside) figure.append(label(x, y, from, 'title'));
      else if (layout.lines === 1) {
        const [firstX, firstY] = at[apart[0]];
        figure.append(
          label(x, y, from, 'title'),
          label(x, y + 20, 'three networks to trace', 'note small'),
          svg('path', { class: 'trail-note', d: arrowVia([x + 84, y - 4], [(x + 84 + firstX - 30) / 2, y - 10], [firstX - 30, firstY - 1], 7) }),
        );
      } else figure.append(label(x, y, `from ${from}`, 'title'));
    }
    for (const key of order) {
      const here = key === current;
      const place = places[key];
      const page = Boolean(place.from);
      // On a phone a name breaks at its last space, unless that would leave an "a" on a line of its own.
      const cut = place.lesson.lastIndexOf(' ');
      const names = layout.lines === 2 && cut > 0 ? [place.lesson.slice(0, cut), place.lesson.slice(cut + 1)] : [place.lesson];
      const mark = svg(
        'g',
        { class: `place${here ? ' current' : ''}${done.has(key) ? ' done' : ''}`, transform: `translate(${at[key].join(' ')})`, 'data-key': `place-${key}` },
        page ? svg('rect', { class: 'pad', x: -14, y: -14, width: 28, height: 28 }) : svg('circle', { class: 'pad', r: 14.5 }),
        svg('circle', { class: 'hit', r: 24 }),
        !here && svg('circle', { class: 'halo', r: page ? 21 : 19 }),
        // A network from elsewhere is a page with a folded corner; a place on the trail is a loop.
        stroke(page ? `${box(-13, -13, 26, 26, wobble, 0.7)} M7 -13L13 -7` : loop(0, 0, 14, wobble), done.has(key) || here ? 'on seen' : 'on'),
        svg('path', { class: 'glyph', d: glyphs[key] }),
        names.map((text, index) => label(0, above(key) ? -24 - (names.length - 1 - index) * 15 : 34 + index * 15, text, here ? '' : 'off')),
        // A finished place keeps a pencil tick, on the side its name is not.
        done.has(key) && svg('path', { class: 'tick', d: above(key) ? 'M9 16.5L12.6 21L19.5 11' : 'M9 -15.5L12.6 -11L19.5 -21' }),
      );
      const title = `${place.name}: ${place.lesson}${done.has(key) ? ', finished' : ''}`;
      press(mark, here ? `${title}. You are here.` : `Walk to ${title}`, () => onTravel(key));
      if (here) mark.setAttribute('aria-current', 'location');
      figure.append(mark);
      // A place that goes on in a notebook of its own says so beside it, where there is room.
      if (place.leadsTo && layout.lines === 1) {
        const [x, y] = at[key];
        figure.append(
          svg(
            'a',
            { href: place.leadsTo.href, class: 'leads-to', 'data-key': `leads-${key}`, 'aria-label': `Open ${place.leadsTo.short}` },
            svg('path', { class: 'trail-note', d: arrowVia([x + 24, y], [x + 40, y - 5], [x + 56, y - 1], 6) }),
            svg('text', { x: x + 64, y: y + 5, class: 'note small', text: 'its own notebook' }),
          ),
        );
      }
    }
    const [x, y] = at[current];
    marker = svg('g', { class: 'marker', transform: `translate(${x} ${y})` }, stroke(loop(0, 0, places[current].from ? 21 : 19, wobble), 'here'));
    figure.append(marker, svg('g', { class: 'you', transform: `translate(${x} ${y})` }, label(0, below(current), 'you are here', 'note')));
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
    if (!legs.length) return Promise.resolve();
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
  broad.addEventListener('change', draw);
  draw();
  return { walk, arrive, finish };
}
