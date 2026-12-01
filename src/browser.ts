import { compareTick, createSession } from './index.js';
import { inRange } from './model.js';
import type { Clamp, Difference, Machine, Reference, Snapshot, Trace } from './index.js';
import { inspectorCSS } from './inspector-css.js';

export type InspectorOptions = { machine: Machine; initial: Snapshot; limit?: number; reference?: Reference };
type Finding = { tick: number; diff: Difference; sameWrites?: boolean };

/** Mount a separate debug session. The returned function removes it and stops the clock. */
export function mountInspector(container: HTMLElement, { machine, initial, limit = 128, reference }: InspectorOptions): () => void {
  inRange(limit, { min: 1, max: 1000 }, 'Inspector tick limit');
  const definition = structuredClone(machine);
  const start = structuredClone(initial);
  const fresh = (clamp?: Clamp) => createSession(definition, start, { limit, clamp });
  let session = fresh();
  let history: Trace[] = [];
  let selected: Trace | undefined;
  let signal = '';
  let timer: ReturnType<typeof setInterval> | undefined;
  let referenceFinding: Finding | undefined;
  let referenceError: string | undefined;
  let intervention: Clamp | undefined;
  let replayFinding: Finding | undefined;

  const doc = container.ownerDocument;
  const host = doc.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${inspectorCSS}</style>
    <div class="inspector" role="region" aria-label="ReLU Trace inspector">
      <div class="toolbar">
        <div class="actions" role="group" aria-label="Execution controls">
          <button id="step" class="primary" type="button">Step</button>
          <button id="run" type="button">Run</button>
          <button id="pause" type="button">Pause</button>
          <button id="reset" type="button">Reset</button>
        </div>
        <div class="meter"><strong id="status" role="status"></strong><span id="count"></span></div>
      </div>
      <div id="comparison" class="comparison" role="status"></div>
      <div class="panels">
        <section class="panel" aria-labelledby="trace-title">
          <div class="panel-head"><h3 id="trace-title">Tick trace</h3><label>History <select id="history"></select></label></div>
          <div id="trace" class="panel-body"></div>
        </section>
        <section class="panel" aria-labelledby="gate-title">
          <div class="panel-head"><h3 id="gate-title">Activation</h3><label>Signal <select id="signal"></select></label></div>
          <div id="gate" class="panel-body"></div>
          <div class="panel-foot"><button id="clamp" type="button">Clamp to zero &amp; replay</button></div>
        </section>
      </div>
      <section class="state" aria-labelledby="state-title">
        <h3 id="state-title">Session state <span id="state-count"></span></h3><div id="state"></div>
      </section>
    </div>`;

  const get = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const selectTick = get<HTMLSelectElement>('history');
  const selectSignal = get<HTMLSelectElement>('signal');
  const clamp = get<HTMLButtonElement>('clamp');
  const step = get<HTMLButtonElement>('step');
  const run = get<HTMLButtonElement>('run');
  const pause = get<HTMLButtonElement>('pause');
  const instructions = (id: string | null) => id ?? 'Halt';
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, css?: string) {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (css) node.className = css;
    return node;
  }
  function option(id: string, label: string) {
    const node = element('option', label);
    node.value = id;
    return node;
  }
  function termsTable(rows: string[][]) {
    const table = element('table');
    const [columns, ...body] = rows;
    const header = table.createTHead().insertRow();
    header.append(...columns.map(text => {
      const th = element('th', text);
      th.scope = 'col';
      return th;
    }));
    const tbody = table.createTBody();
    for (const row of body) tbody.insertRow().append(...row.map(text => element('td', text)));
    return table;
  }
  function group(parent: HTMLElement, title: string, rows: [string, string][], empty = 'None') {
    const list = element('dl');
    for (const [name, value] of rows) list.append(element('dt', name), element('dd', value));
    parent.append(element('h4', title), rows.length ? list : element('p', empty, 'muted small'));
  }
  function setTick(tick: Trace | undefined) {
    selected = tick;
    const gates = tick?.gates ?? [];
    const branch = tick?.branch?.signal;
    signal = branch && gates.some(gate => gate.id === branch) ? branch : (gates.at(-1)?.id ?? '');
    selectSignal.replaceChildren(...(gates.length ? gates.map(gate => option(gate.id, gate.id)) : [option('', 'No activation')]));
    selectSignal.value = signal;
    selectTick.value = String(tick?.tick ?? '');
  }
  function renderSignal() {
    const gate = selected?.gates.find(entry => entry.id === signal);
    const panel = get('gate');
    panel.replaceChildren();
    selectSignal.disabled = !selected?.gates.length;
    clamp.disabled = !gate || timer !== undefined || intervention !== undefined;
    if (!gate) {
      panel.append(element('p', selected ? 'No activation was evaluated on this tick.' : 'Inspect a named ReLU after stepping. Its weighted inputs, bias and actual output appear here.', 'muted'));
      return;
    }
    const overridden = intervention?.tick === selected?.tick && intervention?.signal === signal;
    const equation = `ReLU(${gate.bias}${gate.terms.map(t => ` ${t.product < 0 ? '−' : '+'} ${Math.abs(t.product)}`).join('')}) = ${gate.activation}`;
    panel.append(element('p', equation, 'equation'), element('p', overridden ? `Clamped output: ${gate.output}` : `Signal output: ${gate.output}`, 'muted small'));
    panel.append(termsTable([['Input', 'Value', 'Weight', 'Product'], ...gate.terms.map(t => [t.from, String(t.input), String(t.weight), String(t.product)])]));
  }
  function renderTrace() {
    const panel = get('trace');
    panel.replaceChildren();
    if (!selected) {
      panel.append(element('p', 'No ticks yet. Step executes one instruction; Run starts the clock.', 'muted'));
      return;
    }
    const { instruction, inputs, reads, branch } = selected;
    if (selected.outcome === 'invalid') panel.append(element('p', `${instruction}: ${selected.error}. No changes committed.`, 'error'));
    else {
      const { next, changes, writes } = selected.transition;
      panel.append(element('p', `${instruction} → ${instructions(next)}`, 'equation'));
      panel.append(element('p', branch ? `${branch.signal} = ${branch.value} selected the branch.` : 'Unconditional transition.', 'muted small'));
      group(panel, 'RAM writes', writes.map(w => [`${w.bank}[${w.address}]`, `${w.before} → ${w.value}`]));
      group(panel, 'Register changes', Object.entries(changes).map(([name, v]) => [name, `${v.before} → ${v.value}`]));
    }
    group(panel, 'Pre-tick inputs', [
      ...inputs.map(({ id, register, value }): [string, string] => [id === register ? id : `${id} (${register})`, String(value)]),
      ...reads.map(({ id, bank, address, value }): [string, string] => [`${id} (${bank}[${address}])`, String(value)]),
    ]);
  }
  function render() {
    const status = get('status');
    const snapshot = session.snapshot();
    const running = timer !== undefined;
    const at = session.status === 'running' ? (running ? 'Running' : 'Paused') :
      { halt: 'Halted', budget: 'Budget reached', invalid: 'Invalid' }[session.status];
    status.textContent = at;
    status.dataset.kind = session.status;
    get('count').textContent = `Tick ${session.ticks} / ${limit}`;
    get('state-count').textContent = `after tick ${session.ticks}`;
    step.disabled = run.disabled = running || session.status !== 'running';
    pause.disabled = !running;
    selectTick.disabled = history.length === 0;

    const comparison = get('comparison');
    const finding = intervention ? replayFinding : referenceFinding;
    const label = intervention ? `CLAMP  /  ${intervention.signal} at tick ${intervention.tick}` : 'REFERENCE';
    comparison.dataset.kind = finding ? 'diff' : '';
    comparison.hidden = !intervention && !reference;
    const summary = finding ? `First difference · tick ${finding.tick} · ${finding.diff.field}: ${finding.diff.expected} → ${finding.diff.actual}`
      : intervention ? 'No observable transition changed within the tick limit.'
      : referenceError ? `Reference failed: ${referenceError}`
      : session.ticks ? 'No difference in the observed ticks.' : 'Waiting for the first tick.';
    comparison.replaceChildren(element('strong', label), element('span', summary));
    if (finding?.sameWrites) comparison.append(element('span', 'RAM writes unchanged at that tick.', 'muted'));

    renderTrace();
    renderSignal();
    const state = get('state');
    const banks = Object.entries(snapshot.ram).map(([bank, cells]) => [bank, `${cells.slice(0, 16).join(' · ')}${cells.length > 16 ? ` … (${cells.length} cells)` : ''}`] as [string, string]);
    state.replaceChildren();
    group(state, 'Next & registers', [['Next instruction', instructions(snapshot.instruction)], ...Object.entries(snapshot.registers).map(([k, v]): [string, string] => [k, String(v)])]);
    group(state, 'RAM (address 0 onward)', banks);
  }
  function loadHistory(records: Trace[]) {
    history = records;
    selectTick.replaceChildren(...(history.length ? history.map(tickOption) : [option('', 'No ticks')]));
    setTick(history.at(-1));
  }
  const tickOption = (tick: Trace) => option(String(tick.tick), `${tick.tick} · ${tick.instruction}`);
  function stopClock() {
    clearInterval(timer);
    timer = undefined;
  }
  function advance() {
    const before = reference && !referenceFinding && !referenceError ? session.snapshot() : undefined;
    const tick = session.step();
    if (!tick) return;
    if (before && reference) {
      try {
        const diff = compareTick(reference(before), tick);
        if (diff) referenceFinding = { tick: tick.tick, diff };
      } catch (error) { referenceError = String(error); }
    }
    if (!history.length) selectTick.replaceChildren();
    history.push(tick);
    selectTick.append(tickOption(tick));
    setTick(tick);
    if (session.status !== 'running') stopClock();
    render();
  }

  step.onclick = advance;
  run.onclick = () => { timer = setInterval(advance, 350); render(); };
  pause.onclick = () => { stopClock(); render(); };
  get('reset').onclick = () => {
    stopClock();
    session = fresh();
    intervention = replayFinding = referenceFinding = referenceError = undefined;
    loadHistory([]);
    render();
  };
  selectTick.onchange = () => { setTick(history[Number(selectTick.value) - 1]); render(); };
  selectSignal.onchange = () => { signal = selectSignal.value; renderSignal(); };
  clamp.onclick = () => {
    if (!selected || !signal) return;
    intervention = { tick: selected.tick, instruction: selected.instruction, signal };
    const baseline = fresh().run({ trace: true });
    session = fresh(intervention);
    const replay = session.run({ trace: true });
    for (const expected of baseline) {
      const actual = replay[expected.tick - 1];
      // A run can only end earlier after a previous difference in target or outcome.
      if (!actual) break;
      const diff = expected.outcome === 'committed' ? compareTick(expected.transition, actual)
        : actual.outcome === 'invalid' && expected.error === actual.error ? undefined
        : { field: 'Outcome', expected: expected.error, actual: actual.outcome === 'invalid' ? actual.error : 'Committed' };
      if (diff) {
        const sameWrites = expected.outcome === 'committed' && actual.outcome === 'committed' &&
          JSON.stringify(expected.transition.writes) === JSON.stringify(actual.transition.writes);
        replayFinding = { tick: actual.tick, diff, sameWrites };
        break;
      }
    }
    loadHistory(replay);
    setTick(replay[(replayFinding?.tick ?? intervention.tick) - 1]);
    if (selected?.tick === intervention.tick && selected.gates.some(g => g.id === intervention!.signal)) {
      selectSignal.value = signal = intervention.signal;
    }
    render();
  };
  loadHistory([]);
  render();
  container.append(host);
  return () => { stopClock(); host.remove(); };
}
