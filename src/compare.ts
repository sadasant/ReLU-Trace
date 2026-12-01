import type { Trace, Transition } from './model.js';

export type Difference = { field: string; expected: string; actual: string };

export function compareTick(expected: Transition, actual: Trace): Difference | undefined {
  if (actual.outcome === 'invalid') return { field: 'Outcome', expected: 'Committed', actual: actual.error };
  const result = actual.transition;
  if (expected.next !== result.next) return { field: 'Next instruction', expected: expected.next ?? 'Halt', actual: result.next ?? 'Halt' };
  for (let i = 0; i < Math.max(expected.writes.length, result.writes.length); i++) {
    const a = expected.writes[i];
    const b = result.writes[i];
    if (a?.bank !== b?.bank || a?.address !== b?.address || a?.value !== b?.value) {
      const describe = (write: typeof a | undefined) => write ? `${write.bank}[${write.address}] ← ${write.value}` : 'No write';
      return { field: `RAM write ${i + 1}`, expected: describe(a), actual: describe(b) };
    }
  }
  for (const reg of [...new Set([...Object.keys(expected.changes), ...Object.keys(result.changes)])].sort()) {
    const a = Object.hasOwn(expected.changes, reg) ? expected.changes[reg]?.value : undefined;
    const b = Object.hasOwn(result.changes, reg) ? result.changes[reg]?.value : undefined;
    if (a !== b) return { field: `Register ${reg}`, expected: String(a ?? 'Unchanged'), actual: String(b ?? 'Unchanged') };
  }
}
