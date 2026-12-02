import { compareTick, createSession } from './index.js';
import { cloneInput, inRange, requireRecord } from './model.js';
import type { Clamp, Difference, Machine, Reference, Snapshot, Status, Trace } from './index.js';
import { inspectorCSS } from './inspector-css.js';

export type InspectorOptions = {
  machine: Machine;
  initial: Snapshot;
  limit?: number;
  reference?: Reference;
  onTick?: (trace: Trace, snapshot: Snapshot) => void;
  onStatusChange?: (status: Status, snapshot: Snapshot) => void;
};

type Finding = { tick: number; diff: Difference; sameWrites?: boolean };

const PREVIEW_CELLS = 16;

function attachStyles(doc: Document, root: ShadowRoot): void {
  const Sheet = doc.defaultView?.CSSStyleSheet ?? globalThis.CSSStyleSheet;
  if (typeof Sheet === 'function' && 'adoptedStyleSheets' in root && 'replaceSync' in Sheet.prototype) {
    const sheet = new Sheet();
    sheet.replaceSync(inspectorCSS);
    root.adoptedStyleSheets = [sheet];
    return;
  }
  const style = doc.createElement('style');
  style.textContent = inspectorCSS;
  root.append(style);
}

/** Mount a separate debug session. The returned function removes it and stops the clock. */
export function mountInspector(container: HTMLElement, options: InspectorOptions): () => void {
  requireRecord(options, 'Inspector options');
  const { machine, initial, limit = 128, reference, onTick, onStatusChange } = options;
  inRange(limit, { min: 1, max: 1000 }, 'Inspector tick limit', 'VALIDATION_ERROR', 'Inspector options.limit');
  const definition = cloneInput(machine, 'Machine');
  const start = cloneInput(initial, 'Snapshot');
  const fresh = (clamp?: Clamp) => createSession(definition, start, { limit, clamp });
  let session = fresh();
  let lastStatus: Status = session.status;
  let history: Trace[] = [];
  let selected: Trace | undefined;
  let signal = '';
  let timer: ReturnType<typeof setInterval> | undefined;
  let intervalMs = 350;
  let referenceFinding: Finding | undefined;
  let referenceError: string | undefined;
  let intervention: Clamp | undefined;
  let replayFinding: Finding | undefined;
  const expandedBanks = new Set<string>();

  const doc = container.ownerDocument;
  const host = doc.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  attachStyles(doc, root);

  function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text?: string,
    css?: string,
    attrs?: Record<string, string>,
  ): HTMLElementTagNameMap[K] {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (css) node.className = css;
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    }
    return node;
  }

  function buttonEl(label: string, css?: string): HTMLButtonElement {
    const node = element('button', label, css);
    node.type = 'button';
    return node;
  }

  function option(id: string, label: string): HTMLOptionElement {
    const node = element('option', label);
    node.value = id;
    return node;
  }

  // Build Shadow DOM without innerHTML for Trusted Types and strict CSP compatibility.
  const inspector = element('div', undefined, 'inspector', { role: 'region', 'aria-label': 'ReLU Trace inspector' });
  const toolbar = element('div', undefined, 'toolbar');
  const actions = element('div', undefined, 'actions', { role: 'group', 'aria-label': 'Execution controls' });
  const step = buttonEl('Step', 'primary');
  const run = buttonEl('Run');
  const pause = buttonEl('Pause');
  const runToEnd = buttonEl('Run to end');
  const reset = buttonEl('Reset');
  const selectSpeed = element('select');
  selectSpeed.append(option('350', '1×'), option('100', '3×'), option('20', 'Fast'));
  selectSpeed.value = String(intervalMs);
  const speedLabel = element('label');
  speedLabel.append('Speed ', selectSpeed);
  actions.append(step, run, pause, runToEnd, reset, speedLabel);

  const meter = element('div', undefined, 'meter');
  const statusEl = element('strong', undefined, undefined, { id: 'status', role: 'status' });
  const countEl = element('span');
  meter.append(statusEl, countEl);
  toolbar.append(actions, meter);

  const comparison = element('div', undefined, 'comparison', { role: 'status' });

  const panels = element('div', undefined, 'panels');
  const tracePanel = element('section', undefined, 'panel', { 'aria-labelledby': 'trace-title' });
  const traceHead = element('div', undefined, 'panel-head');
  const traceTitle = element('h3', 'Tick trace', undefined, { id: 'trace-title' });
  const selectTick = element('select');
  const historyLabel = element('label');
  historyLabel.append('History ', selectTick);
  traceHead.append(traceTitle, historyLabel);
  const traceBody = element('div', undefined, 'panel-body');
  tracePanel.append(traceHead, traceBody);

  const gatePanel = element('section', undefined, 'panel', { 'aria-labelledby': 'gate-title' });
  const gateHead = element('div', undefined, 'panel-head');
  const gateTitle = element('h3', 'Activation', undefined, { id: 'gate-title' });
  const selectSignal = element('select');
  const signalLabel = element('label');
  signalLabel.append('Signal ', selectSignal);
  gateHead.append(gateTitle, signalLabel);
  const gateBody = element('div', undefined, 'panel-body');
  const gateFoot = element('div', undefined, 'panel-foot');
  const clamp = buttonEl('Clamp to zero & replay');
  const clearClamp = buttonEl('Clear clamp');
  clearClamp.hidden = true;
  gateFoot.append(clamp, clearClamp);
  gatePanel.append(gateHead, gateBody, gateFoot);
  panels.append(tracePanel, gatePanel);

  const stateSection = element('section', undefined, 'state', { 'aria-labelledby': 'state-title' });
  const stateTitle = element('h3', 'Session state ', undefined, { id: 'state-title' });
  const stateCount = element('span');
  stateTitle.append(stateCount);
  const stateBody = element('div');
  stateSection.append(stateTitle, stateBody);

  inspector.append(toolbar, comparison, panels, stateSection);
  root.append(inspector);

  const instructions = (id: string | null) => id ?? 'Halt';

  function notifyStatus(snapshot: Snapshot): void {
    if (session.status !== lastStatus) {
      lastStatus = session.status;
      onStatusChange?.(session.status, snapshot);
    }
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

  function group(parent: HTMLElement, title: string, rows: [string, string | HTMLElement][], empty = 'None') {
    const list = element('dl');
    for (const [name, value] of rows) {
      const dd = element('dd');
      if (typeof value === 'string') dd.textContent = value;
      else dd.append(value);
      list.append(element('dt', name), dd);
    }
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
    gateBody.replaceChildren();
    selectSignal.disabled = !selected?.gates.length;
    clamp.disabled = !gate || timer !== undefined || intervention !== undefined;
    clearClamp.hidden = intervention === undefined;
    clearClamp.disabled = timer !== undefined;
    if (!gate) {
      gateBody.append(element('p', selected ? 'No activation was evaluated on this tick.' : 'Inspect a named ReLU after stepping. Its weighted inputs, bias and actual output appear here.', 'muted'));
      return;
    }
    const overridden = intervention?.tick === selected?.tick && intervention?.signal === signal;
    const equation = `ReLU(${gate.bias}${gate.terms.map(t => ` ${t.product < 0 ? '−' : '+'} ${Math.abs(t.product)}`).join('')}) = ${gate.activation}`;
    gateBody.append(element('p', equation, 'equation'), element('p', overridden ? `Clamped output: ${gate.output}` : `Signal output: ${gate.output}`, 'muted small'));
    gateBody.append(termsTable([['Input', 'Value', 'Weight', 'Product'], ...gate.terms.map(t => [t.from, String(t.input), String(t.weight), String(t.product)])]));
  }

  function renderTrace() {
    traceBody.replaceChildren();
    if (!selected) {
      traceBody.append(element('p', 'No ticks yet. Step executes one instruction; Run starts the clock.', 'muted'));
      return;
    }
    const { instruction, inputs, reads, branch } = selected;
    if (selected.outcome === 'invalid') traceBody.append(element('p', `${instruction}: ${selected.error}. No changes committed.`, 'error'));
    else {
      const { next, changes, writes } = selected.transition;
      traceBody.append(element('p', `${instruction} → ${instructions(next)}`, 'equation'));
      traceBody.append(element('p', branch ? `${branch.signal} = ${branch.value} selected the branch.` : 'Unconditional transition.', 'muted small'));
      group(traceBody, 'RAM writes', writes.map(w => [`${w.bank}[${w.address}]`, `${w.before} → ${w.value}`]));
      group(traceBody, 'Register changes', Object.entries(changes).map(([name, v]) => [name, `${v.before} → ${v.value}`]));
    }
    group(traceBody, 'Pre-tick inputs', [
      ...inputs.map(({ id, register, value }): [string, string] => [id === register ? id : `${id} (${register})`, String(value)]),
      ...reads.map(({ id, bank, address, value }): [string, string] => [`${id} (${bank}[${address}])`, String(value)]),
    ]);
  }

  function renderBankValue(bank: string, cells: number[]): string | HTMLElement {
    if (cells.length <= PREVIEW_CELLS) return cells.join(' · ');
    const expanded = expandedBanks.has(bank);
    const wrap = element('span', undefined, 'bank-value');
    const text = expanded
      ? cells.join(' · ')
      : `${cells.slice(0, PREVIEW_CELLS).join(' · ')} … (${cells.length} cells)`;
    const toggle = buttonEl(expanded ? `Show first ${PREVIEW_CELLS}` : `Show all (${cells.length})`, 'bank-toggle');
    toggle.onclick = () => {
      if (expanded) expandedBanks.delete(bank);
      else expandedBanks.add(bank);
      render();
    };
    wrap.append(element('span', text), toggle);
    return wrap;
  }

  function render() {
    const snapshot = session.snapshot();
    const running = timer !== undefined;
    const at = session.status === 'running' ? (running ? 'Running' : 'Paused') :
      { halt: 'Halted', budget: 'Budget reached', invalid: 'Invalid' }[session.status];
    statusEl.textContent = at;
    statusEl.dataset.kind = session.status;
    countEl.textContent = `Tick ${session.ticks} / ${limit}`;
    stateCount.textContent = `after tick ${session.ticks}`;
    step.disabled = run.disabled = runToEnd.disabled = running || session.status !== 'running';
    pause.disabled = !running;
    selectTick.disabled = history.length === 0;

    const finding = intervention ? replayFinding : referenceFinding;
    const label = intervention ? `CLAMP  /  ${intervention.signal} at tick ${intervention.tick}` : 'REFERENCE';
    comparison.dataset.kind = !intervention && referenceError ? 'error' : finding ? 'diff' : '';
    comparison.hidden = !intervention && !reference;
    const summary = finding ? `First difference · tick ${finding.tick} · ${finding.diff.field}: ${finding.diff.expected} → ${finding.diff.actual}`
      : intervention ? 'No observable transition changed within the tick limit.'
      : referenceError ? `Reference failed: ${referenceError}`
      : session.ticks ? 'No difference in the observed ticks.' : 'Waiting for the first tick.';
    comparison.replaceChildren(element('strong', label), element('span', summary));
    if (finding?.sameWrites) comparison.append(element('span', 'RAM writes unchanged at that tick.', 'muted'));

    renderTrace();
    renderSignal();
    const banks = Object.entries(snapshot.ram).map(([bank, cells]): [string, string | HTMLElement] => [bank, renderBankValue(bank, cells)]);
    stateBody.replaceChildren();
    group(stateBody, 'Next & registers', [['Next instruction', instructions(snapshot.instruction)], ...Object.entries(snapshot.registers).map(([k, v]): [string, string] => [k, String(v)])]);
    group(stateBody, 'RAM (address 0 onward)', banks);
  }

  const tickOption = (tick: Trace) => option(String(tick.tick), `${tick.tick} · ${tick.instruction}`);

  function loadHistory(records: Trace[]) {
    history = records;
    selectTick.replaceChildren(...(history.length ? history.map(tickOption) : [option('', 'No ticks')]));
    setTick(history.at(-1));
  }

  function stopClock() {
    clearInterval(timer);
    timer = undefined;
  }

  function stepOnce(): Trace | undefined {
    const before = reference && !referenceFinding && !referenceError ? session.snapshot() : undefined;
    const tick = session.step();
    if (!tick) return undefined;
    if (before && reference) {
      try {
        const diff = compareTick(reference(before), tick);
        if (diff) referenceFinding = { tick: tick.tick, diff };
      } catch (error) {
        referenceError = error instanceof Error ? error.message : String(error);
      }
    }
    if (!history.length) selectTick.replaceChildren();
    history.push(tick);
    selectTick.append(tickOption(tick));
    const snapshot = session.snapshot();
    onTick?.(tick, snapshot);
    notifyStatus(snapshot);
    return tick;
  }

  function advance() {
    if (!host.isConnected) {
      stopClock();
      return;
    }
    const tick = stepOnce();
    if (!tick) {
      stopClock();
      render();
      return;
    }
    setTick(tick);
    if (session.status !== 'running') stopClock();
    render();
  }

  step.onclick = advance;
  run.onclick = () => {
    if (timer !== undefined || session.status !== 'running') return;
    timer = setInterval(advance, intervalMs);
    render();
  };
  pause.onclick = () => { stopClock(); render(); };
  runToEnd.onclick = () => {
    if (timer !== undefined || session.status !== 'running') return;
    let last: Trace | undefined;
    while (session.status === 'running') {
      const tick = stepOnce();
      if (!tick) break;
      last = tick;
    }
    if (last) setTick(last);
    render();
  };
  selectSpeed.onchange = () => {
    intervalMs = Number(selectSpeed.value);
    if (timer !== undefined) {
      stopClock();
      timer = setInterval(advance, intervalMs);
    }
  };
  reset.onclick = () => {
    stopClock();
    session = fresh();
    intervention = replayFinding = referenceFinding = referenceError = undefined;
    loadHistory([]);
    notifyStatus(session.snapshot());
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
          expected.transition.writes.length > 0 &&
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
    notifyStatus(session.snapshot());
    render();
  };
  clearClamp.onclick = () => {
    if (!intervention || timer !== undefined) return;
    const targetTick = selected?.tick ?? intervention.tick;
    const targetSignal = signal;
    session = fresh();
    intervention = replayFinding = referenceFinding = referenceError = undefined;
    history = [];
    selectTick.replaceChildren(option('', 'No ticks'));
    for (let i = 0; i < targetTick && session.status === 'running'; i++) {
      stepOnce();
    }
    const restored = history[targetTick - 1] ?? history.at(-1);
    setTick(restored);
    if (restored?.gates.some(g => g.id === targetSignal)) {
      selectSignal.value = signal = targetSignal;
    }
    notifyStatus(session.snapshot());
    render();
  };

  loadHistory([]);
  render();
  container.append(host);
  return () => { stopClock(); host.remove(); };
}
