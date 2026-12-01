import { type Bank, type Gate, type Instruction, type Machine, type Range, parseMachine } from './model.js';

/** One shot: make a fresh definition from named instruction blocks. */
export function defineMachine(registers: Record<string, Range>, banks: Record<string, Bank>, instructions: Record<string, Instruction>, entry: string): Machine {
  return parseMachine({ version: 1, entry, registers, banks, instructions });
}

export function relu(id: string, bias: number, weights: Record<string, number>): Gate {
  return { id, bias, terms: Object.entries(weights).map(([from, weight]) => ({ from, weight })) };
}

/** 1 if left > right, else 0, for integer inputs. Emits three ordered gates. */
export function greaterThan(id: string, left: string, right: string): Gate[] {
  const difference = `${id}_difference`;
  const excess = `${id}_excess`;
  const weights: Record<string, number> = left === right ? {} : { [left]: 1, [right]: -1 };
  return [relu(difference, 0, weights), relu(excess, -1, { [difference]: 1 }),
    relu(id, 0, { [difference]: 1, [excess]: -1 })];
}
