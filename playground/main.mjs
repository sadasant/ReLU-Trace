// The playground page: the map, the notebook page, the tutorial the reader performs, and the drawing of the machine.
import { inspect, parseMachine } from 'relu-trace';
import { mount as mountCircle } from './circle.mjs';
import { mount as mountDial } from './hinge.mjs';
import { el, svg } from './ink.mjs';
import { mountMap } from './map.mjs';
import { chapters, compute, describe, order, places } from './model.mjs';
import { paperOf, sketchOnSight, turnPage } from './motion.mjs';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// What the reader is looking at. Entering a tutorial frame sets it; after that every press changes it,
// in the tutorial and outside it alike. The tutorial only decides which marks may be pressed.
const start = { guided: true, goal: false, frame: 0, tick: 0, gate: undefined, clamp: undefined, input: 5, ball: 0 };
const state = { key: order[0], busy: false, ...start };
let custom;
let before;
let beats = [];
const table = $('table');
const stages = { circle: mountCircle($('stage')), dial: mountDial($('stage')) };

const pencil = d => svg('svg', { class: 'pencil', viewBox: '0 0 28 16', 'aria-hidden': 'true' }, svg('path', { d }));
const LEFT = 'M26 8.6 C18 8.1 10 8.5 3 8.1 M9 2.6 L2.6 8.1 L9.2 13.6';
const RIGHT = 'M2 8 C10 8.5 18 7.8 25 8.3 M19 2.6 L25.5 8.3 L19.2 13.6';

// The tutorial: one sentence at a time. Most sentences end by asking for one press on the drawing, and that press moves on.
const say = el('p', { class: 'say' });
const chapter = el('span', { class: 'chapter long' });
const count = el('span', { class: 'count' });
const prompt = el('span', { class: 'prompt' });
const nextWord = el('span', { text: 'next' });
const back = el('button', { class: 'nav-link', type: 'button', 'data-key': 'lesson-back', 'aria-label': 'back', onclick: () => go(-1) }, pencil(LEFT), el('span', { text: 'back' }));
const next = el('button', { class: 'nav-link forward', type: 'button', 'data-key': 'lesson-next', onclick: () => go(1) }, nextWord, pencil(RIGHT));
$('guide').append(say);
$('guide-nav').append(back, el('span', { class: 'where' }, chapter, count), prompt, next);
const toggle = $('guide-toggle');
toggle.onclick = () => {
  stopBeats();
  if (state.guided) Object.assign(state, { guided: false, goal: false });
  else {
    Object.assign(state, { guided: true, goal: false });
    enter(state.frame);
  }
  render({ note: state.guided ? undefined : 'Tutorial closed. Everything with a dotted ring can be pressed now.' });
};

function currentPlace() {
  return state.key === 'custom' ? (custom ?? places.custom) : places[state.key];
}
const guidedNow = () => state.guided && currentPlace().frames.length > 0;
const frameNow = () => (guidedNow() ? currentPlace().frames[state.frame] : undefined);
// Where the reader goes from here: the next place on the trail, or another notebook where this place leads to one.
const onward = () => currentPlace().leadsTo ?? places[order[order.indexOf(state.key) + 1]];
const walkOn = () => (currentPlace().leadsTo ? location.assign(currentPlace().leadsTo.href) : travel(order[order.indexOf(state.key) + 1]));
const viewNow = () => compute(currentPlace(), state, { compare: frameNow()?.compare ?? !guidedNow() });

/** Whether a mark may be pressed: in the tutorial only what the sentence asks for, outside it everything but a guess. */
function can(key) {
  const frame = frameNow();
  return frame ? Boolean(frame.ask?.enable.includes(key)) : key !== 'cell';
}

function stopBeats() {
  for (const beat of beats) clearTimeout(beat);
  beats = [];
}

/** Put the moment a tutorial frame is about on the page. Going forward, a frame may walk through a few ticks to get there. */
function enter(index, forward = false) {
  stopBeats();
  const frame = currentPlace().frames[index];
  state.frame = index;
  if (frame.tick !== undefined) state.tick = frame.tick;
  // A sentence about one side of zero puts the dot there when the reader skipped the drag that would have.
  if (frame.input !== undefined) state.input = typeof frame.input === 'function' ? frame.input(state.input) : frame.input;
  state.ball = frame.ball ?? 0;
  state.gate = frame.gate;
  state.clamp = frame.hold && { tick: frame.tick, ...frame.hold };
  if (!frame.play || !forward) return;
  state.tick = frame.play[0];
  // A played run leaves each tick a second: long enough for its quick beats to finish before the next one starts.
  frame.play.slice(1).forEach((tick, beat, rest) => {
    beats.push(
      setTimeout(() => {
        state.tick = tick;
        render();
        if (beat === rest.length - 1) beats = [];
      }, 1000 * (beat + 1)),
    );
  });
}

/** Write a sentence so that it is seen to change, even when the words are the same as before. */
function write(node, text) {
  node.textContent = text;
  node.classList.remove('said');
  void node.offsetWidth;
  node.classList.add('said');
}

function render({ arriving = false, note } = {}) {
  const place = currentPlace();
  const focused = table.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  const frame = frameNow();
  const aiming = state.goal && Boolean(place.goal);
  table.dataset.mode = frame ? 'guided' : 'free';
  table.dataset.kind = place.kind;
  table.toggleAttribute('data-asking', Boolean(frame?.ask));
  $('place-name').replaceChildren(el('span', { class: 'long', text: place.name }), el('span', { class: 'short', text: place.short }));
  // The description gives way to the tutorial, to the reader's turn, and to a machine of the reader's own once it is loaded.
  $('place-about').textContent = aiming ? place.goal.say : place.description;
  $('place-about').classList.toggle('goal', aiming);
  $('place-about').hidden = Boolean(frame) || (place.kind === 'custom' && Boolean(place.machine));
  toggle.hidden = !place.frames.length;
  toggle.setAttribute('aria-expanded', String(Boolean(frame)));
  $('guide').hidden = !frame;
  $('guide-nav').hidden = !frame && !aiming;
  $('editor').hidden = place.kind !== 'custom';
  back.hidden = !frame;
  if (frame) {
    if (say.textContent !== frame.say) write(say, frame.say);
    chapter.textContent = frame.chapter ? chapters[frame.chapter] : '';
    count.textContent = `${state.frame + 1} of ${place.frames.length}`;
    back.disabled = state.frame === 0;
    prompt.textContent = frame.ask?.prompt ?? '';
    const last = state.frame === place.frames.length - 1;
    const words = frame.ask ? ['skip'] : !last ? ['next'] : place.goal ? ['your turn'] : ['walk on', el('span', { class: 'long', text: ` to ${onward().short}` })];
    nextWord.replaceChildren(...words);
    if (last && !place.goal) map.finish(state.key);
  } else if (aiming) {
    chapter.textContent = count.textContent = prompt.textContent = '';
    if (onward()) nextWord.replaceChildren('walk on', el('span', { class: 'long', text: ` to ${onward().short}` }));
  }
  // The last place on the trail has nowhere to walk on to.
  next.hidden = !frame && !onward();
  $('stage').hidden = !place.machine;
  if (!place.machine) {
    write($('margin'), note ?? 'Nothing is loaded yet.');
    return;
  }
  const view = viewNow();
  // The reader's turn is over when the run does what was asked. It is said once, and the place is ticked on the map.
  const met = aiming && place.goal.met(view);
  if (met && !table.hasAttribute('data-met')) note = place.goal.done;
  table.toggleAttribute('data-met', Boolean(met));
  if (met) map.finish(state.key);
  const ctx = { tutorial: Boolean(frame), can, asked: key => Boolean(frame) && can(key), picked: state.gate, arriving, quick: beats.length > 0, ball: state.ball, setTick, setGate, setClamp, setInput, setBall, pressCell };
  if (aiming && onward()) ctx.walk = () => go(1);
  for (const name of ['focus', 'show', 'banks', 'registers', 'both']) ctx[name] = frame?.[name];
  stages[place.kind === 'gate' ? 'dial' : 'circle'].update(place, view, ctx);
  write($('margin'), note ?? describe(place, view, arriving ? undefined : before));
  before = view;
  if (!focused) return;
  // Keep the keyboard where it was. When the mark it was on can no longer be pressed, move to what the sentence asks for.
  const again = table.querySelector(`[data-key="${CSS.escape(focused)}"]`);
  const target = again?.matches('[tabindex], button:not(:disabled)') ? again : (table.querySelector('.halo.asked')?.closest('[tabindex]') ?? next);
  target.focus({ preventScroll: true });
}

function go(by) {
  const place = currentPlace();
  const target = state.frame + by;
  if (!guidedNow()) return walkOn();
  if (target < 0) return;
  if (target < place.frames.length) {
    enter(target, by > 0);
    return render();
  }
  if (!place.goal) return walkOn();
  // The tutorial ends by handing over: it closes itself and sets the reader a task.
  const handoff = document.activeElement === next;
  stopBeats();
  Object.assign(state, { ...start, guided: false, goal: true, frame: state.frame, input: state.input, ball: state.ball });
  before = undefined;
  render({ note: 'The tutorial is closed. Everything with a dotted ring can be pressed.' });
  if (handoff) table.querySelector('.stepper.step[tabindex]')?.focus();
}

/** A press on the drawing. In the tutorial it is what the sentence asked for, so it moves on, unless the sentence wants more. */
function act(change) {
  stopBeats();
  Object.assign(state, change);
  const ask = frameNow()?.ask;
  if (ask && (!ask.until || ask.until(viewNow()))) return go(1);
  render();
}
const setTick = tick => act({ tick: Math.max(0, tick) });
const setGate = gate => act({ gate });
function setClamp(clamp) {
  if (!clamp) return act({ clamp });
  const { tick, instruction, signal } = clamp;
  // Moving a hold replaces it, so the selected gate has to be reachable without the old hold.
  const originalTick = before.original?.ticks[tick - 1];
  if (before.original && (originalTick?.instruction !== instruction || !originalTick.gates.some(gate => gate.id === signal))) {
    return render({ note: `${instruction}.${signal} did not run on tick ${tick} in the original run. Only one gate can be held at a time.` });
  }
  act({ clamp, gate: signal });
}
const setInput = input => act({ input });
const setBall = ball => act({ ball });
/** A guess at where the machine goes next. A wrong one is answered, and the reader may try again. */
function pressCell(cell) {
  const ask = frameNow()?.ask;
  if (!ask) return;
  if (cell === ask.answer) go(1);
  else render({ note: ask.wrong(cell) });
}

const map = mountMap($('map'), { onTravel: travel });

/** Bring the page onto the screen, with the map above it when both fit. */
function land() {
  const fits = $('map').offsetHeight + table.offsetHeight + 28 <= innerHeight;
  (fits ? $('map') : table).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Walks are counted, so that one that is overtaken by the next leaves the page to it.
let walks = 0;

/** Walk to another place: the page is turned, the ring walks the trail, and the new machine is drawn on the page that is now on top. */
async function travel(key) {
  if (state.busy || !key || key === state.key) return;
  state.busy = true;
  const walk = ++walks;
  stopBeats();
  table.classList.remove('arriving');
  // The page keeps its height while it is empty, so nothing below it moves.
  table.style.minHeight = `${table.offsetHeight}px`;
  if ($('map').getBoundingClientRect().top < 0) $('map').scrollIntoView({ behavior: 'smooth', block: 'start' });
  const onward = order.indexOf(key) > order.indexOf(state.key);
  const walked = map.walk(state.key, key);
  const show = () => {
    Object.assign(state, { key, ...start });
    if (currentPlace().frames.length) enter(0);
    before = undefined;
    say.textContent = '';
    table.removeAttribute('data-met');
    render({ arriving: true });
  };
  if (onward) {
    // Walking on: this page is turned over its holes, and the next machine is drawn on the blank page underneath.
    const leaf = paperOf(table);
    table.classList.add('leaving');
    await Promise.all([walked, turnPage(leaf, 'over')]);
    leaf.remove();
    show();
    map.arrive(key);
    table.classList.replace('leaving', 'arriving');
    // The reader has arrived and may walk on at once. If they do, that walk takes over the page while this one is still drawing it.
    state.busy = false;
    await wait(520);
    if (walk !== walks) return;
    table.classList.remove('arriving');
  } else {
    // Walking back: the earlier page, already drawn, is turned back over this one, which lies flat until it is covered.
    const under = paperOf(table, 1);
    table.classList.add('leaving');
    show();
    const leaf = paperOf(table);
    await Promise.all([walked, turnPage(leaf, 'back')]);
    map.arrive(key);
    table.classList.remove('leaving');
    under.remove();
    leaf.remove();
  }
  table.style.minHeight = '';
  land();
  state.busy = false;
}

// Your own machine: the same JSON the examples are made of.
const editor = $('custom-json');
const seed = () => JSON.stringify({ machine: places.chase.machine, initial: places.chase.initial, limit: places.chase.limit }, null, 2);
editor.value = seed();
function fail(message) {
  $('custom-error').textContent = message;
  $('custom-error').hidden = !message;
}
$('custom-seed').onclick = () => {
  editor.value = seed();
  fail('');
};
$('custom-load').onclick = () => {
  let payload;
  try {
    payload = JSON.parse(editor.value);
  } catch (error) {
    fail(`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    fail('Expected a JSON object with { machine, initial, limit }.');
    return;
  }
  try {
    const machine = parseMachine(payload.machine);
    const limit = payload.limit ?? 64;
    // Running it once reports a bad snapshot or limit here, by the editor, before anything is drawn.
    inspect(machine, payload.initial, { limit });
    custom = { ...places.custom, machine, initial: payload.initial, limit };
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
    return;
  }
  fail('');
  Object.assign(state, start);
  before = undefined;
  $('editor').open = false;
  render({ note: 'Loaded. Before the first tick.' });
};

// The arrow under the introduction scrolls to the playground and puts focus there, as on sadas.at.
$('to-playground').onclick = event => {
  event.preventDefault();
  land();
  $('playground').focus({ preventScroll: true });
  history.replaceState(null, '', '#playground');
};

enter(0);
render({ arriving: true });
sketchOnSight(document.querySelectorAll('.step-glyph'));
