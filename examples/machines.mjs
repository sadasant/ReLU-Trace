import { defineMachine, greaterThan, relu } from 'relu-trace';

const index = { min: 0, max: 7 };
const pointer = defineMachine({ position: index, cursor: { min: 0, max: 8 } }, {
  pointers: { ...index, size: 5 }, visits: { ...index, size: 8 },
}, {
  follow: {
    inputs: { position: 'position', cursor: 'cursor' },
    reads: [{ id: 'nextPointer', bank: 'pointers', address: 'position' }],
    gates: [relu('zero', 0, {}), ...greaterThan('hasNext', 'nextPointer', 'zero'), relu('increment', 1, { cursor: 1 })],
    next: { test: 'hasNext', yes: 'follow', no: null },
    set: { position: 'nextPointer', cursor: 'increment' },
    writes: [{ bank: 'visits', address: 'cursor', value: 'position' }],
  },
}, 'follow');

function chaseReference({ registers: { position, cursor }, ram }) {
  const next = ram.pointers[position];
  if (next === undefined) throw new Error(`No pointer at ${position}`);
  return {
    next: next === 0 ? null : 'follow',
    changes: {
      ...(position !== next ? { position: { before: position, value: next } } : {}),
      cursor: { before: cursor, value: cursor + 1 },
    },
    writes: [{ bank: 'visits', address: cursor, before: ram.visits[cursor], value: position }],
  };
}

// One relaxation step, as emitted by another authoring tool: no builder calls.
// The second write intentionally uses oldPred instead of source.
const relax = {
  version: 1,
  entry: 'relax',
  registers: { node: { min: 0, max: 2 }, candidate: { min: 0, max: 99 }, source: { min: 0, max: 2 } },
  banks: { distance: { size: 3, min: 0, max: 99 }, predecessor: { size: 3, min: 0, max: 2 } },
  instructions: {
    relax: {
      inputs: { node: 'node', candidate: 'candidate', source: 'source' },
      reads: [
        { id: 'oldDistance', bank: 'distance', address: 'node' },
        { id: 'oldPred', bank: 'predecessor', address: 'node' },
      ],
      gates: [
        { id: 'saved', bias: 0, terms: [{ from: 'oldDistance', weight: 1 }, { from: 'candidate', weight: -1 }] },
        { id: 'excess', bias: -1, terms: [{ from: 'saved', weight: 1 }] },
        { id: 'improves', bias: 0, terms: [{ from: 'saved', weight: 1 }, { from: 'excess', weight: -1 }] },
      ],
      next: null,
      writes: [
        { bank: 'distance', address: 'node', value: 'candidate', when: 'improves' },
        { bank: 'predecessor', address: 'node', value: 'oldPred', when: 'improves' },
      ],
    },
  },
};

function relaxReference({ registers: { node, candidate, source }, ram }) {
  return {
    next: null,
    changes: {},
    writes: candidate < ram.distance[node] ? [
      { bank: 'distance', address: node, before: ram.distance[node], value: candidate },
      { bank: 'predecessor', address: node, before: ram.predecessor[node], value: source },
    ] : [],
  };
}

const chaseInitial = { instruction: 'follow', registers: { position: 1, cursor: 0 },
  ram: { pointers: [0, 4, 0, 0, 2], visits: Array(8).fill(0) } };

export const examples = {
  chase: {
    name: 'Pointer chase', tag: '01 / Control flow',
    description: 'Follow 1 → 4 → 2 → 0. Each tick logs a visit. When the next pointer is zero, the machine halts.',
    hint: 'Step once, then clamp hasNext. Can you change the branch without changing the write?',
    machine: pointer, initial: chaseInitial, limit: 6, reference: chaseReference,
  },
  relax: {
    name: 'Shortest-path relaxation', tag: '02 / Reference mismatch',
    description: 'A candidate improves the distance from 12 to 6. But a correct distance can hide a broken path.',
    hint: 'Step once. Compare both RAM writes with the reference; one still points to the old predecessor.',
    machine: relax, initial: { instruction: 'relax', registers: { node: 1, candidate: 6, source: 2 },
      ram: { distance: [0, 12, 4], predecessor: [0, 0, 0] } }, limit: 1, reference: relaxReference,
  },
  cycle: {
    name: 'Pointer cycle', tag: '03 / Tick budget',
    description: 'The pointers form a cycle: 1 → 4 → 2 → 1. The machine cannot reach the zero sentinel.',
    hint: 'Run the machine. A budget stop leaves a next instruction; it is not a halt.',
    machine: pointer, initial: { ...chaseInitial, ram: { ...chaseInitial.ram, pointers: [0, 4, 1, 0, 2] } },
    limit: 6, reference: chaseReference,
  },
  invalid: {
    name: 'Invalid pointer', tag: '04 / Invalid state',
    description: 'The register can store 7, but the pointer bank ends at address 4.',
    hint: 'Step once. The failed read must not advance either register or log a visit.',
    machine: pointer, initial: { ...chaseInitial, registers: { ...chaseInitial.registers, position: 7 } }, limit: 6,
  },
};
