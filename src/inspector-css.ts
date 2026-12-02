export const inspectorCSS: string = `
  :host {
    display: block;
    min-width: 0;
    container-type: inline-size;
    --relu-bg: #131815;
    --relu-surface: #1b221e;
    --relu-panel: #191f1b;
    --relu-ink: #eaece6;
    --relu-muted: #a4afa7;
    --relu-accent: #c6f57b;
    --relu-rule: #303632;
    --relu-mono: ui-monospace, SFMono-Regular, Consolas, monospace;
    --relu-font: 15px/1.45 system-ui, sans-serif;
    color: var(--relu-ink);
  }
  .inspector {
    font: var(--relu-font);
    background: var(--relu-bg);
    border: 1px solid var(--relu-rule);
    border-radius: 12px;
    overflow: hidden;
    text-align: left;
  }
  * { box-sizing: border-box; }
  .toolbar, .comparison, .panel-head, .panel-body, .panel-foot, .state { padding: 12px 16px; }
  .toolbar, .actions, .meter, .panel-head, .panel-foot, .comparison { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .toolbar, .panel-head { justify-content: space-between; }
  .toolbar { background: var(--relu-surface); }
  button, select { font: 600 13px/1.2 system-ui, sans-serif; border: 1px solid #48554c; border-radius: 5px; padding: 8px 12px; background: #222b25; color: var(--relu-ink); min-height: 34px; }
  button:not(:disabled) { cursor: pointer; }
  button:hover:not(:disabled), select:hover:not(:disabled) { background: #344438; border-color: #899e8c; }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--relu-accent); outline-offset: 2px; }
  button:disabled, select:disabled { color: #858f86; border-color: #373f39; background: transparent; }
  button.primary:not(:disabled) { color: #151e12; background: var(--relu-accent); border-color: var(--relu-accent); }
  button.primary:hover:not(:disabled) { background: #dcffa7; }
  button[hidden] { display: none; }
  .meter { font: 13px/1.2 var(--relu-mono); color: var(--relu-muted); }
  #status { font: 700 12px/1.2 system-ui, sans-serif; padding: 5px 8px; border-radius: 4px; background: #303e32; color: var(--relu-accent); }
  #status[data-kind="halt"] { color: #b6ead9; background: #233d35; }
  #status[data-kind="budget"], .comparison[data-kind="diff"] strong { color: #ffcf8e; }
  #status[data-kind="invalid"], .comparison[data-kind="error"] strong, .error { color: #ffb0a2; }
  .comparison { background: #18221a; border-top: 1px solid var(--relu-rule); font-size: 13px; column-gap: 12px; overflow-wrap: anywhere; }
  .comparison[hidden] { display: none; }
  .comparison strong { font: 600 11px/1.2 var(--relu-mono); letter-spacing: .08em; color: var(--relu-accent); }
  .comparison[data-kind="diff"] { background: #292216; }
  .comparison[data-kind="error"] { background: #2c1a19; }
  .panels { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); border-top: 1px solid var(--relu-rule); }
  .panel { display: flex; flex-direction: column; }
  .panel + .panel { border-left: 1px solid var(--relu-rule); }
  .panel-head { background: var(--relu-panel); min-height: 58px; border-bottom: 1px solid var(--relu-rule); }
  .panel-body { flex: 1; overflow-wrap: anywhere; }
  .panel-body:has(> .muted:only-child) { min-height: 112px; }
  .panel-foot { border-top: 1px solid var(--relu-rule); }
  .state { border-top: 1px solid var(--relu-rule); background: var(--relu-panel); overflow-wrap: anywhere; }
  .state h3 span { font-size: 12px; font-weight: 400; color: var(--relu-muted); margin-left: 4px; }
  .state dl { grid-template-columns: max-content 1fr; }
  .bank-value { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .bank-toggle { padding: 3px 8px; min-height: 26px; font-size: 11px; }
  h3 { font-size: 15px; margin: 0; }
  h4 { margin: 12px 0 5px; color: var(--relu-muted); font: 600 11px/1.4 var(--relu-mono); text-transform: uppercase; letter-spacing: .08em; }
  p { margin: 0; }
  label { display: flex; align-items: center; gap: 6px; color: var(--relu-muted); font-size: 12px; min-width: 0; }
  select { max-width: min(32ch, 63cqw); color-scheme: dark; }
  .muted { color: var(--relu-muted); }
  .small { font-size: 13px; }
  .equation { font: 600 16px/1.4 var(--relu-mono); color: var(--relu-accent); margin-bottom: 5px; }
  dl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; margin: 0; font: 13px/1.4 var(--relu-mono); }
  dt { color: #b7c7ba; } dd { margin: 0; }
  table { width: 100%; border-collapse: collapse; text-align: left; margin-top: 12px; font: 13px/1.4 var(--relu-mono); }
  th, td { border-bottom: 1px solid var(--relu-rule); padding: 6px 8px 6px 0; }
  th { color: var(--relu-muted); font-weight: 500; font-size: 11px; }
  @container (max-width: 700px) {
    .panels { grid-template-columns: minmax(0, 1fr); }
    .panel + .panel { border-left: none; border-top: 1px solid var(--relu-rule); }
  }
`;
