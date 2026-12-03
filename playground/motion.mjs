// Motion: how a change travels from the old drawing to the new one.
// A drawing is rebuilt on every press, so motion always starts from where a mark was and ends where it now is drawn.
// The next press replaces the drawing, which cuts any motion short.
const EASE = 'cubic-bezier(.45, 0, .25, 1)';

/**
 * The beats of one tick, in milliseconds: the gates are sketched one after another from `lead`, `beat` apart,
 * the result lands at `land`, and the writes are inked at `ink`. A played run keeps the same order at twice the pace.
 */
export function beatsOf(gates, quick = false) {
  const lead = quick ? 120 : 220;
  const beat = Math.min(quick ? 45 : 90, 540 / Math.max(1, gates));
  const land = Math.round(lead + gates * beat + (quick ? 60 : 110));
  return { lead, beat: Math.round(beat), land, ink: land + (quick ? 260 : 340) };
}

/** Points along a curve from one place, through a bend, to another. */
export function curve([x1, y1], [cx, cy], [x2, y2], steps = 8) {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    return [(1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t ** 2 * x2, (1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t ** 2 * y2];
  });
}

/** Move a mark that is drawn at the last of these points from the first of them, through the ones between. */
export function glide(node, points, { delay = 0, duration = 420 } = {}) {
  if (points.length < 2) return;
  const [x, y] = points.at(-1);
  node.animate(
    points.map(([px, py]) => ({ transform: `translate(${(px - x).toFixed(2)}px, ${(py - y).toFixed(2)}px)` })),
    { delay, duration, easing: EASE, fill: 'backwards' },
  );
}

/** Turn a mark about its origin from an angle, in degrees, back to where it is drawn. */
export function spin(node, from, { delay = 0, duration = 340 } = {}) {
  if (!from) return;
  node.animate([{ transform: `rotate(${from.toFixed(2)}deg)` }, { transform: 'rotate(0deg)' }], { delay, duration, easing: EASE, fill: 'backwards' });
}

/** Lengthen or shorten a stroke whose visible part is set by its dash offset. */
export function sweep(node, from, to, { delay = 0, duration = 340 } = {}) {
  if (from === to) return;
  node.animate([{ strokeDashoffset: from }, { strokeDashoffset: to }], { delay, duration, easing: EASE, fill: 'backwards' });
}

/** Pencil sketches outside the playground draw themselves the first time they are scrolled to. */
export function sketchOnSight(nodes) {
  if (!('IntersectionObserver' in window)) return;
  const watch = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.replace('unsketched', 'sketched');
        watch.unobserve(entry.target);
      }
    },
    { threshold: 0.6 },
  );
  for (const node of nodes) {
    // A dashed stroke keeps its dashes, so it fades in instead of being drawn.
    for (const path of node.querySelectorAll('path:not(.dashed)')) {
      path.setAttribute('pathLength', '1');
      path.classList.add('line');
    }
    node.classList.add('unsketched');
    watch.observe(node);
  }
}

/**
 * A copy of a page as paper, laid exactly over it: opaque, blank on its back, and cut into upright strips so that it can
 * bend when it is turned. With one strip it lies flat. Nothing in it can be pressed or read aloud.
 */
export function paperOf(page, strips = Math.max(8, Math.min(14, Math.round(page.offsetWidth / 70)))) {
  const { offsetWidth: width, offsetHeight: height } = page;
  const each = Math.ceil(width / strips);
  const leaf = document.createElement('div');
  leaf.className = 'leaf';
  leaf.inert = true;
  leaf.setAttribute('aria-hidden', 'true');
  leaf.style.cssText = `left:${page.offsetLeft}px;top:${page.offsetTop}px;width:${width}px;height:${height}px`;
  for (let index = 0; index < strips; index += 1) {
    const left = index * each;
    const strip = document.createElement('div');
    strip.className = 'strip';
    // A strip overlaps the next by a pixel so no seam shows between them.
    strip.style.cssText = `left:${left}px;width:${Math.min(each + 1, width - left)}px`;
    strip.dataset.left = left;
    strip.dataset.width = Math.min(each, width - left);
    const copy = page.cloneNode(true);
    copy.classList.remove('leaving', 'arriving');
    // A copy is only a picture: it gives up the names the page is found by, so the page stays the only one that has them.
    for (const node of [copy, ...copy.querySelectorAll('[id], [data-key]')]) {
      node.removeAttribute('id');
      node.removeAttribute('data-key');
    }
    copy.style.cssText = `width:${width}px;height:${height}px;min-height:0;margin-left:${-left}px`;
    const face = document.createElement('div');
    face.className = 'face';
    face.append(copy);
    const light = document.createElement('div');
    light.className = 'light';
    strip.append(face, light);
    leaf.append(strip);
  }
  page.parentNode.append(leaf);
  return leaf;
}

const smooth = t => t * t * (3 - 2 * t);

/**
 * Turn a leaf about its left edge. Turned over, its free edge lifts first and the bend travels to the hinge, the blank back
 * comes into view, and it is gone as it passes upright. Turned back is the same seen in reverse: the free edge is the
 * last to lie down. Resolves when the turn is done; the caller removes the leaf.
 *
 * Each strip is placed by its own transform, worked out here, so the bend does not depend on nested 3D, which not every
 * browser draws. A strip nearer the free edge is nearer the reader for the whole turn, so the order they are drawn in is right.
 */
export function turnPage(leaf, direction, { duration = 860 } = {}) {
  const chain = [...leaf.children];
  if (!chain.length) return Promise.resolve();
  const SAMPLES = 24;
  const FAR = 96; // how far the hinge turns, in degrees
  const CURL = 64; // how much further the free edge is bent at the most
  // The eye sits a few page-widths away at any size, so a phone's page lifts as much as a desktop's.
  const eye = Math.round(Math.max(1400, Math.min(5200, leaf.offsetWidth * 4.5)));
  const lefts = chain.map(strip => Number(strip.dataset.left));
  const widths = chain.map(strip => Number(strip.dataset.width));
  const total = chain.reduce((sum, _, index) => sum + index, 0) || 1;
  const moves = chain.map(() => []);
  const faces = chain.map(() => []);
  const lights = chain.map(() => []);
  const fade = [];
  for (let sample = 0; sample <= SAMPLES; sample += 1) {
    const t = sample / SAMPLES;
    const hinge = FAR * smooth(Math.max(0, (t - 0.12) / 0.88));
    const bend = CURL * Math.sin(Math.PI * t ** 0.62) ** 1.3;
    // Walk along the sheet from the hinge: each strip starts where the last one ended and leans a little further.
    let angle = hinge;
    let x = 0;
    let z = 0;
    chain.forEach((_, index) => {
      angle += (bend * index) / total;
      const radians = (angle * Math.PI) / 180;
      const endX = x + widths[index] * Math.cos(radians);
      const endZ = z + widths[index] * Math.sin(radians);
      // A strip turns about its own left edge, so it is first carried to the hinge, where the eye looks from.
      moves[index].push({ transform: `translateX(${-lefts[index]}px) perspective(${eye}px) translate3d(${x.toFixed(2)}px, 0, ${z.toFixed(2)}px) rotateY(${(-angle).toFixed(2)}deg)` });
      // Once a strip's far end is seen to the left of its near end, it is its back that faces the reader, and the back is blank.
      const turned = endX / (eye - endZ) < x / (eye - z);
      faces[index].push({ opacity: turned ? 0 : 1 });
      // Paper that is lifted towards the reader catches a little more light.
      lights[index].push({ opacity: (0.07 * Math.abs(Math.sin(radians))).toFixed(3) });
      x = endX;
      z = endZ;
    });
    // It is gone as it passes upright, before its back would hang over the edge of the notebook.
    fade.push({ opacity: 1 - smooth(Math.min(1, Math.max(0, (t - 0.62) / 0.3))) });
  }
  const timing = { duration, fill: 'both', direction: direction === 'back' ? 'reverse' : 'normal', easing: 'linear' };
  const running = [leaf.animate(fade, timing)];
  chain.forEach((strip, index) => {
    running.push(strip.animate(moves[index], timing), strip.firstChild.animate(faces[index], timing), strip.lastChild.animate(lights[index], timing));
  });
  return Promise.all(running.map(animation => animation.finished)).then(() => {}, () => {});
}
