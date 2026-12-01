import { createSession } from 'relu-trace';
import { examples } from './machines.mjs';

export function traces() {
  return Object.fromEntries(Object.entries(examples).map(([name, { machine, initial, limit }]) => {
    const session = createSession(machine, initial, { limit });
    return [name, { ticks: session.run({ trace: true }), status: session.status, state: session.snapshot() }];
  }));
}
