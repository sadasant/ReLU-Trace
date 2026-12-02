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
      const formatWrite = (write: typeof a | undefined) => write ? `${write.bank}[${write.address}] ← ${write.value}` : 'No write';
      return { field: `RAM write ${i + 1}`, expected: formatWrite(a), actual: formatWrite(b) };
    }
  }
  for (const reg of [...new Set([...Object.keys(expected.changes), ...Object.keys(result.changes)])].sort()) {
    const exp = Object.hasOwn(expected.changes, reg) ? expected.changes[reg] : undefined;
    const act = Object.hasOwn(result.changes, reg) ? result.changes[reg] : undefined;
    const a = exp && exp.before !== exp.value ? exp.value : undefined;
    const b = act && act.before !== act.value ? act.value : undefined;
    if (a !== b) return { field: `Register ${reg}`, expected: String(a ?? 'Unchanged'), actual: String(b ?? 'Unchanged') };
  }
}
