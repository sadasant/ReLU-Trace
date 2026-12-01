import { mountInspector } from 'relu-trace/browser';
import { examples } from './examples/machines.mjs';

const get = id => document.getElementById(id);
const buttons = new Map();
let unmount;

function open(key) {
  const example = examples[key];
  unmount?.();
  for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === key));
  get('tag').textContent = example.tag;
  get('machine').textContent = example.name;
  get('description').textContent = example.description;
  get('hint').textContent = example.hint;
  unmount = mountInspector(get('debugger'), example);
}

for (const [key, example] of Object.entries(examples)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = example.name;
  button.onclick = () => open(key);
  buttons.set(key, button);
  get('examples').append(button);
}
open('chase');
