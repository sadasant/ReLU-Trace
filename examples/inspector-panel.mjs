// The inspector panel that relu-trace 0.1.x shipped as `relu-trace/browser`, now an example to copy.
// It uses only the package's public API and the DOM: no framework, no build step, no other file.
// docs/panel.md explains how to mount, theme and change it.
import { compareTick, createSession, inspect } from 'relu-trace';

const panelCSS = `
  :host {
    display: block;
    min-width: 0;
    container-type: inline-size;
    /* Each public --relu-* token is read with a fallback, so a value set on the host or inherited from any ancestor applies. */
    --_bg: var(--relu-bg, #131815);
    --_surface: var(--relu-surface, #1b221e);
    --_panel: var(--relu-panel, #191f1b);
    --_ink: var(--relu-ink, #eaece6);
    --_muted: var(--relu-muted, #a4afa7);
    --_accent: var(--relu-accent, #c6f57b);
    --_rule: var(--relu-rule, #303632);
    --_mono: var(--relu-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
    --_font: var(--relu-font, 15px/1.45 system-ui, sans-serif);
    --_control-font: var(--relu-control-font, 600 13px/1.2 system-ui, sans-serif);
    --_heading-font: var(--relu-heading-font, 700 15px/1.45 system-ui, sans-serif);
    --_radius: var(--relu-radius, 12px);
    /* Control fills are mixed from ink and background, so a theme only sets the tokens above. */
    --_control: color-mix(in srgb, var(--_ink) 8%, var(--_bg));
    --_control-rule: color-mix(in srgb, var(--_ink) 26%, var(--_bg));
    --_control-hover: color-mix(in srgb, var(--_ink) 17%, var(--_bg));
    --_control-hover-rule: color-mix(in srgb, var(--_ink) 55%, var(--_bg));
    color: var(--_ink);
  }
  .inspector {
    font: var(--_font);
    background: var(--_bg);
    border: 1px solid var(--_rule);
    border-radius: var(--_radius);
    overflow: hidden;
    text-align: left;
  }
  * { box-sizing: border-box; }
  .toolbar, .comparison, .panel-head, .panel-body, .panel-foot, .state { padding: 12px 16px; }
  .toolbar, .actions, .meter, .panel-head, .panel-foot, .comparison { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .toolbar, .panel-head { justify-content: space-between; }
  .toolbar { background: var(--_surface); }
  button, select { font: var(--_control-font); border: 1px solid var(--_control-rule); border-radius: min(5px, var(--_radius)); padding: 8px 12px; background: var(--_control); color: var(--_ink); min-height: 34px; }
  button:not(:disabled) { cursor: pointer; }
  button:hover:not(:disabled), select:hover:not(:disabled) { background: var(--_control-hover); border-color: var(--_control-hover-rule); }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
  button:disabled, select:disabled { color: color-mix(in srgb, var(--_ink) 53%, var(--_bg)); border-color: var(--_control-hover); background: transparent; }
  button.primary:not(:disabled) { color: var(--_bg); background: var(--_accent); border-color: var(--_accent); }
  button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--_accent) 70%, white); }
  button[hidden] { display: none; }
  .meter { font: 13px/1.2 var(--_mono); color: var(--_muted); }
  #status { font: var(--_control-font); font-weight: 700; font-size: 12px; padding: 5px 8px; border-radius: min(4px, var(--_radius)); background: color-mix(in srgb, var(--_accent) 18%, var(--_bg)); color: var(--_accent); }
  #status[data-kind="halt"] { color: #b6ead9; background: #233d35; }
  #status[data-kind="budget"], .comparison[data-kind="diff"] strong { color: #ffcf8e; }
  #status[data-kind="invalid"], .comparison[data-kind="error"] strong, .error { color: #ffb0a2; }
  .comparison { background: color-mix(in srgb, var(--_accent) 4%, var(--_bg)); border-top: 1px solid var(--_rule); font-size: 13px; column-gap: 12px; overflow-wrap: anywhere; }
  .comparison[hidden] { display: none; }
  .comparison strong { font: 600 11px/1.2 var(--_mono); letter-spacing: .08em; color: var(--_accent); }
  .comparison[data-kind="diff"] { background: #292216; }
  .comparison[data-kind="error"] { background: #2c1a19; }
  .panels { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); border-top: 1px solid var(--_rule); }
  .panel { display: flex; flex-direction: column; }
  .panel + .panel { border-left: 1px solid var(--_rule); }
  .panel-head { background: var(--_panel); min-height: 58px; border-bottom: 1px solid var(--_rule); }
  .panel-body { flex: 1; overflow-wrap: anywhere; }
  .panel-body:has(> .muted:only-child) { min-height: 112px; }
  .panel-foot { border-top: 1px solid var(--_rule); }
  .state { border-top: 1px solid var(--_rule); background: var(--_panel); overflow-wrap: anywhere; }
  .state h3 span { display: inline-block; font-size: .8em; font-weight: 400; color: var(--_muted); margin-left: 4px; }
  .state dl { grid-template-columns: max-content 1fr; }
  .bank-value { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .bank-toggle { padding: 3px 8px; min-height: 26px; font-size: 11px; }
  h3 { font: var(--_heading-font); margin: 0; }
  h4 { margin: 12px 0 5px; color: var(--_muted); font: 600 11px/1.4 var(--_mono); text-transform: uppercase; letter-spacing: .08em; }
  p { margin: 0; }
  label { display: flex; align-items: center; gap: 6px; color: var(--_muted); font-size: 12px; min-width: 0; }
  select { max-width: min(32ch, 63cqw); color-scheme: dark; }
  .muted { color: var(--_muted); }
  .small { font-size: 13px; }
  .equation { font: 600 16px/1.4 var(--_mono); color: var(--_accent); margin-bottom: 5px; }
  dl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; margin: 0; font: 13px/1.4 var(--_mono); }
  dt { color: color-mix(in srgb, var(--_ink) 50%, var(--_muted)); } dd { margin: 0; }
  table { width: 100%; border-collapse: collapse; text-align: left; margin-top: 12px; font: 13px/1.4 var(--_mono); }
  th, td { border-bottom: 1px solid var(--_rule); padding: 6px 8px 6px 0; }
  th { color: var(--_muted); font-weight: 500; font-size: 11px; }
  /* Headings and numbers stay whole; a long signal name is the cell that wraps. */
  th, td:not(:first-child) { white-space: nowrap; }
  @container (max-width: 700px) {
    .panels { grid-template-columns: minmax(0, 1fr); }
    .panel + .panel { border-left: none; border-top: 1px solid var(--_rule); }
  }
`;

const PREVIEW_CELLS = 16;
function attachStyles(doc, root) {
  const Sheet = doc.defaultView?.CSSStyleSheet ?? globalThis.CSSStyleSheet;
  if (typeof Sheet === 'function' && 'adoptedStyleSheets' in root && 'replaceSync' in Sheet.prototype) {
    const sheet = new Sheet();
    sheet.replaceSync(panelCSS);
    root.adoptedStyleSheets = [sheet];
    return;
  }
  const style = doc.createElement('style');
  style.textContent = panelCSS;
  root.append(style);
}
/**
 * @typedef {object} InspectorOptions
 * @property {import('relu-trace').Machine} machine
 * @property {import('relu-trace').Snapshot} initial
 * @property {number} [limit] Ticks the session may run, from 1 to 1000. Defaults to 128.
 * @property {import('relu-trace').Reference} [reference] Expected transition for a pre-tick snapshot.
 * @property {(trace: import('relu-trace').Trace, snapshot: import('relu-trace').Snapshot) => void} [onTick]
 * @property {(status: import('relu-trace').Status, snapshot: import('relu-trace').Snapshot) => void} [onStatusChange]
 */

/**
 * Mount a separate debug session. The returned function removes it and stops the clock.
 * @param {HTMLElement} container
 * @param {InspectorOptions} options
 * @returns {() => void}
 */
export function mountInspector(container, options) {
  const { machine, initial, limit = 128, reference, onTick, onStatusChange } = options;
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new RangeError('limit must be a whole number from 1 to 1000');
  const definition = structuredClone(machine);
  const start = structuredClone(initial);
  const fresh = clamp => createSession(definition, start, { limit, clamp });
  let session = fresh();
  let lastStatus = session.status;
  let history = [];
  let selected;
  let signal = '';
  let timer;
  let intervalMs = 350;
  let referenceFinding;
  let referenceError;
  let intervention;
  let replayFinding;
  const expandedBanks = new Set();
  const doc = container.ownerDocument;
  const host = doc.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  attachStyles(doc, root);
  function element(tag, text, css, attrs) {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (css) node.className = css;
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    }
    return node;
  }
  function buttonEl(label, css) {
    const node = element('button', label, css);
    node.type = 'button';
    return node;
  }
  function option(id, label) {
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
  const instructions = id => id ?? 'Halt';
  function notifyStatus(snapshot) {
    if (session.status !== lastStatus) {
      lastStatus = session.status;
      onStatusChange?.(session.status, snapshot);
    }
  }
  function termsTable(rows) {
    const table = element('table');
    const [columns, ...body] = rows;
    const header = table.createTHead().insertRow();
    header.append(
      ...columns.map(text => {
        const th = element('th', text);
        th.scope = 'col';
        return th;
      }),
    );
    const tbody = table.createTBody();
    for (const row of body) tbody.insertRow().append(...row.map(text => element('td', text)));
    return table;
  }
  function group(parent, title, rows, empty = 'None') {
    const list = element('dl');
    for (const [name, value] of rows) {
      const dd = element('dd');
      if (typeof value === 'string') dd.textContent = value;
      else dd.append(value);
      list.append(element('dt', name), dd);
    }
    parent.append(element('h4', title), rows.length ? list : element('p', empty, 'muted small'));
  }
  function setTick(tick) {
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
      gateBody.append(
        element(
          'p',
          selected
            ? 'No activation was evaluated on this tick.'
            : 'Inspect a named ReLU after stepping. Its weighted inputs, bias and actual output appear here.',
          'muted',
        ),
      );
      return;
    }
    const overridden = intervention?.tick === selected?.tick && intervention?.signal === signal;
    const equation = `ReLU(${gate.bias}${gate.terms.map(t => ` ${t.product < 0 ? '−' : '+'} ${Math.abs(t.product)}`).join('')}) = ${gate.activation}`;
    gateBody.append(
      element('p', equation, 'equation'),
      element('p', overridden ? `Clamped output: ${gate.output}` : `Signal output: ${gate.output}`, 'muted small'),
    );
    gateBody.append(
      termsTable([
        ['Input', 'Value', 'Weight', 'Product'],
        ...gate.terms.map(t => [t.from, String(t.input), String(t.weight), String(t.product)]),
      ]),
    );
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
      traceBody.append(
        element('p', branch ? `${branch.signal} = ${branch.value} selected the branch.` : 'Unconditional transition.', 'muted small'),
      );
      group(
        traceBody,
        'RAM writes',
        writes.map(w => [`${w.bank}[${w.address}]`, `${w.before} → ${w.value}`]),
      );
      group(
        traceBody,
        'Register changes',
        Object.entries(changes).map(([name, v]) => [name, `${v.before} → ${v.value}`]),
      );
    }
    group(traceBody, 'Pre-tick inputs', [
      ...inputs.map(({ id, register, value }) => [id === register ? id : `${id} (${register})`, String(value)]),
      ...reads.map(({ id, bank, address, value }) => [`${id} (${bank}[${address}])`, String(value)]),
    ]);
  }
  function renderBankValue(bank, cells) {
    if (cells.length <= PREVIEW_CELLS) return cells.join(' · ');
    const expanded = expandedBanks.has(bank);
    const wrap = element('span', undefined, 'bank-value');
    const text = expanded ? cells.join(' · ') : `${cells.slice(0, PREVIEW_CELLS).join(' · ')} … (${cells.length} cells)`;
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
    const at =
      session.status === 'running'
        ? running
          ? 'Running'
          : 'Paused'
        : { halt: 'Halted', budget: 'Budget reached', invalid: 'Invalid' }[session.status];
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
    const summary = finding
      ? `First difference · tick ${finding.tick} · ${finding.diff.field}: ${finding.diff.expected} → ${finding.diff.actual}`
      : intervention
        ? 'No observable transition changed within the tick limit.'
        : referenceError
          ? `Reference failed: ${referenceError}`
          : session.ticks
            ? 'No difference in the observed ticks.'
            : 'Waiting for the first tick.';
    comparison.replaceChildren(element('strong', label), element('span', summary));
    if (finding?.sameWrites) comparison.append(element('span', 'RAM writes unchanged at that tick.', 'muted'));
    renderTrace();
    renderSignal();
    const banks = Object.entries(snapshot.ram).map(([bank, cells]) => [bank, renderBankValue(bank, cells)]);
    stateBody.replaceChildren();
    group(stateBody, 'Next & registers', [
      ['Next instruction', instructions(snapshot.instruction)],
      ...Object.entries(snapshot.registers).map(([k, v]) => [k, String(v)]),
    ]);
    group(stateBody, 'RAM (address 0 onward)', banks);
  }
  const tickOption = tick => option(String(tick.tick), `${tick.tick} · ${tick.instruction}`);
  function loadHistory(records) {
    history = records;
    selectTick.replaceChildren(...(history.length ? history.map(tickOption) : [option('', 'No ticks')]));
    setTick(history.at(-1));
  }
  function stopClock() {
    clearInterval(timer);
    timer = undefined;
  }
  function stepOnce() {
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
  pause.onclick = () => {
    stopClock();
    render();
  };
  runToEnd.onclick = () => {
    if (timer !== undefined || session.status !== 'running') return;
    let last;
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
  selectTick.onchange = () => {
    setTick(history[Number(selectTick.value) - 1]);
    render();
  };
  selectSignal.onchange = () => {
    signal = selectSignal.value;
    renderSignal();
  };
  clamp.onclick = () => {
    if (!selected || !signal) return;
    intervention = { tick: selected.tick, instruction: selected.instruction, signal };
    // inspect runs the clamped machine and the original to their ends and finds where they first differ.
    const held = inspect(definition, start, { limit, clamp: intervention });
    const replay = held.ticks;
    // The live session follows to the same end, so status and state read from it as before the clamp.
    session = fresh(intervention);
    session.run();
    const first = held.firstDifference;
    if (first && held.original) {
      const expected = held.original.ticks[first.tick - 1];
      const actual = replay[first.tick - 1];
      const sameWrites =
        expected.outcome === 'committed' &&
        actual.outcome === 'committed' &&
        expected.transition.writes.length > 0 &&
        JSON.stringify(expected.transition.writes) === JSON.stringify(actual.transition.writes);
      replayFinding = { tick: first.tick, diff: first, sameWrites };
    }
    loadHistory(replay);
    setTick(replay[(replayFinding?.tick ?? intervention.tick) - 1]);
    if (selected?.tick === intervention.tick && selected.gates.some(g => g.id === intervention.signal)) {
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
  return () => {
    stopClock();
    host.remove();
  };
}
