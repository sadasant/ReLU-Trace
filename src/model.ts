export type Range = { min: number; max: number };
export type Bank = Range & { size: number };
export type Term = { from: string; weight: number };
export type Gate = { id: string; bias: number; terms: Term[] };
export type Target = string | null;
export type Control = Target | { test: string; yes: Target; no: Target };
export type Instruction = {
  inputs?: Record<string, string>;
  reads?: { id: string; bank: string; address: string }[];
  gates: Gate[];
  next: Control;
  set?: Record<string, string>;
  writes?: { bank: string; address: string; value: string; when?: string }[];
};
export type Machine = {
  version: 1;
  entry: string;
  registers: Record<string, Range>;
  banks: Record<string, Bank>;
  instructions: Record<string, Instruction>;
};
export type Snapshot = { instruction: Target; registers: Record<string, number>; ram: Record<string, number[]> };
export type Write = { bank: string; address: number; before: number; value: number };
export type Transition = { next: Target; changes: Record<string, { before: number; value: number }>; writes: Write[] };
export type Reference = (before: Snapshot) => Transition;
export type Clamp = { tick: number; instruction: string; signal: string };
export type GateTrace = {
  id: string;
  bias: number;
  terms: (Term & { input: number; product: number })[];
  sum: number;
  activation: number;
  output: number;
};
export type Trace = {
  tick: number;
  instruction: string;
  inputs: { id: string; register: string; value: number }[];
  reads: { id: string; bank: string; address: number; value: number }[];
  gates: GateTrace[];
  branch?: { signal: string; value: 0 | 1 };
} & ({ outcome: 'committed'; transition: Transition } | { outcome: 'invalid'; error: string });
export type Status = 'running' | 'halt' | 'invalid' | 'budget';

const idPattern = /^[A-Za-z_][A-Za-z0-9_-]*$/;
export function requireThat(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export function integer(value: unknown, label: string): number {
  requireThat(typeof value === 'number' && Number.isSafeInteger(value), `${label} must be a safe integer`);
  return value === 0 ? 0 : value;
}
export function inRange(input: unknown, { min, max }: Range, label: string): number {
  const value = integer(input, label);
  requireThat(value >= min && value <= max, `${label} ${value} is outside [${min}, ${max}]`);
  return value;
}

export function requireRecord(value: unknown, path: string): asserts value is Record<string, unknown> {
  requireThat(value !== null && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)), `${path} must be an object`);
}

/** Copy and validate a portable v1 definition, including objects from JSON.parse. */
export function parseMachine(definition: unknown): Machine {
  const input = structuredClone(definition);
  validate(input);
  return input;
}

function validate(machine: unknown): asserts machine is Machine {
  requireRecord(machine, 'Machine');
  requireThat(machine.version === 1, 'Expected machine definition version 1');
  function object(value: unknown, path: string) {
    requireRecord(value, path);
    return value;
  }
  function list(value: unknown, path: string): unknown[] {
    requireThat(Array.isArray(value), `${path} must be an ordered array`);
    return value;
  }
  function id(name: unknown, path: string): asserts name is string {
    requireThat(typeof name === 'string' && idPattern.test(name), `${path} must be an identifier matching [A-Za-z_][A-Za-z0-9_-]*`);
  }
  const registers = object(machine.registers, 'registers');
  const banks = object(machine.banks, 'banks');
  const instructions = object(machine.instructions, 'instructions');
  function named(value: unknown, names: Record<string, unknown>, path: string) {
    id(value, path);
    requireThat(Object.hasOwn(names, value), `${path}: unknown name ${value}`);
  }
  function range(value: unknown, path: string) {
    const bounds = object(value, path);
    const min = integer(bounds.min, `${path}.min`);
    const max = integer(bounds.max, `${path}.max`);
    requireThat(min <= max, `${path}: minimum exceeds maximum`);
    return bounds;
  }
  for (const [name, value] of Object.entries(registers)) {
    id(name, 'Register name');
    range(value, `registers.${name}`);
  }
  for (const [name, value] of Object.entries(banks)) {
    id(name, 'Bank name');
    const bank = range(value, `banks.${name}`);
    inRange(bank.size, { min: 1, max: 2 ** 32 - 1 }, `banks.${name}.size`);
  }
  named(machine.entry, instructions, 'entry');
  for (const [name, value] of Object.entries(instructions)) {
    id(name, 'Instruction name');
    const at = `instructions.${name}`;
    const block = object(value, at);
    const signals = new Set<string>();
    function add(signal: unknown, path: string) {
      id(signal, path);
      requireThat(!signals.has(signal), `${path}: duplicate signal ${signal}`);
      signals.add(signal);
    }
    function use(signal: unknown, path: string) {
      id(signal, path);
      requireThat(signals.has(signal), `${path}: unknown or forward signal ${signal}`);
    }
    for (const [signal, source] of Object.entries(block.inputs === undefined ? {} : object(block.inputs, `${at}.inputs`))) {
      const path = `${at}.inputs.${signal}`;
      named(source, registers, path);
      add(signal, path);
    }
    for (const [i, value] of (block.reads === undefined ? [] : list(block.reads, `${at}.reads`)).entries()) {
      const path = `${at}.reads[${i}]`;
      const read = object(value, path);
      named(read.bank, banks, `${path}.bank`);
      use(read.address, `${path}.address`);
      add(read.id, `${path}.id`);
    }
    for (const [i, value] of list(block.gates, `${at}.gates`).entries()) {
      const path = `${at}.gates[${i}]`;
      const gate = object(value, path);
      integer(gate.bias, `${path}.bias`);
      for (const [j, value] of list(gate.terms, `${path}.terms`).entries()) {
        const termPath = `${path}.terms[${j}]`;
        const term = object(value, termPath);
        use(term.from, `${termPath}.from`);
        integer(term.weight, `${termPath}.weight`);
      }
      add(gate.id, `${path}.id`);
    }
    if (block.next !== null && typeof block.next === 'object') {
      const next = object(block.next, `${at}.next`);
      use(next.test, `${at}.next.test`);
      if (next.yes !== null) named(next.yes, instructions, `${at}.next.yes`);
      if (next.no !== null) named(next.no, instructions, `${at}.next.no`);
    } else if (block.next !== null) named(block.next, instructions, `${at}.next`);
    for (const [dest, signal] of Object.entries(block.set === undefined ? {} : object(block.set, `${at}.set`))) {
      const path = `${at}.set.${dest}`;
      named(dest, registers, path);
      use(signal, path);
    }
    for (const [i, value] of (block.writes === undefined ? [] : list(block.writes, `${at}.writes`)).entries()) {
      const path = `${at}.writes[${i}]`;
      const write = object(value, path);
      named(write.bank, banks, `${path}.bank`);
      use(write.address, `${path}.address`);
      use(write.value, `${path}.value`);
      if (write.when !== undefined) use(write.when, `${path}.when`);
    }
  }
}
