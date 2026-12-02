import { parseMachine } from 'relu-trace';
import { mountInspector } from 'relu-trace/browser';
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

function open(key) {
  const example = examples[key];
  lastExampleKey = key;
  unmount?.();
  setPressed(key);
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
