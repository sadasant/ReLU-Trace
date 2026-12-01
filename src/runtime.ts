import { inRange, integer, parseMachine, requireRecord, requireThat } from './model.js';
import type { Clamp, Machine, Snapshot, Status, Target, Trace, Transition, Write } from './model.js';

export type SessionOptions = { limit: number; clamp?: Clamp };

function copyInitial(machine: Machine, initial: Snapshot): Snapshot {
  const copy = structuredClone(initial);
  requireRecord(copy, 'Snapshot');
  const { instruction, registers, ram } = copy;
  requireRecord(registers, 'Snapshot registers');
  requireRecord(ram, 'Snapshot RAM');
  requireThat(instruction === null || (typeof instruction === 'string' && Object.hasOwn(machine.instructions, instruction)),
    `Unknown initial instruction: ${instruction}`);
  requireThat(Object.keys(registers).length === Object.keys(machine.registers).length &&
    Object.keys(ram).length === Object.keys(machine.banks).length, 'Snapshot must contain exactly the declared registers and RAM banks');
  for (const [id, range] of Object.entries(machine.registers)) {
    requireThat(Object.hasOwn(registers, id), `Missing register ${id}`);
    registers[id] = inRange(registers[id], range, `Register ${id}`);
  }
  for (const [id, bank] of Object.entries(machine.banks)) {
    requireThat(Object.hasOwn(ram, id) && Array.isArray(ram[id]) && ram[id].length === bank.size,
      `RAM ${id} must have exactly ${bank.size} cells`);
    for (let i = 0; i < bank.size; i++) ram[id][i] = inRange(ram[id][i], bank, `${id}[${i}]`);
  }
  return { instruction, registers, ram };
}

export function createSession(definition: Machine, initial: Snapshot, { limit, clamp }: SessionOptions) {
  const machine = parseMachine(definition);
  requireThat(integer(limit, 'Tick limit') > 0, 'Tick limit must be positive');
  const intervention = clamp && structuredClone(clamp);
  if (intervention) {
    requireThat(integer(intervention.tick, 'Clamp tick') >= 1 && intervention.tick <= limit, 'Clamp tick is outside the session limit');
    requireThat(Object.hasOwn(machine.instructions, intervention.instruction) &&
      machine.instructions[intervention.instruction].gates.some(gate => gate.id === intervention.signal),
    `Clamp must name a gate: ${intervention.instruction}.${intervention.signal}`);
  }

  const state = copyInitial(machine, initial);
  let attempted = 0;
  let status: Status = state.instruction === null ? 'halt' : 'running';
  let error: string | undefined;

  function step({ trace = true }: { trace?: boolean } = {}): Trace | undefined {
    if (status !== 'running' || state.instruction === null) return;
    const instruction = state.instruction;
    const block = machine.instructions[instruction];
    const tick = ++attempted;
    const record: Pick<Trace, 'tick' | 'instruction' | 'inputs' | 'reads' | 'gates' | 'branch'> | undefined =
      trace ? { tick, instruction, inputs: [], reads: [], gates: [] } : undefined;
    const signals = new Map<string, number>();
    // Definitions are validated once. Every signal use must follow its definition.
    const value = (id: string) => signals.get(id)!;
    function condition(id: string): 0 | 1 {
      const bit = value(id);
      requireThat(bit === 0 || bit === 1, `${id} must be 0 or 1 (got ${bit})`);
      return bit;
    }
    function address(bank: string, id: string) {
      return inRange(value(id), { min: 0, max: machine.banks[bank].size - 1 }, `RAM ${bank} address`);
    }
    let next: Target;
    const changes: Transition['changes'] = {};
    const writes: Write[] = [];
    try {
      for (const [id, register] of Object.entries(block.inputs ?? {})) {
        const input = state.registers[register];
        signals.set(id, input);
        record?.inputs.push({ id, register, value: input });
      }
      for (const read of block.reads ?? []) {
        const index = address(read.bank, read.address);
        const input = state.ram[read.bank][index];
        signals.set(read.id, input);
        record?.reads.push({ id: read.id, bank: read.bank, address: index, value: input });
      }
      for (const gate of block.gates) {
        const terms = record ? [] as Trace['gates'][number]['terms'] : undefined;
        let sum = gate.bias;
        for (const { from, weight } of gate.terms) {
          const input = value(from);
          const product = integer(input * weight, `${gate.id} product`);
          sum = integer(sum + product, `${gate.id} partial sum`);
          terms?.push({ from, weight, input, product });
        }
        const activation = Math.max(0, sum);
        const output = intervention?.tick === tick && intervention.instruction === instruction && intervention.signal === gate.id
          ? 0 : activation;
        signals.set(gate.id, output);
        if (record && terms) record.gates.push({ id: gate.id, bias: gate.bias, terms, sum, activation, output });
      }
      if (block.next !== null && typeof block.next === 'object') {
        const bit = condition(block.next.test);
        next = bit ? block.next.yes : block.next.no;
        if (record) record.branch = { signal: block.next.test, value: bit };
      } else next = block.next;
      for (const [dest, id] of Object.entries(block.set ?? {})) {
        const updated = inRange(value(id), machine.registers[dest], `Register ${dest}`);
        const before = state.registers[dest];
        if (before !== updated) Object.defineProperty(changes, dest, { value: { before, value: updated }, enumerable: true });
      }
      for (const write of block.writes ?? []) {
        if (write.when !== undefined && condition(write.when) === 0) continue;
        const index = address(write.bank, write.address);
        const updated = inRange(value(write.value), machine.banks[write.bank], `RAM ${write.bank}[${index}]`);
        writes.push({ bank: write.bank, address: index, before: state.ram[write.bank][index], value: updated });
      }
    } catch (reason) {
      status = 'invalid';
      error = reason instanceof Error ? reason.message : String(reason);
      return record && { ...record, outcome: 'invalid', error };
    }
    // Only commit after every condition, address and result has been validated.
    for (const [dest, change] of Object.entries(changes)) state.registers[dest] = change.value;
    for (const write of writes) state.ram[write.bank][write.address] = write.value;
    state.instruction = next;
    if (next === null) status = 'halt';
    else if (tick === limit) status = 'budget';
    return record && { ...record, outcome: 'committed', transition: { next, changes, writes } };
  }

  return {
    get status() { return status; },
    get ticks() { return attempted; },
    get error() { return error; },
    snapshot: () => structuredClone(state),
    step,
    run({ trace = false }: { trace?: boolean } = {}): Trace[] {
      const history: Trace[] = [];
      while (status === 'running') {
        const record = step({ trace });
        if (record) history.push(record);
      }
      return history;
    },
  };
}
